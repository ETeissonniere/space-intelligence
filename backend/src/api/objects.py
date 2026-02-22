import math

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.ingestion.wikipedia import fetch_on_demand
from src.limiter import limiter
from src.models import CelestialObject, OrbitalElement
from src.schemas.objects import ObjectDetail, ObjectListResponse, ObjectSummary, OrbitalElementOut

router = APIRouter()

# Constants for satellite orbital calculations
GM_EARTH = 398600.4418  # km^3/s^2
R_EARTH_KM = 6371.0
TWO_PI = 2 * math.pi


def _compute_derived_orbital(elem, object_type: str) -> dict:
    """Compute derived orbital properties for Earth-orbiting objects."""
    derived = {}

    if object_type not in ("satellite", "rocket_body", "debris"):
        return derived

    mm = elem.mean_motion  # rev/day
    ecc = elem.eccentricity

    if not mm or mm <= 0:
        return derived

    # Convert mean motion to rad/s
    n_rad_s = mm * TWO_PI / 86400.0

    # Semi-major axis (km): a = (GM / n^2)^(1/3)
    a_km = (GM_EARTH / (n_rad_s**2)) ** (1.0 / 3.0)
    derived["semi_major_axis_km"] = round(a_km, 3)

    if ecc is not None and 0 <= ecc < 1:
        apogee_alt = a_km * (1 + ecc) - R_EARTH_KM
        perigee_alt = a_km * (1 - ecc) - R_EARTH_KM
        derived["apogee_altitude_km"] = round(apogee_alt, 3)
        derived["perigee_altitude_km"] = round(perigee_alt, 3)

        # Orbital velocity at mean distance (circular approximation)
        v_km_s = math.sqrt(GM_EARTH / a_km)
        derived["velocity_km_s"] = round(v_km_s, 3)

        # Orbit classification
        inc = elem.inclination_deg or 0
        if apogee_alt < 2000:
            orbit_class = "LEO"
        elif abs(apogee_alt - 35786) < 200 and ecc < 0.01:
            orbit_class = "GEO"
        elif apogee_alt > 35786 and perigee_alt < 2000:
            orbit_class = "HEO"
        elif (apogee_alt + perigee_alt) / 2 < 35786:
            orbit_class = "MEO"
        else:
            orbit_class = "HEO"

        # Sun-synchronous: LEO with inclination ~97-99°
        if orbit_class == "LEO" and 95 <= inc <= 100:
            orbit_class = "SSO"

        derived["orbit_class"] = orbit_class

    return derived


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
    discipline: str | None = None,
    ops_status: str | None = None,
    spectral_type: str | None = None,
    limit: int = Query(default=100, ge=1, le=10000),
    offset: int = Query(default=0, ge=0),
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
    if discipline:
        q = q.where(CelestialObject.extra_data["mission_discipline"].astext == discipline)
        count_q = count_q.where(CelestialObject.extra_data["mission_discipline"].astext == discipline)
    if ops_status:
        q = q.where(CelestialObject.extra_data["ops_status"].astext == ops_status)
        count_q = count_q.where(CelestialObject.extra_data["ops_status"].astext == ops_status)
    if spectral_type:
        q = q.where(CelestialObject.extra_data["spectral_type"].astext == spectral_type)
        count_q = count_q.where(CelestialObject.extra_data["spectral_type"].astext == spectral_type)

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


@router.get("/objects/ids")
async def list_object_ids(
    type: str | None = None,
    source: str | None = None,
    search: str | None = None,
    hazardous: bool | None = None,
    owner: str | None = None,
    country: str | None = None,
    discipline: str | None = None,
    ops_status: str | None = None,
    spectral_type: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    """Return just the IDs of matching objects (no limit) for visualization filtering."""
    q = select(CelestialObject.id)

    if type:
        q = q.where(CelestialObject.object_type == type)
    if source:
        q = q.where(CelestialObject.source == source)
    if search:
        safe_search = _escape_like(search)
        pattern = f"%{safe_search}%"
        q = q.where(CelestialObject.name.ilike(pattern))
    if hazardous is not None:
        q = q.where(CelestialObject.is_potentially_hazardous == hazardous)
    if owner:
        safe_owner = _escape_like(owner)
        q = q.where(CelestialObject.extra_data["owner"].astext.ilike(f"%{safe_owner}%"))
    if country:
        q = q.where(CelestialObject.extra_data["state"].astext == country)
    if discipline:
        q = q.where(CelestialObject.extra_data["mission_discipline"].astext == discipline)
    if ops_status:
        q = q.where(CelestialObject.extra_data["ops_status"].astext == ops_status)
    if spectral_type:
        q = q.where(CelestialObject.extra_data["spectral_type"].astext == spectral_type)

    rows = (await db.execute(q)).scalars().all()
    return {"ids": rows, "total": len(rows)}


@router.get("/objects/{object_id}", response_model=ObjectDetail)
@limiter.limit("5/minute")
async def get_object(
    request: Request,
    object_id: int,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    q = select(CelestialObject).where(CelestialObject.id == object_id)
    obj = (await db.execute(q)).scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found")

    # On-demand Wikipedia enrichment: fetch in background if not cached yet
    meta = obj.extra_data or {}
    if not meta.get("wiki_description"):
        background_tasks.add_task(_enrich_wiki_bg, object_id)

    elem_q = (
        select(OrbitalElement)
        .where(OrbitalElement.object_id == object_id, OrbitalElement.is_current == True)
        .limit(1)
    )
    elem = (await db.execute(elem_q)).scalar_one_or_none()

    detail = ObjectDetail.model_validate(obj)
    if elem:
        detail.current_elements = OrbitalElementOut.model_validate(elem)
        derived = _compute_derived_orbital(elem, obj.object_type)
        if derived:
            detail.derived_orbital = derived
    return detail


async def _enrich_wiki_bg(object_id: int):
    """Background task to fetch Wikipedia data for an object.

    Uses its own DB session since the request session is closed by the time this runs.
    """
    from src.database import async_session

    try:
        async with async_session() as db:
            obj = (await db.execute(
                select(CelestialObject).where(CelestialObject.id == object_id)
            )).scalar_one_or_none()
            if obj:
                await fetch_on_demand(db, obj)
    except Exception:
        pass  # best-effort, don't break the API
