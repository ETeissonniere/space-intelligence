import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, update, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject, OrbitalElement

logger = logging.getLogger(__name__)

BASE_URL = "https://celestrak.org/NORAD/elements/gp.php"

GROUPS = {
    "active": "satellite",
    "stations": "satellite",
    "visual": "satellite",
    "geo": "satellite",
    "starlink": "satellite",
    "oneweb": "satellite",
    "gps-ops": "satellite",
    "glo-ops": "satellite",
    "galileo": "satellite",
    "beidou": "satellite",
    "weather": "satellite",
    "noaa": "satellite",
    "goes": "satellite",
    "resource": "satellite",
    "military": "satellite",
    "radar": "satellite",
    "cubesat": "satellite",
    "other": "satellite",
    "cosmos-1408-debris": "debris",
    "fengyun-1c-debris": "debris",
    "iridium-33-debris": "debris",
    "cosmos-2251-debris": "debris",
    "1982-092": "debris",
}


async def fetch_group(client: httpx.AsyncClient, group: str) -> list[dict]:
    try:
        resp = await client.get(BASE_URL, params={"GROUP": group, "FORMAT": "json"}, timeout=30)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        logger.warning(f"Failed to fetch CelesTrak group {group}: {e}")
        return []


def build_tle_lines(rec: dict) -> tuple[str, str]:
    """Reconstruct TLE line1/line2 from CelesTrak OMM JSON fields."""
    line1 = rec.get("TLE_LINE1", "")
    line2 = rec.get("TLE_LINE2", "")
    return line1, line2


async def ingest(db: AsyncSession):
    logger.info("Starting CelesTrak ingestion")
    seen_norad_ids = set()
    total_upserted = 0

    async with httpx.AsyncClient() as client:
        for group, obj_type in GROUPS.items():
            records = await fetch_group(client, group)
            if not records:
                continue

            for rec in records:
                norad_id = rec.get("NORAD_CAT_ID")
                if not norad_id or norad_id in seen_norad_ids:
                    continue
                seen_norad_ids.add(norad_id)

                name = rec.get("OBJECT_NAME", f"NORAD-{norad_id}")
                intl_des = rec.get("OBJECT_ID", "")
                line1, line2 = build_tle_lines(rec)

                epoch_str = rec.get("EPOCH")
                if epoch_str:
                    try:
                        epoch = datetime.fromisoformat(epoch_str.replace("Z", "+00:00"))
                    except Exception:
                        epoch = datetime.now(timezone.utc)
                else:
                    epoch = datetime.now(timezone.utc)

                rcs = rec.get("RCS_SIZE", "")
                obj_type_resolved = obj_type
                object_type_field = rec.get("OBJECT_TYPE", "")
                if object_type_field == "DEB" or "debris" in group:
                    obj_type_resolved = "debris"
                elif object_type_field == "R/B":
                    obj_type_resolved = "rocket_body"

                meta_dict = {
                    "rcs_size": rcs,
                    "object_type_raw": object_type_field,
                    "group": group,
                    "launch_year": rec.get("LAUNCH_DATE", "")[:4] if rec.get("LAUNCH_DATE") else None,
                    "country": rec.get("COUNTRY_CODE", ""),
                    "launch_site": rec.get("SITE", ""),
                    "decay_date": rec.get("DECAY_DATE"),
                }
                tbl = CelestialObject.__table__
                stmt = insert(tbl).values(
                    norad_id=norad_id,
                    name=name,
                    object_type=obj_type_resolved,
                    source="celestrak",
                    international_designator=intl_des,
                    metadata=meta_dict,
                    updated_at=datetime.now(timezone.utc),
                ).on_conflict_do_update(
                    index_elements=["norad_id"],
                    set_={
                        "name": name,
                        "object_type": obj_type_resolved,
                        # Merge CelesTrak metadata into existing (preserves JSR enrichment)
                        "metadata": text("COALESCE(celestial_objects.metadata, '{}'::jsonb) || EXCLUDED.metadata::jsonb"),
                        "updated_at": datetime.now(timezone.utc),
                    },
                )
                await db.execute(stmt)

                obj_q = select(CelestialObject.id).where(CelestialObject.norad_id == norad_id)
                obj_id = (await db.execute(obj_q)).scalar_one()

                await db.execute(
                    update(OrbitalElement)
                    .where(OrbitalElement.object_id == obj_id, OrbitalElement.is_current == True)
                    .values(is_current=False)
                )

                elem_stmt = insert(OrbitalElement).values(
                    object_id=obj_id,
                    epoch=epoch,
                    tle_line1=line1,
                    tle_line2=line2,
                    bstar=rec.get("BSTAR"),
                    mean_motion=rec.get("MEAN_MOTION"),
                    mean_motion_dot=rec.get("MEAN_MOTION_DOT"),
                    mean_motion_ddot=rec.get("MEAN_MOTION_DDOT"),
                    eccentricity=rec.get("ECCENTRICITY"),
                    inclination_deg=rec.get("INCLINATION"),
                    longitude_asc_node_deg=rec.get("RA_OF_ASC_NODE"),
                    arg_perihelion_deg=rec.get("ARG_OF_PERICENTER"),
                    mean_anomaly_deg=rec.get("MEAN_ANOMALY"),
                    orbital_period_days=rec.get("PERIOD"),
                    semi_major_axis_au=rec.get("SEMIMAJOR_AXIS"),
                    is_current=True,
                ).on_conflict_do_nothing()
                await db.execute(elem_stmt)
                total_upserted += 1

            await db.commit()
            logger.info(f"CelesTrak group '{group}': processed {len(records)} records")

    logger.info(f"CelesTrak ingestion complete: {total_upserted} objects upserted")

    # Second pass: fetch raw TLE lines for key groups to store for display
    await _fetch_raw_tles(db)


