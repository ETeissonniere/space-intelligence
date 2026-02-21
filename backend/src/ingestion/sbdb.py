import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject, OrbitalElement

logger = logging.getLogger(__name__)

SBDB_QUERY_URL = "https://ssd-api.jpl.nasa.gov/sbdb_query.api"

FIELDS = "full_name,spkid,epoch,e,a,i,om,w,ma,per,class,diameter,albedo,H,pha,spec_T,spec_B,rot_per,density,GM"


async def fetch_page(client: httpx.AsyncClient, kind: str, limit: int, offset: int) -> dict | None:
    params = {
        "fields": FIELDS,
        "sb-kind": kind,
        "limit": str(limit),
        "limit-from": str(offset),
        "full-prec": "false",
    }
    try:
        resp = await client.get(SBDB_QUERY_URL, params=params, timeout=60)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        logger.warning(f"Failed to fetch SBDB page (kind={kind}, offset={offset}): {e}")
        return None


def parse_field(value: str | None, as_float: bool = True):
    if value is None or value == "":
        return None
    try:
        return float(value) if as_float else value
    except (ValueError, TypeError):
        return None


async def ingest(db: AsyncSession):
    logger.info("Starting JPL SBDB ingestion")
    now = datetime.now(timezone.utc)
    total = 0

    async with httpx.AsyncClient() as client:
        for kind, obj_type in [("a", "asteroid"), ("c", "comet")]:
            offset = 0
            page_size = 5000
            # Limit total objects to keep ingestion manageable
            max_objects = 20000 if kind == "a" else 2000

            while offset < max_objects:
                data = await fetch_page(client, kind, page_size, offset)
                if not data or "data" not in data:
                    break

                rows = data["data"]
                if not rows:
                    break

                fields = data.get("fields", FIELDS.split(","))

                for row in rows:
                    rec = dict(zip(fields, row))

                    full_name = (rec.get("full_name") or "Unknown").strip()
                    spkid = str(rec.get("spkid", "")).strip()
                    is_pha = str(rec.get("pha", "")).upper() == "Y"

                    # Build extra_data with composition/physical fields
                    extra = {}
                    spec_t = rec.get("spec_T")
                    spec_b = rec.get("spec_B")
                    if spec_t:
                        extra["spectral_type"] = spec_t
                    elif spec_b:
                        extra["spectral_type"] = spec_b
                    rot_per = parse_field(rec.get("rot_per"))
                    if rot_per:
                        extra["rotation_period_h"] = rot_per
                    density_val = parse_field(rec.get("density"))
                    if density_val:
                        extra["density"] = density_val
                    gm_val = parse_field(rec.get("GM"))
                    if gm_val:
                        extra["gm"] = gm_val

                    existing = await db.execute(
                        select(CelestialObject).where(
                            CelestialObject.spkid == spkid,
                            CelestialObject.source == "jpl_sbdb",
                        )
                    )
                    obj = existing.scalar_one_or_none()
                    if obj:
                        obj.updated_at = now
                        obj.is_potentially_hazardous = is_pha
                        if extra:
                            merged = dict(obj.extra_data) if obj.extra_data else {}
                            merged.update(extra)
                            obj.extra_data = merged
                    else:
                        obj = CelestialObject(
                            spkid=spkid,
                            name=full_name,
                            object_type=obj_type,
                            source="jpl_sbdb",
                            is_potentially_hazardous=is_pha,
                            orbit_class=rec.get("class"),
                            absolute_magnitude=parse_field(rec.get("H")),
                            albedo=parse_field(rec.get("albedo")),
                            radius_km=parse_field(rec.get("diameter")) / 2 if parse_field(rec.get("diameter")) else None,
                            extra_data=extra if extra else {},
                            updated_at=now,
                        )
                        db.add(obj)
                        await db.flush()

                    # Upsert orbital elements
                    epoch_jd = parse_field(rec.get("epoch"))
                    if epoch_jd:
                        from datetime import timedelta
                        try:
                            epoch_dt = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc) + timedelta(days=epoch_jd - 2451545.0)
                        except (ValueError, OverflowError):
                            epoch_dt = now
                    else:
                        epoch_dt = now

                    await db.execute(
                        update(OrbitalElement)
                        .where(OrbitalElement.object_id == obj.id, OrbitalElement.is_current == True)
                        .values(is_current=False)
                    )

                    elem = OrbitalElement(
                        object_id=obj.id,
                        epoch=epoch_dt,
                        semi_major_axis_au=parse_field(rec.get("a")),
                        eccentricity=parse_field(rec.get("e")),
                        inclination_deg=parse_field(rec.get("i")),
                        longitude_asc_node_deg=parse_field(rec.get("om")),
                        arg_perihelion_deg=parse_field(rec.get("w")),
                        mean_anomaly_deg=parse_field(rec.get("ma")),
                        orbital_period_days=parse_field(rec.get("per")),
                        is_current=True,
                    )
                    db.add(elem)
                    total += 1

                await db.commit()
                logger.info(f"SBDB {kind}: processed offset {offset}, batch {len(rows)}")
                offset += page_size

    logger.info(f"SBDB ingestion complete: {total} objects")
