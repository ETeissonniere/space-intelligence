import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject, EphemerisCache

logger = logging.getLogger(__name__)

HORIZONS_URL = "https://ssd.jpl.nasa.gov/api/horizons.api"

TARGETS = [
    ("10", "Sun", "star", 696340.0),
    ("199", "Mercury", "planet", 2439.7),
    ("299", "Venus", "planet", 6051.8),
    ("399", "Earth", "planet", 6371.0),
    ("301", "Moon", "moon", 1737.4),
    ("499", "Mars", "planet", 3389.5),
    ("401", "Phobos", "moon", 11.27),
    ("402", "Deimos", "moon", 6.2),
    ("599", "Jupiter", "planet", 69911.0),
    ("501", "Io", "moon", 1821.6),
    ("502", "Europa", "moon", 1560.8),
    ("503", "Ganymede", "moon", 2634.1),
    ("504", "Callisto", "moon", 2410.3),
    ("699", "Saturn", "planet", 58232.0),
    ("601", "Mimas", "moon", 198.2),
    ("602", "Enceladus", "moon", 252.1),
    ("603", "Tethys", "moon", 531.1),
    ("604", "Dione", "moon", 561.4),
    ("605", "Rhea", "moon", 763.8),
    ("606", "Titan", "moon", 2574.7),
    ("608", "Iapetus", "moon", 734.5),
    ("799", "Uranus", "planet", 25362.0),
    ("701", "Ariel", "moon", 578.9),
    ("702", "Umbriel", "moon", 584.7),
    ("703", "Titania", "moon", 788.4),
    ("704", "Oberon", "moon", 761.4),
    ("705", "Miranda", "moon", 235.8),
    ("899", "Neptune", "planet", 24622.0),
    ("801", "Triton", "moon", 1353.4),
    ("999", "Pluto", "dwarf_planet", 1188.3),
    ("901", "Charon", "moon", 606.0),
]

VECTOR_RE = re.compile(
    r"^\s*([\d.E+\-]+)\s*=\s*([XYZR])\s*=\s*([\d.E+\- ]+)\s*([XYZR])\s*=\s*([\d.E+\- ]+)\s*([XYZR])\s*=",
    re.MULTILINE,
)


def parse_vectors(result_text: str) -> list[dict]:
    """Parse JPL Horizons vector ephemeris output."""
    positions = []
    in_data = False
    current = {}

    for line in result_text.split("\n"):
        if line.strip() == "$$SOE":
            in_data = True
            continue
        if line.strip() == "$$EOE":
            break
        if not in_data:
            continue

        line = line.strip()
        if not line:
            continue

        # Julian date line
        if "= A.D." in line:
            if current:
                positions.append(current)
            jd_str = line.split("=")[0].strip()
            try:
                current = {"jd": float(jd_str)}
            except ValueError:
                current = {}
            continue

        # Position/velocity lines: X = ... Y = ... Z = ...
        parts = line.replace("=", " ").split()
        for j in range(len(parts)):
            key = parts[j].strip()
            if key in ("X", "Y", "Z", "VX", "VY", "VZ") and j + 1 < len(parts):
                try:
                    current[key.lower()] = float(parts[j + 1])
                except (ValueError, IndexError):
                    pass

    if current and "x" in current:
        positions.append(current)

    return positions


async def fetch_body(client: httpx.AsyncClient, jpl_id: str, start: str, stop: str) -> str | None:
    params = {
        "format": "json",
        "COMMAND": f"'{jpl_id}'",
        "OBJ_DATA": "NO",
        "MAKE_EPHEM": "YES",
        "EPHEM_TYPE": "VECTORS",
        "CENTER": "'500@0'",
        "START_TIME": f"'{start}'",
        "STOP_TIME": f"'{stop}'",
        "STEP_SIZE": "'1 d'",
        "VEC_TABLE": "'2'",
    }
    try:
        resp = await client.get(HORIZONS_URL, params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        return data.get("result", "")
    except Exception as e:
        logger.warning(f"Failed to fetch Horizons body {jpl_id}: {e}")
        return None


async def ingest(db: AsyncSession):
    logger.info("Starting JPL Horizons ingestion")
    now = datetime.now(timezone.utc)
    start = now.strftime("%Y-%m-%d")
    stop = (now + timedelta(days=30)).strftime("%Y-%m-%d")

    async with httpx.AsyncClient() as client:
        for jpl_id, name, obj_type, radius_km in TARGETS:
            # Upsert the object
            stmt = insert(CelestialObject).values(
                jpl_id=jpl_id,
                name=name,
                object_type=obj_type,
                source="jpl_horizons",
                radius_km=radius_km,
                updated_at=now,
            ).on_conflict_do_update(
                constraint="celestial_objects_norad_id_key",
                set_={"updated_at": now},
            )
            # Since norad_id is the unique constraint but we don't have one, use a different approach
            existing = await db.execute(
                select(CelestialObject).where(
                    CelestialObject.jpl_id == jpl_id,
                    CelestialObject.source == "jpl_horizons",
                )
            )
            obj = existing.scalar_one_or_none()
            if obj:
                obj.updated_at = now
                obj.radius_km = radius_km
            else:
                obj = CelestialObject(
                    jpl_id=jpl_id,
                    name=name,
                    object_type=obj_type,
                    source="jpl_horizons",
                    radius_km=radius_km,
                    updated_at=now,
                )
                db.add(obj)
                await db.flush()

            # Fetch ephemeris
            result_text = await fetch_body(client, jpl_id, start, stop)
            if not result_text:
                await asyncio.sleep(1)
                continue

            positions = parse_vectors(result_text)
            logger.info(f"Horizons {name}: parsed {len(positions)} positions")

            for pos in positions:
                if "x" not in pos or "y" not in pos or "z" not in pos:
                    continue

                jd = pos.get("jd", 0)
                # Convert JD to datetime
                ts = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc) + timedelta(days=jd - 2451545.0)

                eph_stmt = insert(EphemerisCache).values(
                    object_id=obj.id,
                    timestamp=ts,
                    x=pos["x"],
                    y=pos["y"],
                    z=pos["z"],
                    vx=pos.get("vx"),
                    vy=pos.get("vy"),
                    vz=pos.get("vz"),
                ).on_conflict_do_update(
                    constraint="uq_object_time",
                    set_={
                        "x": pos["x"],
                        "y": pos["y"],
                        "z": pos["z"],
                        "vx": pos.get("vx"),
                        "vy": pos.get("vy"),
                        "vz": pos.get("vz"),
                    },
                )
                await db.execute(eph_stmt)

            await db.commit()
            # Rate limit: 1 request per second
            await asyncio.sleep(1)

    logger.info("JPL Horizons ingestion complete")
