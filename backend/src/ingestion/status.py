import json
import logging
from datetime import datetime, timezone

import redis.asyncio as aioredis

from src.config import settings

logger = logging.getLogger(__name__)

REDIS_KEY = "satdb:worker:status"

_redis: aioredis.Redis | None = None


async def _get_redis() -> aioredis.Redis:
    global _redis
    if _redis is None:
        _redis = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _redis


async def set_status(name: str, state: str, message: str = "", progress: str = "") -> None:
    now = datetime.now(timezone.utc).isoformat()
    r = await _get_redis()

    raw = await r.hget(REDIS_KEY, name)
    existing = json.loads(raw) if raw else {}

    started_at = existing.get("started_at")
    completed_at = existing.get("completed_at")

    if state == "running":
        started_at = now
        completed_at = None
    elif state in ("completed", "failed"):
        completed_at = now

    entry = {
        "state": state,
        "started_at": started_at,
        "completed_at": completed_at,
        "message": message,
        "progress": progress,
    }
    await r.hset(REDIS_KEY, name, json.dumps(entry))


async def get_all_status() -> dict:
    r = await _get_redis()
    raw = await r.hgetall(REDIS_KEY)
    return {k: json.loads(v) for k, v in raw.items()}
