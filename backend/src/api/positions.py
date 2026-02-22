import asyncio
import math
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.cache import get_cached, set_cached
from src.database import get_db
from src.limiter import limiter
from src.models import CelestialObject, EphemerisCache, OrbitalElement
from src.services.propagator import propagate_omm_batch, propagate_omm_trajectory

router = APIRouter()

PLANETS_CACHE_KEY = "satdb:cache:positions:planets"
PROBES_CACHE_KEY = "satdb:cache:positions:probes"
POSITIONS_TTL = 600  # 10 minutes


@router.get("/positions/planets")
@limiter.limit("10/minute")
async def get_planet_positions(
    request: Request,
    time: datetime | None = None,
    db: AsyncSession = Depends(get_db),
):
    use_cache = time is None
    if use_cache:
        cached = await get_cached(PLANETS_CACHE_KEY)
        if cached is not None:
            return cached

    if time is None:
        time = datetime.now(timezone.utc)

    planet_types = ("star", "planet", "dwarf_planet", "moon")

    # Single query with DISTINCT ON to get latest ephemeris per object (fixes N+1)
    latest_eph = (
        select(EphemerisCache)
        .distinct(EphemerisCache.object_id)
        .order_by(EphemerisCache.object_id, EphemerisCache.timestamp.desc())
        .subquery()
    )
    q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.radius_km,
            latest_eph.c.x,
            latest_eph.c.y,
            latest_eph.c.z,
        )
        .join(latest_eph, latest_eph.c.object_id == CelestialObject.id)
        .where(CelestialObject.object_type.in_(planet_types))
    )
    rows = (await db.execute(q)).all()

    bodies = [
        {
            "id": row.id,
            "name": row.name,
            "type": row.object_type,
            "x": row.x,
            "y": row.y,
            "z": row.z,
            "radius_km": row.radius_km or 0,
        }
        for row in rows
    ]

    result = {
        "time": time.isoformat(),
        "coordinate_frame": "heliocentric_ecliptic_j2000",
        "unit": "km",
        "bodies": bodies,
    }
    if use_cache:
        await set_cached(PLANETS_CACHE_KEY, result, POSITIONS_TTL)
    return result


@router.get("/positions/probes")
@limiter.limit("10/minute")
async def get_probe_positions(
    request: Request,
    time: datetime | None = None,
    db: AsyncSession = Depends(get_db),
):
    use_cache = time is None
    if use_cache:
        cached = await get_cached(PROBES_CACHE_KEY)
        if cached is not None:
            return cached

    if time is None:
        time = datetime.now(timezone.utc)

    # Single query with DISTINCT ON to get latest ephemeris per probe (fixes N+1)
    latest_eph = (
        select(EphemerisCache)
        .distinct(EphemerisCache.object_id)
        .order_by(EphemerisCache.object_id, EphemerisCache.timestamp.desc())
        .subquery()
    )
    q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.jpl_id,
            CelestialObject.extra_data,
            latest_eph.c.x,
            latest_eph.c.y,
            latest_eph.c.z,
            latest_eph.c.vx,
            latest_eph.c.vy,
            latest_eph.c.vz,
        )
        .join(latest_eph, latest_eph.c.object_id == CelestialObject.id)
        .where(CelestialObject.object_type == "probe")
    )
    rows = (await db.execute(q)).all()

    probes = [
        {
            "id": row.id,
            "name": row.name,
            "type": row.object_type,
            "jpl_id": row.jpl_id,
            "x": row.x,
            "y": row.y,
            "z": row.z,
            "vx": row.vx,
            "vy": row.vy,
            "vz": row.vz,
            "extra_data": row.extra_data or {},
        }
        for row in rows
    ]

    result = {
        "time": time.isoformat(),
        "coordinate_frame": "heliocentric_ecliptic_j2000",
        "unit": "km",
        "probes": probes,
    }
    if use_cache:
        await set_cached(PROBES_CACHE_KEY, result, POSITIONS_TTL)
    return result


