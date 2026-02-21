import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from src.config import settings
from src.database import async_session
from src.ingestion import celestrak, horizons, jsr, neows, sbdb

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


async def run_celestrak():
    async with async_session() as db:
        await celestrak.ingest(db)


async def run_horizons():
    async with async_session() as db:
        await horizons.ingest(db)


async def run_sbdb():
    async with async_session() as db:
        await sbdb.ingest(db)


async def run_neows():
    async with async_session() as db:
        await neows.ingest(db)


async def run_jsr():
    async with async_session() as db:
        await jsr.ingest(db)


async def initial_load():
    logger.info("Running initial data load...")
    try:
        await run_celestrak()
    except Exception as e:
        logger.error(f"CelesTrak initial load failed: {e}")
    try:
        await run_horizons()
    except Exception as e:
        logger.error(f"Horizons initial load failed: {e}")
    try:
        await run_sbdb()
    except Exception as e:
        logger.error(f"SBDB initial load failed: {e}")
    try:
        await run_neows()
    except Exception as e:
        logger.error(f"NeoWs initial load failed: {e}")
    try:
        await run_jsr()
    except Exception as e:
        logger.error(f"JSR GCAT enrichment failed: {e}")
    logger.info("Initial data load complete")


async def main():
    logger.info("Starting SatDB ingestion worker")

    # Initial load
    await initial_load()

    # Schedule periodic refreshes
    scheduler = AsyncIOScheduler()
    scheduler.add_job(run_celestrak, "interval", hours=settings.celestrak_interval_hours)
    scheduler.add_job(run_horizons, "interval", hours=settings.horizons_interval_hours)
    scheduler.add_job(run_sbdb, "interval", hours=settings.sbdb_interval_hours)
    scheduler.add_job(run_neows, "interval", hours=settings.neows_interval_hours)
    scheduler.add_job(run_jsr, "interval", hours=settings.jsr_interval_hours)
    scheduler.start()

    logger.info("Scheduler started, waiting...")
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
