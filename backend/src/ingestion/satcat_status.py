"""CelesTrak SATCAT operational status ingester.

Fetches https://celestrak.org/pub/satcat.csv and enriches existing
celestial_objects with the ops_status field. Never creates new objects.
"""

import csv
import io
import logging

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)

SATCAT_URL = "https://celestrak.org/pub/satcat.csv"
BATCH_SIZE = 2000

# Valid operational status codes from CelesTrak
# +  Operational
# -  Nonoperational
# P  Partially Operational
# B  Backup/Standby
# S  Spare
# X  Extended Mission
# D  Decayed
# ?  Unknown


async def ingest(db: AsyncSession):
    logger.info("Starting SATCAT operational status ingestion")

    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(SATCAT_URL, timeout=60)
            resp.raise_for_status()
        except Exception as e:
            logger.error(f"Failed to fetch SATCAT CSV: {e}")
            return

    reader = csv.DictReader(io.StringIO(resp.text))
    rows = list(reader)
    logger.info(f"SATCAT: fetched {len(rows)} records")

    updated = 0
    skipped = 0
    processed = 0

    for rec in rows:
        try:
            norad_str = rec.get("NORAD_CAT_ID", "").strip()
            if not norad_str:
                skipped += 1
                continue

            try:
                norad_id = int(norad_str)
            except ValueError:
                skipped += 1
                continue

            ops_status = rec.get("OPS_STATUS_CODE", "").strip()
            if not ops_status:
                skipped += 1
                continue

            obj_q = select(CelestialObject).where(CelestialObject.norad_id == norad_id)
            obj = (await db.execute(obj_q)).scalar_one_or_none()
            if not obj:
                skipped += 1
                continue

            existing_meta = dict(obj.extra_data) if obj.extra_data else {}
            existing_meta.update({"ops_status": ops_status})
            obj.extra_data = existing_meta
            await db.commit()
            updated += 1

        except Exception as e:
            await db.rollback()
            logger.warning(f"Error processing SATCAT record {rec.get('NORAD_CAT_ID', '?')}: {e}")

        processed += 1
        if processed % BATCH_SIZE == 0:
            logger.info(f"SATCAT progress: {processed}/{len(rows)} processed, {updated} updated, {skipped} skipped")
    logger.info(
        f"SATCAT operational status ingestion complete: {processed} processed, {updated} updated, {skipped} skipped"
    )
