from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.models import CelestialObject

router = APIRouter()

EARTH_TYPES = {"satellite", "rocket_body", "debris"}


@router.get("/filters")
async def get_filter_options(
    view: str = Query(default="all", description="'earth' to limit to satellite types"),
    db: AsyncSession = Depends(get_db),
):
    type_q = (
        select(CelestialObject.object_type, func.count())
        .group_by(CelestialObject.object_type)
        .order_by(func.count().desc())
    )
    if view == "earth":
        type_q = type_q.where(CelestialObject.object_type.in_(EARTH_TYPES))
    type_rows = (await db.execute(type_q)).all()

    source_q = (
        select(CelestialObject.source, func.count())
        .group_by(CelestialObject.source)
        .order_by(func.count().desc())
    )
    source_rows = (await db.execute(source_q)).all()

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
    owner_rows = (await db.execute(owner_q)).all()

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
    country_rows = (await db.execute(country_q)).all()

    return {
        "types": [{"value": r[0], "count": r[1]} for r in type_rows],
        "sources": [{"value": r[0], "count": r[1]} for r in source_rows],
        "owners": [{"value": r[0], "count": r[1]} for r in owner_rows],
        "countries": [{"value": r[0], "count": r[1]} for r in country_rows],
    }
