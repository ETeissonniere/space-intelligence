import logging
import re
from datetime import datetime, timezone

import httpx
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)

CAD_URL = "https://ssd-api.jpl.nasa.gov/cad.api"
AU_TO_KM = 149597870.7


async def ingest(db: AsyncSession):
    logger.info("Starting CNEOS CAD ingestion")

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(
                CAD_URL,
                params={
                    "dist-max": "0.05",
                    "date-min": "2020-01-01",
                    "date-max": "2030-01-01",
                    "fullname": "true",
                },
                timeout=120,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as e:
            logger.warning(f"Failed to fetch CAD data: {e}")
            return

    fields = data.get("fields", [])
    rows = data.get("data", [])
    logger.info(f"CAD: fetched {len(rows)} close approach records")

    # Group close approaches by designation
    approaches_by_des: dict[str, list[dict]] = {}
    for row in rows:
        rec = dict(zip(fields, row))
        des = (rec.get("des") or "").strip()
        if not des:
            continue

        try:
            v_rel_km_s = float(rec.get("v_rel") or 0)
            dist_au = float(rec.get("dist") or 0)
        except (ValueError, TypeError):
            continue

        ca_entry = {
            "date": rec.get("cd"),
            "velocity_kph": str(v_rel_km_s * 3600),
            "miss_distance_km": str(dist_au * AU_TO_KM),
            "orbiting_body": rec.get("body") or "Earth",
        }

        if des not in approaches_by_des:
            approaches_by_des[des] = []
        approaches_by_des[des].append(ca_entry)

    logger.info(f"CAD: grouped into {len(approaches_by_des)} unique designations")

    now = datetime.now(timezone.utc)
    total_matched = 0
    total_unmatched = 0
    batch_count = 0

    for des, ca_list in approaches_by_des.items():
        obj = await _find_object(db, des)

        if obj is None:
            total_unmatched += 1
            continue

        meta = dict(obj.extra_data) if obj.extra_data else {}
        meta["close_approaches"] = ca_list
        obj.extra_data = meta
        obj.updated_at = now

        try:
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.warning(f"Failed to enrich CAD for {des}: {e}")
            total_unmatched += 1
            continue

        total_matched += 1
    logger.info(
        f"CAD ingestion complete: {total_matched} matched, {total_unmatched} unmatched"
    )


async def _find_object(db: AsyncSession, des: str) -> CelestialObject | None:
    des_stripped = re.sub(r"[()]", "", des).strip()

    # Try exact spkid match
    result = await db.execute(
        select(CelestialObject).where(CelestialObject.spkid == des_stripped).limit(1)
    )
    obj = result.scalar_one_or_none()
    if obj:
        return obj

    # Try case-insensitive name match
    result = await db.execute(
        select(CelestialObject).where(
            CelestialObject.name.ilike(des_stripped)
        ).limit(1)
    )
    obj = result.scalar_one_or_none()
    if obj:
        return obj

    # Try extracting numeric part from des for spkid match
    numeric_match = re.search(r"\d+", des)
    if numeric_match:
        numeric_id = numeric_match.group(0)
        result = await db.execute(
            select(CelestialObject).where(CelestialObject.spkid == numeric_id).limit(1)
        )
        obj = result.scalar_one_or_none()
        if obj:
            return obj

    return None
