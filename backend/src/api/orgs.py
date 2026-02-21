import logging
import time

import httpx
from fastapi import APIRouter

from src.ingestion.jsr import fetch_tsv

logger = logging.getLogger(__name__)
router = APIRouter()

ORGS_URL = "https://planet4589.org/space/gcat/tsv/tables/orgs.tsv"
_cache: dict[str, dict] = {}
_cache_time: float = 0
CACHE_TTL = 3600  # 1 hour


async def _load_orgs() -> dict[str, dict]:
    global _cache, _cache_time
    now = time.monotonic()
    if _cache and (now - _cache_time) < CACHE_TTL:
        return _cache

    async with httpx.AsyncClient() as client:
        rows = await fetch_tsv(client, ORGS_URL)

    result = {}
    for rec in rows:
        code = rec.get("Code", "").strip()
        if not code or code == "-":
            continue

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

        result[code] = {"name": name, "country": country, "type": org_type}

    _cache = result
    _cache_time = now
    logger.info(f"Orgs API: loaded {len(result)} organizations")
    return result


@router.get("/orgs")
async def list_orgs():
    return await _load_orgs()
