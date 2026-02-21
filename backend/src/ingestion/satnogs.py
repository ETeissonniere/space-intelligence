import logging
from datetime import datetime, timezone
from collections import defaultdict

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)
SATNOGS_URL = "https://db.satnogs.org/api/transmitters/"
BATCH_SIZE = 2000


async def ingest(db: AsyncSession):
    logger.info("Starting SatNOGS transmitter ingestion")
    now = datetime.now(timezone.utc)

    # Fetch all transmitters (API may return a plain list or paginated response)
    transmitters = []
    async with httpx.AsyncClient() as client:
        url = f"{SATNOGS_URL}?format=json"
        while url:
            try:
                resp = await client.get(url, timeout=60)
                resp.raise_for_status()
                data = resp.json()
            except Exception as e:
                logger.warning(f"Failed to fetch SatNOGS page: {e}")
                break

            if isinstance(data, list):
                # Non-paginated: plain list of all transmitters
                transmitters.extend(data)
                url = None
            else:
                # Paginated DRF response
                transmitters.extend(data.get("results", []))
                url = data.get("next")
            logger.info(f"SatNOGS: fetched {len(transmitters)} transmitters so far")

    # Group by NORAD ID, only keep alive transmitters
    by_norad = defaultdict(list)
    for tx in transmitters:
        if not tx.get("alive"):
            continue
        norad_id = tx.get("norad_cat_id")
        if norad_id:
            by_norad[norad_id].append({
                "description": tx.get("description", ""),
                "alive": tx.get("alive", False),
                "type": tx.get("type", ""),
                "uplink_low": tx.get("uplink_low"),
                "uplink_high": tx.get("uplink_high"),
                "downlink_low": tx.get("downlink_low"),
                "downlink_high": tx.get("downlink_high"),
                "mode": tx.get("mode", ""),
                "baud": tx.get("baud"),
                "status": tx.get("status", ""),
            })

    # Enrich objects — commit each update individually to avoid holding long
    # locks that deadlock against other concurrent ingesters.
    enriched = 0
    processed = 0
    for norad_id, txs in by_norad.items():
        try:
            q = select(CelestialObject).where(CelestialObject.norad_id == norad_id)
            obj = (await db.execute(q)).scalar_one_or_none()
            if obj:
                meta = dict(obj.extra_data) if obj.extra_data else {}
                meta["transmitters"] = txs
                obj.extra_data = meta
                obj.updated_at = now
                await db.commit()
                enriched += 1
        except Exception as e:
            await db.rollback()
            logger.warning(f"Failed to enrich NORAD {norad_id}: {e}")

        processed += 1
        if processed % BATCH_SIZE == 0:
            logger.info(f"SatNOGS progress: {processed}/{len(by_norad)} processed")

    logger.info(f"SatNOGS ingestion complete: {enriched} satellites enriched with transmitter data")