@router.get("/positions/satellites")
@limiter.limit("10/minute")
async def get_satellite_positions(
    request: Request,
    time: datetime | None = None,
    offset: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1),
    db: AsyncSession = Depends(get_db),
):
    if time is None:
        time = datetime.now(timezone.utc)

    sat_types = ("satellite", "rocket_body", "debris")
    q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.norad_id,
            CelestialObject.extra_data["state"].astext.label("country"),
            CelestialObject.extra_data["launch_year"].astext.label("launch_year"),
            OrbitalElement.epoch,
            OrbitalElement.bstar,
            OrbitalElement.mean_motion,
            OrbitalElement.mean_motion_dot,
            OrbitalElement.eccentricity,
            OrbitalElement.inclination_deg,
            OrbitalElement.longitude_asc_node_deg,
            OrbitalElement.arg_perihelion_deg,
            OrbitalElement.mean_anomaly_deg,
        )
        .join(OrbitalElement, OrbitalElement.object_id == CelestialObject.id)
        .where(
            CelestialObject.object_type.in_(sat_types),
            OrbitalElement.is_current == True,
            OrbitalElement.mean_motion.isnot(None),
        )
        .order_by(CelestialObject.id)
        .offset(offset)
    )
    if limit is not None:
        q = q.limit(limit)
    rows = (await db.execute(q)).all()

    if not rows:
        return {
            "time": time.isoformat(),
            "coordinate_frame": "eci_teme",
            "unit": "km",
            "count": 0,
            "ids": [], "names": [], "types": [], "x": [], "y": [], "z": [],
            "countries": [], "launch_years": [],
        }

    ids = []
    names = []
    types = []
    countries = []
    launch_years = []
    elements = []
    for row in rows:
        ids.append(row.id)
        names.append(row.name)
        types.append(row.object_type)
        countries.append(row.country or "")
        try:
            launch_years.append(int(row.launch_year) if row.launch_year else 0)
        except (ValueError, TypeError):
            launch_years.append(0)
        elements.append({
            "norad_id": row.norad_id,
            "epoch": row.epoch,
            "bstar": row.bstar,
            "mean_motion": row.mean_motion,
            "mean_motion_dot": row.mean_motion_dot,
            "eccentricity": row.eccentricity,
            "inclination_deg": row.inclination_deg,
            "longitude_asc_node_deg": row.longitude_asc_node_deg,
            "arg_perihelion_deg": row.arg_perihelion_deg,
            "mean_anomaly_deg": row.mean_anomaly_deg,
        })

    rows_fetched = len(ids)
    positions = await asyncio.to_thread(propagate_omm_batch, elements, time)

    valid_ids = []
    valid_names = []
    valid_types = []
    valid_countries = []
    valid_launch_years = []
    valid_mean_motions = []
    valid_inclinations = []
    valid_x = []
    valid_y = []
    valid_z = []
    for i, (x, y, z) in enumerate(positions):
        if x is not None and not (math.isnan(x) or math.isnan(y) or math.isnan(z)):
            valid_ids.append(ids[i])
            valid_names.append(names[i])
            valid_types.append(types[i])
            valid_countries.append(countries[i])
            valid_launch_years.append(launch_years[i])
            mm = elements[i].get("mean_motion") or 0
            valid_mean_motions.append(round(mm, 8))
            inc = elements[i].get("inclination_deg") or 0
            valid_inclinations.append(round(inc, 4))
            valid_x.append(round(x, 3))
            valid_y.append(round(y, 3))
            valid_z.append(round(z, 3))

    return {
        "time": time.isoformat(),
        "coordinate_frame": "eci_teme",
        "unit": "km",
        "count": len(valid_ids),
        "rows_fetched": rows_fetched,
        "ids": valid_ids,
        "names": valid_names,
        "types": valid_types,
        "countries": valid_countries,
        "launch_years": valid_launch_years,
        "mean_motions": valid_mean_motions,
        "inclinations": valid_inclinations,
        "x": valid_x,
        "y": valid_y,
        "z": valid_z,
    }


