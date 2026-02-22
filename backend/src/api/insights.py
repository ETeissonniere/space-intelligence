from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import cast, func, select, text, Date
from sqlalchemy.ext.asyncio import AsyncSession

from src.cache import get_cached, set_cached
from src.database import get_db
from src.ingestion.status import get_all_status
from src.models import CelestialObject

router = APIRouter(prefix="/insights")

INSIGHTS_TTL = 300  # 5 minutes


@router.get("/activity")
async def insights_activity(
    limit: int = Query(default=20, le=100),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"satdb:cache:insights:activity:{limit}"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    # Newest objects
    newest_q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.orbit_class,
            CelestialObject.extra_data["owner"].astext.label("owner"),
            CelestialObject.created_at,
        )
        .order_by(CelestialObject.created_at.desc())
        .limit(limit)
    )
    newest_rows = (await db.execute(newest_q)).all()
    newest = [
        {
            "id": r.id,
            "name": r.name,
            "object_type": r.object_type,
            "orbit_class": r.orbit_class,
            "owner": r.owner if r.owner else None,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in newest_rows
    ]

    # Recently decayed
    decayed_q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.updated_at,
        )
        .where(
            CelestialObject.extra_data["ops_status"].astext.in_(["Decayed", "D"])
        )
        .order_by(CelestialObject.updated_at.desc())
        .limit(limit)
    )
    decayed_rows = (await db.execute(decayed_q)).all()
    decayed = [
        {
            "id": r.id,
            "name": r.name,
            "object_type": r.object_type,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in decayed_rows
    ]

    # Upcoming close approaches
    ca_q = select(
        CelestialObject.id,
        CelestialObject.name,
        CelestialObject.extra_data["close_approaches"].label("close_approaches"),
    ).where(CelestialObject.extra_data["close_approaches"].isnot(None))
    ca_rows = (await db.execute(ca_q)).all()

    now = datetime.now(timezone.utc)
    upcoming = []
    for r in ca_rows:
        approaches = r.close_approaches
        if not isinstance(approaches, list):
            continue
        for ca in approaches:
            date_str = ca.get("date") or ca.get("close_approach_date")
            if not date_str:
                continue
            try:
                ca_date = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            except (ValueError, AttributeError):
                continue
            if ca_date > now:
                upcoming.append({
                    "id": r.id,
                    "name": r.name,
                    "date": ca_date.isoformat(),
                    "miss_distance_km": ca.get("miss_distance_km") or ca.get("dist_min_au"),
                    "relative_velocity_kms": ca.get("relative_velocity_kms") or ca.get("v_rel"),
                })

    upcoming.sort(key=lambda x: x["date"])
    upcoming = upcoming[:limit]

    result = {"newest": newest, "decayed": decayed, "upcoming_approaches": upcoming}
    await set_cached(cache_key, result, INSIGHTS_TTL)
    return result


@router.get("/fleet")
async def insights_fleet(db: AsyncSession = Depends(get_db)):
    cache_key = "satdb:cache:insights:fleet"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    # By ops_status (normalize case: both 'P' and 'p' mean Partially Operational)
    ops_expr = func.upper(CelestialObject.extra_data["ops_status"].astext)
    ops_q = (
        select(
            ops_expr.label("ops_status"),
            func.count(),
        )
        .where(
            CelestialObject.extra_data["ops_status"].astext.isnot(None),
            CelestialObject.extra_data["ops_status"].astext != "",
        )
        .group_by(ops_expr)
        .order_by(func.count().desc())
    )
    ops_rows = (await db.execute(ops_q)).all()

    # By orbit_class
    orbit_q = (
        select(CelestialObject.orbit_class, func.count())
        .where(CelestialObject.orbit_class.isnot(None))
        .group_by(CelestialObject.orbit_class)
        .order_by(func.count().desc())
    )
    orbit_rows = (await db.execute(orbit_q)).all()

    # Top 15 owners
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
        .limit(15)
    )
    owner_rows = (await db.execute(owner_q)).all()

    # Top 15 countries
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
        .limit(15)
    )
    country_rows = (await db.execute(country_q)).all()

    # Top 15 disciplines
    disc_q = (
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
        .limit(15)
    )
    disc_rows = (await db.execute(disc_q)).all()

    result = {
        "by_ops_status": [{"value": r[0], "count": r[1]} for r in ops_rows],
        "by_orbit_class": [{"value": r[0], "count": r[1]} for r in orbit_rows],
        "top_owners": [{"value": r[0], "count": r[1]} for r in owner_rows],
        "top_countries": [{"value": r[0], "count": r[1]} for r in country_rows],
        "by_discipline": [{"value": r[0], "count": r[1]} for r in disc_rows],
    }
    await set_cached(cache_key, result, INSIGHTS_TTL)
    return result


