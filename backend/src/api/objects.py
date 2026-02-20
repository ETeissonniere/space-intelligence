from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.models import CelestialObject, OrbitalElement
from src.schemas.objects import ObjectDetail, ObjectListResponse, ObjectSummary, OrbitalElementOut

router = APIRouter()


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get("/objects", response_model=ObjectListResponse)
async def list_objects(
    type: str | None = None,
    source: str | None = None,
    search: str | None = None,
    hazardous: bool | None = None,
    owner: str | None = None,
    country: str | None = None,
    limit: int = Query(default=100, le=10000),
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
):
    q = select(CelestialObject)
    count_q = select(func.count()).select_from(CelestialObject)

    if type:
        q = q.where(CelestialObject.object_type == type)
        count_q = count_q.where(CelestialObject.object_type == type)
    if source:
        q = q.where(CelestialObject.source == source)
        count_q = count_q.where(CelestialObject.source == source)
    if search:
        safe_search = _escape_like(search)
        pattern = f"%{safe_search}%"
        q = q.where(CelestialObject.name.ilike(pattern))
        count_q = count_q.where(CelestialObject.name.ilike(pattern))
    if hazardous is not None:
        q = q.where(CelestialObject.is_potentially_hazardous == hazardous)
        count_q = count_q.where(CelestialObject.is_potentially_hazardous == hazardous)
    if owner:
        safe_owner = _escape_like(owner)
        q = q.where(CelestialObject.extra_data["owner"].astext.ilike(f"%{safe_owner}%"))
        count_q = count_q.where(CelestialObject.extra_data["owner"].astext.ilike(f"%{safe_owner}%"))
    if country:
        q = q.where(CelestialObject.extra_data["state"].astext == country)
        count_q = count_q.where(CelestialObject.extra_data["state"].astext == country)

    total = (await db.execute(count_q)).scalar() or 0

    if search:
        # Prioritize: exact match > prefix match > substring match
        relevance = case(
            (func.upper(CelestialObject.name) == search.upper(), 0),
            (CelestialObject.name.ilike(f"{safe_search}%"), 1),
            (CelestialObject.name.ilike(f"{safe_search} %"), 1),
            (CelestialObject.name.ilike(f"% {safe_search} %"), 2),
            (CelestialObject.name.ilike(f"%({safe_search})%"), 2),
            else_=3,
        )
        q = q.order_by(relevance, CelestialObject.name)
    else:
        q = q.order_by(CelestialObject.name)

    q = q.offset(offset).limit(limit)
    result = (await db.execute(q)).scalars().all()

    items = [ObjectSummary.model_validate(obj) for obj in result]
    return ObjectListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/objects/{object_id}", response_model=ObjectDetail)
async def get_object(object_id: int, db: AsyncSession = Depends(get_db)):
    q = select(CelestialObject).where(CelestialObject.id == object_id)
    obj = (await db.execute(q)).scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found")

    elem_q = (
        select(OrbitalElement)
        .where(OrbitalElement.object_id == object_id, OrbitalElement.is_current == True)
        .limit(1)
    )
    elem = (await db.execute(elem_q)).scalar_one_or_none()

    detail = ObjectDetail.model_validate(obj)
    if elem:
        detail.current_elements = OrbitalElementOut.model_validate(elem)
    return detail