@router.get("/positions/asteroids")
@limiter.limit("10/minute")
async def get_asteroid_positions(
    request: Request,
    offset: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1),
    db: AsyncSession = Depends(get_db),
):
    q = (
        select(
            CelestialObject.id,
            CelestialObject.name,
            CelestialObject.object_type,
            CelestialObject.is_potentially_hazardous,
            CelestialObject.extra_data["spectral_type"].astext.label("spectral_type"),
            OrbitalElement.semi_major_axis_au,
            OrbitalElement.eccentricity,
            OrbitalElement.inclination_deg,
            OrbitalElement.arg_perihelion_deg,
            OrbitalElement.longitude_asc_node_deg,
            OrbitalElement.mean_anomaly_deg,
            OrbitalElement.epoch,
        )
        .join(OrbitalElement, OrbitalElement.object_id == CelestialObject.id)
        .where(
            CelestialObject.object_type.in_(("asteroid", "comet")),
            OrbitalElement.is_current == True,
            OrbitalElement.semi_major_axis_au.isnot(None),
            OrbitalElement.eccentricity.isnot(None),
        )
        .order_by(CelestialObject.id)
        .offset(offset)
    )
    if limit is not None:
        q = q.limit(limit)
    rows = (await db.execute(q)).all()

    ids = []
    names_list = []
    types_list = []
    hazardous_list = []
    spectral_list = []
    a_list = []
    e_list = []
    i_list = []
    omega_list = []
    Omega_list = []
    M0_list = []
    epoch_list = []

    for row in rows:
        obj_id, name, obj_type, is_hazardous, spectral, a, e, inc, omega, big_omega, m0, epoch = row
        ids.append(obj_id)
        names_list.append(name)
        types_list.append(obj_type)
        hazardous_list.append(bool(is_hazardous))
        spectral_list.append(spectral or "")
        a_list.append(a)
        e_list.append(e)
        i_list.append(inc or 0)
        omega_list.append(omega or 0)
        Omega_list.append(big_omega or 0)
        M0_list.append(m0 or 0)
        epoch_list.append(epoch.timestamp() / 86400 + 2440587.5 if epoch else 2451545.0)

    return {
        "count": len(ids),
        "rows_fetched": len(ids),
        "ids": ids,
        "names": names_list,
        "types": types_list,
        "hazardous": hazardous_list,
        "spectral_types": spectral_list,
        "a": a_list,
        "e": e_list,
        "i": i_list,
        "omega": omega_list,
        "Omega": Omega_list,
        "M0": M0_list,
        "epoch": epoch_list,
    }


_PLANET_KEPLERIAN = {
    "Mercury": {"a": 0.387, "e": 0.2056, "i": 7.0, "omega": 29.1, "Omega": 48.3},
    "Venus": {"a": 0.723, "e": 0.0068, "i": 3.39, "omega": 55.2, "Omega": 76.7},
    "Earth": {"a": 1.000, "e": 0.0167, "i": 0.0, "omega": 114.2, "Omega": -11.3},
    "Mars": {"a": 1.524, "e": 0.0934, "i": 1.85, "omega": 286.5, "Omega": 49.6},
    "Jupiter": {"a": 5.203, "e": 0.0489, "i": 1.30, "omega": 275.1, "Omega": 100.5},
    "Saturn": {"a": 9.537, "e": 0.0565, "i": 2.49, "omega": 336.0, "Omega": 113.7},
    "Uranus": {"a": 19.19, "e": 0.0463, "i": 0.77, "omega": 96.5, "Omega": 74.0},
    "Neptune": {"a": 30.07, "e": 0.0095, "i": 1.77, "omega": 265.6, "Omega": 131.8},
    "Pluto": {"a": 39.48, "e": 0.2488, "i": 17.16, "omega": 113.8, "Omega": 110.3},
}


