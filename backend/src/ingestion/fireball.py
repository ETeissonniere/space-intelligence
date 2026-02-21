import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.celestial_object import CelestialObject

logger = logging.getLogger(__name__)

FIREBALL_API_URL = "https://ssd-api.jpl.nasa.gov/fireball.api"


def parse_float(value):
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (ValueError, TypeError):
        return None


def build_coordinate(value, direction, positive_dir):
    val = parse_float(value)
    if val is None or not direction:
        return None
    if direction.upper() == positive_dir.upper():
        return val
    return -val


async def ingest(db: AsyncSession):
    logger.info("Starting NASA Fireball ingestion")
    now = datetime.now(timezone.utc)

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(FIREBALL_API_URL, timeout=60)
            resp.raise_for_status()
            payload = resp.json()
        except Exception as e:
            logger.error(f"Failed to fetch fireball data: {e}")
            return

    fields = payload.get("fields", [])
    rows = payload.get("data", [])
    logger.info(f"Fetched {len(rows)} fireball events")

    total = 0
    for i, row in enumerate(rows):
        rec = dict(zip(fields, row))

        date_str = rec.get("date", "")
        name = f"Fireball {date_str}" if date_str else f"Fireball event {i}"

        lat = build_coordinate(rec.get("lat"), rec.get("lat-dir"), "N")
        lon = build_coordinate(rec.get("lon"), rec.get("lon-dir"), "E")

        energy_raw = parse_float(rec.get("energy"))
        energy_j = energy_raw * 1e10 if energy_raw is not None else None

        extra_data = {}
        if lat is not None:
            extra_data["fireball_lat"] = lat
        if lon is not None:
            extra_data["fireball_lon"] = lon
        alt = parse_float(rec.get("alt"))
        if alt is not None:
            extra_data["fireball_alt_km"] = alt
        if energy_j is not None:
            extra_data["fireball_energy_j"] = energy_j
        impact_kt = parse_float(rec.get("impact-e"))
        if impact_kt is not None:
            extra_data["fireball_impact_kt"] = impact_kt
        vel = parse_float(rec.get("vel"))
        if vel is not None:
            extra_data["fireball_velocity_km_s"] = vel
        if date_str:
            extra_data["fireball_date"] = date_str

        existing = await db.execute(
            select(CelestialObject).where(
                CelestialObject.name == name,
                CelestialObject.source == "nasa_fireball",
            )
        )
        obj = existing.scalar_one_or_none()

        if obj:
            obj.extra_data = extra_data
            obj.updated_at = now
        else:
            obj = CelestialObject(
                name=name,
                object_type="fireball",
                source="nasa_fireball",
                extra_data=extra_data,
                updated_at=now,
            )
            db.add(obj)

        total += 1

        if total % 2000 == 0:
            await db.commit()
            logger.info(f"Fireball ingestion: committed {total} events")

    await db.commit()
    logger.info(f"Fireball ingestion complete: {total} events processed")
