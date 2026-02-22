import asyncio

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.cache import get_cached, set_cached
from src.database import async_session, get_db
from src.models import CelestialObject

router = APIRouter()

EARTH_TYPES = {"satellite", "rocket_body", "debris"}
FILTERS_CACHE_PREFIX = "satdb:cache:filters"
FILTERS_TTL = 300  # 5 minutes


async def _run_query(stmt):
    """Execute a query in its own session so multiple queries can run concurrently."""
    async with async_session() as session:
        return (await session.execute(stmt)).all()


@router.get("/filters")
async def get_filter_options(
    view: str = Query(default="all", description="'earth' to limit to satellite types"),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"{FILTERS_CACHE_PREFIX}:{view}"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    type_q = (
        select(CelestialObject.object_type, func.count())
        .group_by(CelestialObject.object_type)
        .order_by(func.count().desc())
    )
    if view == "earth":
        type_q = type_q.where(CelestialObject.object_type.in_(EARTH_TYPES))

    source_q = (
        select(CelestialObject.source, func.count())
        .group_by(CelestialObject.source)
        .order_by(func.count().desc())
    )

    owner_q = (
        select(
            CelestialObject.extra_data["owner"].astext.label("owner"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["owner"].astext.isnot(None),
            CelestialObject.extra_data["owner"].astext != "",
        )
        .group_by("owner")
        .order_by(func.count().desc())
        .limit(100)
    )

    country_q = (
        select(
            CelestialObject.extra_data["state"].astext.label("country"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["state"].astext.isnot(None),
            CelestialObject.extra_data["state"].astext != "",
        )
        .group_by("country")
        .order_by(func.count().desc())
        .limit(100)
    )

    discipline_q = (
        select(
            CelestialObject.extra_data["mission_discipline"].astext.label("discipline"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["mission_discipline"].astext.isnot(None),
            CelestialObject.extra_data["mission_discipline"].astext != "",
        )
        .group_by("discipline")
        .order_by(func.count().desc())
        .limit(100)
    )

    ops_status_q = (
        select(
            CelestialObject.extra_data["ops_status"].astext.label("ops_status"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["ops_status"].astext.isnot(None),
            CelestialObject.extra_data["ops_status"].astext != "",
        )
        .group_by("ops_status")
        .order_by(func.count().desc())
    )

    spectral_q = (
        select(
            CelestialObject.extra_data["spectral_type"].astext.label("spectral_type"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["spectral_type"].astext.isnot(None),
            CelestialObject.extra_data["spectral_type"].astext != "",
        )
        .group_by("spectral_type")
        .order_by(func.count().desc())
    )

    # Run all 7 GROUP BY queries concurrently, each in its own session
    (
        type_rows, source_rows, owner_rows, country_rows,
        discipline_rows, ops_status_rows, spectral_rows,
    ) = await asyncio.gather(
        _run_query(type_q),
        _run_query(source_q),
        _run_query(owner_q),
        _run_query(country_q),
        _run_query(discipline_q),
        _run_query(ops_status_q),
        _run_query(spectral_q),
    )

    result = {
        "types": [{"value": r[0], "count": r[1]} for r in type_rows],
        "sources": [{"value": r[0], "count": r[1]} for r in source_rows],
        "owners": [{"value": r[0], "count": r[1]} for r in owner_rows],
        "countries": [{"value": r[0], "count": r[1]} for r in country_rows],
        "disciplines": [{"value": r[0], "count": r[1]} for r in discipline_rows],
        "ops_statuses": [{"value": r[0], "count": r[1]} for r in ops_status_rows],
        "spectral_types": [{"value": r[0], "count": r[1]} for r in spectral_rows],
    }
    await set_cached(cache_key, result, FILTERS_TTL)
    return result