TLE_GROUPS = ["stations", "active", "visual", "geo", "starlink", "weather", "noaa", "goes", "gps-ops", "galileo"]


def parse_tle_text(text: str) -> dict[int, tuple[str, str]]:
    """Parse 3-line TLE format into {norad_id: (line1, line2)}."""
    lines = [l.rstrip() for l in text.strip().split("\n") if l.strip()]
    result = {}
    i = 0
    while i < len(lines) - 1:
        # Try to find line1 (starts with '1 ')
        if lines[i].startswith("1 ") and i + 1 < len(lines) and lines[i + 1].startswith("2 "):
            line1 = lines[i]
            line2 = lines[i + 1]
            try:
                norad_id = int(line1[2:7].strip())
                result[norad_id] = (line1, line2)
            except (ValueError, IndexError):
                pass
            i += 2
        else:
            i += 1
    return result


async def _fetch_raw_tles(db: AsyncSession):
    """Fetch raw TLE text and update orbital_elements with line1/line2."""
    logger.info("Fetching raw TLE lines")
    updated = 0

    async with httpx.AsyncClient() as client:
        for group in TLE_GROUPS:
            try:
                resp = await client.get(BASE_URL, params={"GROUP": group, "FORMAT": "tle"}, timeout=30)
                resp.raise_for_status()
                tle_map = parse_tle_text(resp.text)
            except Exception as e:
                logger.warning(f"Failed to fetch TLE for group {group}: {e}")
                continue

            for norad_id, (line1, line2) in tle_map.items():
                obj_q = select(CelestialObject.id).where(CelestialObject.norad_id == norad_id)
                obj_id = (await db.execute(obj_q)).scalar_one_or_none()
                if not obj_id:
                    continue

                await db.execute(
                    update(OrbitalElement)
                    .where(OrbitalElement.object_id == obj_id, OrbitalElement.is_current == True)
                    .values(tle_line1=line1, tle_line2=line2)
                )
                updated += 1

            await db.commit()
            logger.info(f"TLE group '{group}': updated {len(tle_map)} TLE lines")

    logger.info(f"Raw TLE fetch complete: {updated} elements updated")
