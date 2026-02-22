import json

from fastapi import APIRouter, Depends
from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.database import get_db
from src.models import CelestialObject

router = APIRouter()


async def get_redis():
    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        yield redis
    finally:
        await redis.aclose()


@router.get("/dsn/status")
async def get_dsn_status(redis: Redis = Depends(get_redis)):
    data = await redis.get("satdb:dsn:status:stations")
    if not data:
        return {"stations": {}, "updated_at": None}
    return json.loads(data)


@router.get("/dsn/status/spacecraft")
async def get_dsn_spacecraft(redis: Redis = Depends(get_redis)):
    data = await redis.get("satdb:dsn:status:spacecraft")
    if not data:
        return {"spacecraft": {}, "updated_at": None}
    return json.loads(data)


@router.get("/dsn/status/object/{object_id}")
async def get_dsn_object_status(
    object_id: int,
    db: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
):
    obj = (await db.execute(
        select(CelestialObject).where(CelestialObject.id == object_id)
    )).scalar_one_or_none()

    if not obj or not obj.jpl_id:
        return {"object_id": object_id, "name": None, "status": None, "updated_at": None}

    data = await redis.get("satdb:dsn:status:spacecraft")
    if not data:
        return {"object_id": object_id, "name": obj.name, "status": None, "updated_at": None}

    parsed = json.loads(data)
    spacecraft_data = parsed.get("spacecraft", {})
    jpl_id = obj.jpl_id
    status = spacecraft_data.get(jpl_id)

    return {
        "object_id": object_id,
        "name": obj.name,
        "jpl_id": jpl_id,
        "status": status,
        "updated_at": parsed.get("updated_at"),
    }
