"""Organization data ingester from JSR GCAT orgs.tsv."""

import logging

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from src.ingestion.jsr import fetch_tsv

logger = logging.getLogger(__name__)

ORGS_URL = "https://planet4589.org/space/gcat/tsv/tables/orgs.tsv"

_orgs_cache: dict[str, dict] = {}


async def ingest(db: AsyncSession):
    logger.info("Starting orgs ingestion")
    count = 0

    async with httpx.AsyncClient() as client:
        rows = await fetch_tsv(client, ORGS_URL)
        logger.info(f"Orgs: fetched {len(rows)} records")

        for rec in rows:
            code = rec.get("Code", "").strip()
            if not code or code == "-":
                continue

            # Handle possible column name variations
            name = (
                rec.get("English", "")
                or rec.get("Name", "")
                or rec.get("LongName", "")
            ).strip()
            if not name or name == "-":
                name = code

            country = (
                rec.get("State", "")
                or rec.get("Country", "")
            ).strip()
            if country == "-":
                country = ""

            org_type = (
                rec.get("Class", "")
                or rec.get("Type", "")
            ).strip()
            if org_type == "-":
                org_type = ""

            _orgs_cache[code] = {
                "name": name,
                "country": country,
                "type": org_type,
            }
            count += 1

    logger.info(f"Orgs ingestion complete: {count} organizations cached")


def get_orgs() -> dict[str, dict]:
    return _orgs_cache
