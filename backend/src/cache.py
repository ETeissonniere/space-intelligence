import json
import logging
from functools import wraps

import redis.asyncio as aioredis

from src.config import settings

logger = logging.getLogger(__name__)

# Shared connection pool — reused across all Redis consumers
_pool = aioredis.ConnectionPool.from_url(settings.redis_url, decode_responses=True)
redis_client = aioredis.Redis(connection_pool=_pool)


async def get_cached(key: str) -> dict | list | None:
    """Get a cached JSON value from Redis."""
    try:
        raw = await redis_client.get(key)
        if raw is not None:
            return json.loads(raw)
    except Exception:
        logger.debug("Cache miss or error for key %s", key)
    return None


async def set_cached(key: str, value, ttl_seconds: int) -> None:
    """Store a JSON-serializable value in Redis with a TTL."""
    try:
        await redis_client.set(key, json.dumps(value, default=str), ex=ttl_seconds)
    except Exception:
        logger.warning("Failed to set cache for key %s", key, exc_info=True)


async def invalidate_cache(pattern: str) -> int:
    """Delete all keys matching the given pattern using SCAN (non-blocking)."""
    deleted = 0
    try:
        async for key in redis_client.scan_iter(match=pattern, count=100):
            await redis_client.delete(key)
            deleted += 1
    except Exception:
        logger.warning("Failed to invalidate cache pattern %s", pattern, exc_info=True)
    return deleted