@router.get("/positions/trajectory/{object_id}")
@limiter.limit("10/minute")
async def get_object_trajectory(
    request: Request,
    object_id: int,
    steps: int = Query(default=120, le=360),
    db: AsyncSession = Depends(get_db),
):
    """Get trajectory points for a single object (one full orbit)."""
    obj_q = select(CelestialObject).where(CelestialObject.id == object_id)
    obj = (await db.execute(obj_q)).scalar_one_or_none()
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found")

    # Planets/dwarf planets: return known Keplerian elements
    if obj.object_type in ("planet", "dwarf_planet", "star") and obj.name in _PLANET_KEPLERIAN:
        k = _PLANET_KEPLERIAN[obj.name]
        return {
            "object_id": object_id,
            "type": "keplerian",
            **k,
        }

    # Probes: return ephemeris path (not Keplerian - escape trajectories)
    if obj.object_type == "probe":
        eph_q = (
            select(EphemerisCache)
            .where(EphemerisCache.object_id == object_id)
            .order_by(EphemerisCache.timestamp.asc())
        )
        ephs = (await db.execute(eph_q)).scalars().all()
        if ephs:
            return {
                "object_id": object_id,
                "type": "ephemeris_path",
                "coordinate_frame": "heliocentric_ecliptic_j2000",
                "unit": "km",
                "count": len(ephs),
                "x": [e.x for e in ephs],
                "y": [e.y for e in ephs],
                "z": [e.z for e in ephs],
                "timestamps": [e.timestamp.isoformat() for e in ephs],
            }
        raise HTTPException(status_code=404, detail="No ephemeris data for probe")

    elem_q = (
        select(OrbitalElement)
        .where(OrbitalElement.object_id == object_id, OrbitalElement.is_current == True)
        .limit(1)
    )
    elem = (await db.execute(elem_q)).scalar_one_or_none()
    if not elem:
        raise HTTPException(status_code=404, detail="No orbital elements")

    # Satellite with mean_motion (TLE-based) -> SGP4 trajectory
    if elem.mean_motion and elem.mean_motion > 0:
        period_minutes = 1440.0 / elem.mean_motion
        step_minutes = period_minutes / steps
        now = datetime.now(timezone.utc)

        elem_dict = {
            "norad_id": obj.norad_id,
            "epoch": elem.epoch,
            "bstar": elem.bstar,
            "mean_motion": elem.mean_motion,
            "mean_motion_dot": elem.mean_motion_dot,
            "eccentricity": elem.eccentricity,
            "inclination_deg": elem.inclination_deg,
            "longitude_asc_node_deg": elem.longitude_asc_node_deg,
            "arg_perihelion_deg": elem.arg_perihelion_deg,
            "mean_anomaly_deg": elem.mean_anomaly_deg,
        }

        positions = await asyncio.to_thread(propagate_omm_trajectory, elem_dict, now, steps, step_minutes)
        x_list = []
        y_list = []
        z_list = []
        for px, py, pz in positions:
            if px is not None:
                x_list.append(round(px, 3))
                y_list.append(round(py, 3))
                z_list.append(round(pz, 3))

        return {
            "object_id": object_id,
            "coordinate_frame": "eci_teme",
            "unit": "km",
            "count": len(x_list),
            "x": x_list,
            "y": y_list,
            "z": z_list,
        }

    # Keplerian object (asteroid/comet) -> return elements for client-side rendering
    if elem.semi_major_axis_au and elem.eccentricity is not None:
        return {
            "object_id": object_id,
            "type": "keplerian",
            "a": elem.semi_major_axis_au,
            "e": elem.eccentricity,
            "i": elem.inclination_deg or 0,
            "omega": elem.arg_perihelion_deg or 0,
            "Omega": elem.longitude_asc_node_deg or 0,
        }

    raise HTTPException(status_code=404, detail="Cannot compute trajectory")