@router.get("/risks")
async def insights_risks(
    limit: int = Query(default=20, le=100),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"satdb:cache:insights:risks:{limit}"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    # PHA count
    pha_q = select(func.count()).select_from(CelestialObject).where(
        CelestialObject.is_potentially_hazardous.is_(True)
    )
    pha_count = (await db.execute(pha_q)).scalar() or 0

    # Top PHAs sorted by absolute magnitude (brightest = largest first)
    pha_list_q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.orbit_class,
            CelestialObject.absolute_magnitude,
            CelestialObject.radius_km,
        )
        .where(CelestialObject.is_potentially_hazardous.is_(True))
        .order_by(CelestialObject.absolute_magnitude.asc())
        .limit(limit)
    )
    pha_rows = (await db.execute(pha_list_q)).all()
    pha_objects = [
        {
            "id": r.id,
            "name": r.name,
            "orbit_class": r.orbit_class,
            "absolute_magnitude": r.absolute_magnitude,
            "radius_km": r.radius_km,
        }
        for r in pha_rows
    ]

    # Impact risk objects (Torino scale) — may be empty if no sentry data
    torino_q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.extra_data["torino_scale"].label("torino_scale"),
            CelestialObject.extra_data["palermo_scale"].label("palermo_scale"),
        )
        .where(CelestialObject.extra_data["torino_scale"].isnot(None))
        .order_by(CelestialObject.extra_data["torino_scale"].desc())
        .limit(limit)
    )
    torino_rows = (await db.execute(torino_q)).all()
    impact_risk = [
        {
            "id": r.id,
            "name": r.name,
            "torino_scale": r.torino_scale,
            "palermo_scale": r.palermo_scale,
        }
        for r in torino_rows
    ]

    # Closest approaches
    ca_q = select(
        CelestialObject.id,
        CelestialObject.name,
        CelestialObject.extra_data["close_approaches"].label("close_approaches"),
    ).where(CelestialObject.extra_data["close_approaches"].isnot(None))
    ca_rows = (await db.execute(ca_q)).all()

    approaches = []
    for r in ca_rows:
        cas = r.close_approaches
        if not isinstance(cas, list):
            continue
        for ca in cas:
            dist = ca.get("miss_distance_km") or ca.get("dist_min_au")
            if dist is None:
                continue
            try:
                dist_val = float(dist)
            except (ValueError, TypeError):
                continue
            approaches.append({
                "id": r.id,
                "name": r.name,
                "date": ca.get("date") or ca.get("close_approach_date"),
                "miss_distance_km": dist_val,
                "relative_velocity_kms": ca.get("relative_velocity_kms") or ca.get("v_rel"),
            })

    approaches.sort(key=lambda x: x["miss_distance_km"])
    closest = approaches[:limit]

    result = {
        "pha_count": pha_count,
        "pha_objects": pha_objects,
        "impact_risk": impact_risk,
        "closest_approaches": closest,
    }
    await set_cached(cache_key, result, INSIGHTS_TTL)
    return result


@router.get("/health")
async def insights_health(db: AsyncSession = Depends(get_db)):
    cache_key = "satdb:cache:insights:health"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    # Total objects
    total_q = select(func.count()).select_from(CelestialObject)
    total = (await db.execute(total_q)).scalar() or 0

    # By type
    by_type_q = select(CelestialObject.object_type, func.count()).group_by(
        CelestialObject.object_type
    )
    type_rows = (await db.execute(by_type_q)).all()
    by_type = {r[0]: r[1] for r in type_rows}

    # Last update per source
    last_update_q = select(
        CelestialObject.source, func.max(CelestialObject.updated_at)
    ).group_by(CelestialObject.source)
    update_rows = (await db.execute(last_update_q)).all()
    last_update = {
        r[0]: r[1].isoformat() if r[1] else None for r in update_rows
    }

    # Worker status
    worker_status = await get_all_status()

    result = {
        "total_objects": total,
        "by_type": by_type,
        "last_update": last_update,
        "worker_status": worker_status,
    }
    await set_cached(cache_key, result, INSIGHTS_TTL)
    return result


@router.get("/trends")
async def insights_trends(
    weeks: int = Query(default=12, le=52),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"satdb:cache:insights:trends:{weeks}"
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached

    now = datetime.now(timezone.utc)
    start = now - timedelta(weeks=weeks)

    # Objects added per week, grouped by type
    week_expr = func.date_trunc("week", CelestialObject.created_at)
    q = (
        select(
            week_expr.label("week"),
            CelestialObject.object_type,
            func.count(),
        )
        .where(CelestialObject.created_at >= start)
        .group_by("week", CelestialObject.object_type)
        .order_by(text("week"))
    )
    rows = (await db.execute(q)).all()

    # Build per-week totals and by-type breakdown
    weekly = {}
    for week_dt, obj_type, count in rows:
        key = week_dt.strftime("%Y-%m-%d")
        if key not in weekly:
            weekly[key] = {"week": key, "total": 0, "by_type": {}}
        weekly[key]["total"] += count
        weekly[key]["by_type"][obj_type] = count

    # Growth stats
    total_q = select(func.count()).select_from(CelestialObject)
    total = (await db.execute(total_q)).scalar() or 0

    added_in_period = sum(w["total"] for w in weekly.values())

    result = {
        "weeks": list(weekly.values()),
        "total_objects": total,
        "added_in_period": added_in_period,
        "period_weeks": weeks,
    }
    await set_cached(cache_key, result, INSIGHTS_TTL)
    return result
