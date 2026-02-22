import json
import logging

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.cache import redis_client
from src.database import get_db
from src.models import CelestialObject

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/dsn/status")
async def get_dsn_status():
    try:
        data = await redis_client.get("satdb:dsn:status:stations")
    except Exception:
        logger.warning("Redis error fetching DSN station status", exc_info=True)
        return {"stations": {}, "updated_at": None}
    if not data:
        return {"stations": {}, "updated_at": None}
    return json.loads(data)


@router.get("/dsn/status/spacecraft")
async def get_dsn_spacecraft():
    try:
        data = await redis_client.get("satdb:dsn:status:spacecraft")
    except Exception:
        logger.warning("Redis error fetching DSN spacecraft status", exc_info=True)
        return {"spacecraft": {}, "updated_at": None}
    if not data:
        return {"spacecraft": {}, "updated_at": None}
    return json.loads(data)


@router.get("/dsn/status/object/{object_id}")
async def get_dsn_object_status(
    object_id: int,
    db: AsyncSession = Depends(get_db),
):
    obj = (await db.execute(
        select(CelestialObject).where(CelestialObject.id == object_id)
    )).scalar_one_or_none()

    if not obj or not obj.jpl_id:
        return {"object_id": object_id, "name": None, "status": None, "updated_at": None}

    try:
        data = await redis_client.get("satdb:dsn:status:spacecraft")
    except Exception:
        logger.warning("Redis error fetching DSN spacecraft status", exc_info=True)
        return {"object_id": object_id, "name": obj.name, "status": None, "updated_at": None}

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
