import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from src.config import settings
from src.database import async_session
from src.ingestion import cad, celestrak, fireball, horizons, jsr, neows, orgs, satcat_status, satnogs, sbdb, sentry
from src.ingestion.status import set_status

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


async def run_satcat_status():
    async with async_session() as db:
        await satcat_status.ingest(db)


async def run_orgs():
    async with async_session() as db:
        await orgs.ingest(db)


async def run_cad():
    async with async_session() as db:
        await cad.ingest(db)


async def run_sentry():
    async with async_session() as db:
        await sentry.ingest(db)


async def run_fireball():
    async with async_session() as db:
        await fireball.ingest(db)


async def run_satnogs():
    async with async_session() as db:
        await satnogs.ingest(db)


async def tracked(name: str, coro, label: str):
    """Run an ingester coroutine and update status before/after."""
    try:
        await set_status(name, "running", f"Fetching {label} data...")
        await coro
        await set_status(name, "completed", f"{label} ingestion complete")
    except Exception as e:
        await set_status(name, "failed", str(e))
        raise


async def initial_load():
    logger.info("Running initial data load...")
    try:
        await tracked("celestrak", run_celestrak(), "CelesTrak")
    except Exception as e:
        logger.error(f"CelesTrak initial load failed: {e}")
    try:
        await tracked("horizons", run_horizons(), "Horizons")
    except Exception as e:
        logger.error(f"Horizons initial load failed: {e}")
    try:
        await tracked("sbdb", run_sbdb(), "SBDB")
    except Exception as e:
        logger.error(f"SBDB initial load failed: {e}")
    try:
        await tracked("neows", run_neows(), "NeoWs")
    except Exception as e:
        logger.error(f"NeoWs initial load failed: {e}")
    try:
        await tracked("jsr", run_jsr(), "JSR GCAT")
    except Exception as e:
        logger.error(f"JSR GCAT enrichment failed: {e}")
    try:
        await tracked("satcat_status", run_satcat_status(), "SATCAT status")
    except Exception as e:
        logger.error(f"SATCAT operational status enrichment failed: {e}")
    try:
        await tracked("orgs", run_orgs(), "Orgs")
    except Exception as e:
        logger.error(f"Orgs ingestion failed: {e}")
    try:
        await tracked("cad", run_cad(), "CAD close approach")
    except Exception as e:
        logger.error(f"CAD close approach ingestion failed: {e}")
    try:
        await tracked("sentry", run_sentry(), "Sentry impact risk")
    except Exception as e:
        logger.error(f"Sentry impact risk ingestion failed: {e}")
    try:
        await tracked("fireball", run_fireball(), "Fireball events")
    except Exception as e:
        logger.error(f"Fireball event ingestion failed: {e}")
    try:
        await tracked("satnogs", run_satnogs(), "SatNOGS")
    except Exception as e:
        logger.error(f"SatNOGS transmitter ingestion failed: {e}")
    logger.info("Initial data load complete")


async def scheduled_celestrak():
    try:
        await tracked("celestrak", run_celestrak(), "CelesTrak")
    except Exception as e:
        logger.error(f"CelesTrak scheduled refresh failed: {e}")


async def scheduled_horizons():
    try:
        await tracked("horizons", run_horizons(), "Horizons")
    except Exception as e:
        logger.error(f"Horizons scheduled refresh failed: {e}")


async def scheduled_sbdb():
    try:
        await tracked("sbdb", run_sbdb(), "SBDB")
    except Exception as e:
        logger.error(f"SBDB scheduled refresh failed: {e}")


async def scheduled_neows():
    try:
        await tracked("neows", run_neows(), "NeoWs")
    except Exception as e:
        logger.error(f"NeoWs scheduled refresh failed: {e}")


async def scheduled_jsr():
    try:
        await tracked("jsr", run_jsr(), "JSR GCAT")
    except Exception as e:
        logger.error(f"JSR GCAT scheduled refresh failed: {e}")


async def scheduled_satcat_status():
    try:
        await tracked("satcat_status", run_satcat_status(), "SATCAT status")
    except Exception as e:
        logger.error(f"SATCAT status scheduled refresh failed: {e}")


async def scheduled_orgs():
    try:
        await tracked("orgs", run_orgs(), "Orgs")
    except Exception as e:
        logger.error(f"Orgs scheduled refresh failed: {e}")


async def scheduled_cad():
    try:
        await tracked("cad", run_cad(), "CAD close approach")
    except Exception as e:
        logger.error(f"CAD scheduled refresh failed: {e}")


async def scheduled_sentry():
    try:
        await tracked("sentry", run_sentry(), "Sentry impact risk")
    except Exception as e:
        logger.error(f"Sentry scheduled refresh failed: {e}")


async def scheduled_fireball():
    try:
        await tracked("fireball", run_fireball(), "Fireball events")
    except Exception as e:
        logger.error(f"Fireball scheduled refresh failed: {e}")


async def scheduled_satnogs():
    try:
        await tracked("satnogs", run_satnogs(), "SatNOGS")
    except Exception as e:
        logger.error(f"SatNOGS scheduled refresh failed: {e}")


async def main():
    logger.info("Starting SatDB ingestion worker")

    # Initial load
    await initial_load()

    # Schedule periodic refreshes
    scheduler = AsyncIOScheduler()
    scheduler.add_job(scheduled_celestrak, "interval", hours=settings.celestrak_interval_hours)
    scheduler.add_job(scheduled_horizons, "interval", hours=settings.horizons_interval_hours)
    scheduler.add_job(scheduled_sbdb, "interval", hours=settings.sbdb_interval_hours)
    scheduler.add_job(scheduled_neows, "interval", hours=settings.neows_interval_hours)
    scheduler.add_job(scheduled_jsr, "interval", hours=settings.jsr_interval_hours)
    scheduler.add_job(scheduled_satcat_status, "interval", hours=settings.ops_status_interval_hours)
    scheduler.add_job(scheduled_orgs, "interval", hours=settings.orgs_interval_hours)
    scheduler.add_job(scheduled_cad, "interval", hours=settings.cad_interval_hours)
    scheduler.add_job(scheduled_sentry, "interval", hours=settings.sentry_interval_hours)
    scheduler.add_job(scheduled_fireball, "interval", hours=settings.fireball_interval_hours)
    scheduler.add_job(scheduled_satnogs, "interval", hours=settings.satnogs_interval_hours)
    scheduler.start()

    logger.info("Scheduler started, waiting...")
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
