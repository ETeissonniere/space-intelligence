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


async def _safe(name: str, coro, label: str):
    """Run a tracked ingester, catching exceptions so gather() continues."""
    try:
        await tracked(name, coro, label)
    except Exception as e:
        logger.error(f"{label} failed: {e}")


async def initial_load():
    logger.info("Running initial data load...")

    # Phase 1: Primary sources that create objects (run in parallel)
    logger.info("Phase 1: Loading primary data sources in parallel...")
    await asyncio.gather(
        _safe("celestrak", run_celestrak(), "CelesTrak"),
        _safe("horizons", run_horizons(), "Horizons"),
        _safe("sbdb", run_sbdb(), "SBDB"),
        _safe("neows", run_neows(), "NeoWs"),
        _safe("fireball", run_fireball(), "Fireball events"),
    )

    # Phase 2: Enrichment sources that depend on objects existing (run in parallel)
    logger.info("Phase 2: Enriching objects in parallel...")
    await asyncio.gather(
        _safe("jsr", run_jsr(), "JSR GCAT"),
        _safe("satcat_status", run_satcat_status(), "SATCAT status"),
        _safe("orgs", run_orgs(), "Orgs"),
        _safe("cad", run_cad(), "CAD close approach"),
        _safe("sentry", run_sentry(), "Sentry impact risk"),
        _safe("satnogs", run_satnogs(), "SatNOGS"),
    )

    logger.info("Initial data load complete")


async def main():
    logger.info("Starting SatDB ingestion worker")

    # Initial load
    await initial_load()

    # Schedule periodic refreshes
    scheduler = AsyncIOScheduler()
    scheduler.add_job(lambda: _safe("celestrak", run_celestrak(), "CelesTrak"), "interval", hours=settings.celestrak_interval_hours)
    scheduler.add_job(lambda: _safe("horizons", run_horizons(), "Horizons"), "interval", hours=settings.horizons_interval_hours)
    scheduler.add_job(lambda: _safe("sbdb", run_sbdb(), "SBDB"), "interval", hours=settings.sbdb_interval_hours)
    scheduler.add_job(lambda: _safe("neows", run_neows(), "NeoWs"), "interval", hours=settings.neows_interval_hours)
    scheduler.add_job(lambda: _safe("jsr", run_jsr(), "JSR GCAT"), "interval", hours=settings.jsr_interval_hours)
    scheduler.add_job(lambda: _safe("satcat_status", run_satcat_status(), "SATCAT status"), "interval", hours=settings.ops_status_interval_hours)
    scheduler.add_job(lambda: _safe("orgs", run_orgs(), "Orgs"), "interval", hours=settings.orgs_interval_hours)
    scheduler.add_job(lambda: _safe("cad", run_cad(), "CAD close approach"), "interval", hours=settings.cad_interval_hours)
    scheduler.add_job(lambda: _safe("sentry", run_sentry(), "Sentry impact risk"), "interval", hours=settings.sentry_interval_hours)
    scheduler.add_job(lambda: _safe("fireball", run_fireball(), "Fireball events"), "interval", hours=settings.fireball_interval_hours)
    scheduler.add_job(lambda: _safe("satnogs", run_satnogs(), "SatNOGS"), "interval", hours=settings.satnogs_interval_hours)
    scheduler.start()

    logger.info("Scheduler started, waiting...")
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
