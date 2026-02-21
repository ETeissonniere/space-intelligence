import logging
import re
from datetime import datetime, timezone

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)
SENTRY_URL = "https://ssd-api.jpl.nasa.gov/sentry.api"
BATCH_SIZE = 200


def _normalize_des(des: str) -> str:
    """Strip parentheses and extra whitespace from a designation."""
    return re.sub(r"[()]", "", des).strip()


async def _find_object(db: AsyncSession, des: str) -> CelestialObject | None:
    stripped = _normalize_des(des)

    # 1. Try matching des against spkid directly
    result = await db.execute(
        select(CelestialObject).where(CelestialObject.spkid == stripped).limit(1)
    )
    obj = result.scalar_one_or_none()
    if obj:
        return obj

    # 2. Try case-insensitive match against name
    result = await db.execute(
        select(CelestialObject).where(func.lower(CelestialObject.name) == stripped.lower()).limit(1)
    )
    obj = result.scalar_one_or_none()
    if obj:
        return obj

    # 3. Try extracting numeric part for spkid match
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


async def ingest(db: AsyncSession):
    logger.info("Starting Sentry impact risk ingestion")
    now = datetime.now(timezone.utc)

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(SENTRY_URL, timeout=60)
            resp.raise_for_status()
            payload = resp.json()
        except Exception as e:
            logger.warning(f"Failed to fetch Sentry data: {e}")
            return

    items = payload.get("data", [])
    logger.info(f"Sentry returned {len(items)} impact risk objects")

    matched = 0
    unmatched = 0

    for i, item in enumerate(items):
        des = (item.get("des") or "").strip()
        if not des:
            continue

        obj = await _find_object(db, des)
        if not obj:
            unmatched += 1
            continue

        # Parse fields safely
        try:
            torino = int(item["ts_max"])
        except (KeyError, TypeError, ValueError):
            torino = None

        try:
            palermo = float(item["ps_cum"])
        except (KeyError, TypeError, ValueError):
            palermo = None

        impact_probability = item.get("ip") or None
        impact_year_range = item.get("range") or None

        meta = dict(obj.extra_data) if obj.extra_data else {}
        if torino is not None:
            meta["torino_scale"] = torino
        if palermo is not None:
            meta["palermo_scale"] = palermo
        if impact_probability is not None:
            meta["impact_probability"] = impact_probability
        if impact_year_range is not None:
            meta["impact_year_range"] = impact_year_range

        obj.extra_data = meta
        obj.updated_at = now

        try:
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.warning(f"Failed to enrich Sentry for {des}: {e}")
            continue

        matched += 1

        if (i + 1) % BATCH_SIZE == 0:
            logger.info(f"Sentry: processed {i + 1}/{len(items)}, matched so far: {matched}")
    logger.info(
        f"Sentry ingestion complete: {matched} matched, {unmatched} unmatched out of {len(items)} total"
    )
