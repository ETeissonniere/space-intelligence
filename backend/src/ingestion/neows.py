import logging
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.models import CelestialObject

logger = logging.getLogger(__name__)

NEOWS_URL = "https://api.nasa.gov/neo/rest/v1/feed"


async def ingest(db: AsyncSession):
    logger.info("Starting NASA NeoWs ingestion")
    now = datetime.now(timezone.utc)
    start_date = now.strftime("%Y-%m-%d")
    end_date = (now + timedelta(days=7)).strftime("%Y-%m-%d")

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(
                NEOWS_URL,
                params={
                    "start_date": start_date,
                    "end_date": end_date,
                    "api_key": settings.nasa_api_key,
                },
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as e:
            logger.warning(f"Failed to fetch NeoWs: {e}")
            return

    neo_objects = data.get("near_earth_objects", {})
    total = 0

    for date_str, neos in neo_objects.items():
        for neo in neos:
            neo_name = neo.get("name", "Unknown NEO")
            spkid = neo.get("neo_reference_id", "")
            is_hazardous = neo.get("is_potentially_hazardous_asteroid", False)

            diameter_data = neo.get("estimated_diameter", {}).get("kilometers", {})
            diameter_min = diameter_data.get("estimated_diameter_min")
            diameter_max = diameter_data.get("estimated_diameter_max")
            avg_diameter = None
            if diameter_min and diameter_max:
                avg_diameter = (diameter_min + diameter_max) / 2

            close_approaches = []
            for ca in neo.get("close_approach_data", []):
                close_approaches.append({
                    "date": ca.get("close_approach_date_full"),
                    "velocity_kph": ca.get("relative_velocity", {}).get("kilometers_per_hour"),
                    "miss_distance_km": ca.get("miss_distance", {}).get("kilometers"),
                    "orbiting_body": ca.get("orbiting_body"),
                })

            abs_mag = neo.get("absolute_magnitude_h")

            # Check if already exists from SBDB
            existing = await db.execute(
                select(CelestialObject).where(CelestialObject.spkid == spkid)
            )
            obj = existing.scalar_one_or_none()

            if obj:
                obj.is_potentially_hazardous = is_hazardous
                meta = dict(obj.extra_data) if obj.extra_data else {}
                meta["close_approaches"] = close_approaches
                meta["neows_name"] = neo_name
                obj.extra_data = meta
                obj.updated_at = now
            else:
                obj = CelestialObject(
                    spkid=spkid,
                    name=neo_name,
                    object_type="asteroid",
                    source="nasa_neows",
                    is_potentially_hazardous=is_hazardous,
                    absolute_magnitude=abs_mag,
                    radius_km=avg_diameter / 2 if avg_diameter else None,
                    extra_data={
                        "close_approaches": close_approaches,
                    },
                    updated_at=now,
                )
                db.add(obj)

            total += 1

    await db.commit()
    logger.info(f"NeoWs ingestion complete: {total} NEOs processed")
