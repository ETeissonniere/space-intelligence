import json
import logging
from datetime import datetime, timezone

from src.cache import redis_client

logger = logging.getLogger(__name__)

REDIS_KEY = "satdb:worker:status"


async def set_status(name: str, state: str, message: str = "", progress: str = "") -> None:
    now = datetime.now(timezone.utc).isoformat()

    raw = await redis_client.hget(REDIS_KEY, name)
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
    await redis_client.hset(REDIS_KEY, name, json.dumps(entry))


async def get_all_status() -> dict:
    raw = await redis_client.hgetall(REDIS_KEY)
    return {k: json.loads(v) for k, v in raw.items()}
