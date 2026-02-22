from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from src.cache import get_cached, set_cached
from src.database import get_db
from src.models import CelestialObject
from src.schemas.objects import StatsResponse

router = APIRouter()

STATS_CACHE_KEY = "satdb:cache:stats"
STATS_TTL = 300  # 5 minutes


@router.get("/stats", response_model=StatsResponse)
async def get_stats(db: AsyncSession = Depends(get_db)):
    cached = await get_cached(STATS_CACHE_KEY)
    if cached is not None:
        return cached

    total_q = select(func.count()).select_from(CelestialObject)
    total = (await db.execute(total_q)).scalar() or 0

    by_type_q = select(CelestialObject.object_type, func.count()).group_by(CelestialObject.object_type)
    rows = (await db.execute(by_type_q)).all()
    by_type = {r[0]: r[1] for r in rows}

    last_update_q = select(CelestialObject.source, func.max(CelestialObject.updated_at)).group_by(CelestialObject.source)
    update_rows = (await db.execute(last_update_q)).all()
    last_update = {r[0]: r[1].isoformat() if r[1] else None for r in update_rows}

    result = StatsResponse(total_objects=total, by_type=by_type, last_update=last_update)
    await set_cached(STATS_CACHE_KEY, result.model_dump(), STATS_TTL)
    return result
