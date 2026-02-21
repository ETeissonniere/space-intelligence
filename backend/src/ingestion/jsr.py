"""Jonathan's Space Report (GCAT) ingester.

Fetches the comprehensive satellite catalog from planet4589.org.
Phase 1: Creates or updates objects from GCAT data (source="jsr" for new objects).
Phase 2: Enriches existing objects (any source) with GCAT metadata.
"""

import logging
import math
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, update, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject, OrbitalElement

logger = logging.getLogger(__name__)

SATCAT_URL = "https://planet4589.org/space/gcat/tsv/cat/satcat.tsv"
PSATCAT_URL = "https://planet4589.org/space/gcat/tsv/cat/psatcat.tsv"
LV_URL = "https://planet4589.org/space/gcat/tsv/tables/lv.tsv"
LAUNCHLOG_URL = "https://planet4589.org/space/gcat/tsv/derived/launchlog.tsv"

MISSION_CATEGORY_MAP = {
    "C": "Commercial",
    "G": "Government",
    "M": "Military",
    "A": "Amateur",
    "E": "Education",
}

MISSION_DISCIPLINE_MAP = {
    "Com": "Communications",
    "Obs": "Earth Observation",
    "Nav": "Navigation",
    "Sci": "Science",
    "Tech": "Technology",
}

R_EARTH_KM = 6371.0
GM_KM3_S2 = 398600.4418
AU_KM = 149597870.7
BATCH_SIZE = 2000


def parse_float(val: str | None) -> float | None:
    if not val:
        return None
    val = val.strip().rstrip("?")
    try:
        return float(val)
    except (ValueError, TypeError):
        return None


def parse_int(val: str | None) -> int | None:
    if not val:
        return None
    val = val.strip().rstrip("?")
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


def map_object_type(gcat_type: str, name: str = "") -> str:
    t = gcat_type.strip().upper()
    if t in ("D", "DEB", "DEBRIS") or "DEB" in t:
        return "debris"
    if t in ("R", "R/B") or "R/B" in t:
        return "rocket_body"
    if t in ("P", "PAYLOAD") or "PAYLOAD" in t:
        return "satellite"
    # Fallback: infer from name
    nl = name.lower()
    if nl.startswith("deb ") or " deb " in nl or nl.startswith("debris"):
        return "debris"
    if nl.startswith("r/b ") or " r/b " in nl:
        return "rocket_body"
    return "satellite"


def parse_gcat_date(date_str: str) -> datetime | None:
    """Parse GCAT date strings like '1957 Oct  4' or '2023 Jan 15'."""
    if not date_str or not date_str.strip():
        return None
    date_str = date_str.strip()
    # Try multiple formats
    for fmt in ("%Y %b %d", "%Y %b  %d", "%Y-%m-%d"):
        try:
            # Normalize whitespace for the date parsing
            normalized = " ".join(date_str.split())
            dt = datetime.strptime(normalized, fmt)
            return dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    # Fallback: try to extract just year
    try:
        year = int(date_str[:4])
        return datetime(year, 1, 1, tzinfo=timezone.utc)
    except (ValueError, IndexError):
        return None


def compute_orbital_elements(perigee_km: float, apogee_km: float, inc_deg: float | None) -> dict:
    """Derive approximate orbital elements from perigee/apogee altitudes."""
    r_p = R_EARTH_KM + perigee_km
    r_a = R_EARTH_KM + apogee_km
    a = (r_a + r_p) / 2.0
    e = (r_a - r_p) / (r_a + r_p) if (r_a + r_p) > 0 else 0.0

    # mean motion in rev/day
    if a > 0:
        n_rad_s = math.sqrt(GM_KM3_S2 / (a ** 3))
        mean_motion = n_rad_s * 86400.0 / (2.0 * math.pi)
        orbital_period_days = 1.0 / mean_motion if mean_motion > 0 else None
    else:
        mean_motion = None
        orbital_period_days = None

    semi_major_axis_au = a / AU_KM

    result = {
        "semi_major_axis_au": semi_major_axis_au,
        "eccentricity": e,
        "mean_motion": mean_motion,
        "orbital_period_days": orbital_period_days,
    }
    if inc_deg is not None:
        result["inclination_deg"] = inc_deg
    return result


async def fetch_tsv(client: httpx.AsyncClient, url: str) -> list[dict]:
    """Fetch a TSV file and parse it into a list of dicts."""
    try:
        resp = await client.get(url, timeout=120)
        resp.raise_for_status()
        text = resp.text
    except Exception as e:
        logger.warning(f"Failed to fetch {url}: {e}")
        return []

    rows = []
    lines = text.strip().split("\n")
    headers = None
    for line in lines:
        if line.startswith("# "):
            continue
        if line.startswith("#"):
            headers = [h.strip() for h in line.lstrip("#").split("\t")]
            continue
        if headers is None:
            continue
        fields = line.split("\t")
        if len(fields) >= len(headers):
            row = {headers[i]: fields[i].strip() for i in range(len(headers))}
            rows.append(row)
    return rows


def build_enrichment(rec: dict) -> dict:
    """Build enrichment metadata dict from a GCAT record."""
    enrichment = {}
    for key, meta_key in [
        ("Owner", "owner"),
        ("State", "state"),
        ("Manufacturer", "manufacturer"),
        ("Bus", "bus"),
        ("Shape", "shape"),
        ("Type", "jsr_type"),
        ("Name", "jsr_name"),
        ("PLName", "payload_name"),
    ]:
        val = rec.get(key, "").strip()
        if val and val != "-":
            enrichment[meta_key] = val

    for key, meta_key in [
        ("Length", "length_m"),
        ("Diameter", "diameter_m"),
        ("Span", "span_m"),
        ("DryMass", "dry_mass_kg"),
    ]:
        v = parse_float(rec.get(key))
        if v:
            enrichment[meta_key] = v

    alt = rec.get("AltNames", "").strip()
    if alt and alt != "-":
        enrichment["alt_names"] = alt

    ldate = rec.get("LDate", "").strip()
    if ldate:
        try:
            launch_year = int(ldate[:4])
            if 1957 <= launch_year <= 2100:
                enrichment["launch_year"] = str(launch_year)
        except (ValueError, IndexError):
            pass

    return enrichment


async def ingest(db: AsyncSession):
    logger.info("Starting JSR GCAT ingestion")
    now = datetime.now(timezone.utc)
    created = 0
    enriched = 0
    processed = 0

    async with httpx.AsyncClient() as client:
        rows = await fetch_tsv(client, SATCAT_URL)
        logger.info(f"JSR satcat: fetched {len(rows)} records")

        for rec in rows:
            satcat_id = rec.get("Satcat", "").strip()
            norad_id = parse_int(satcat_id) if satcat_id else None

            name = rec.get("Name", "").strip()
            if not name or name == "-":
                name = rec.get("PLName", "").strip()
            if not name or name == "-":
                name = f"GCAT-{satcat_id}" if satcat_id else None
            if not name:
                continue

            piece = rec.get("Piece", "").strip()
            intl_des = piece if piece and piece != "-" else None

            gcat_type = rec.get("Type", "").strip()
            obj_type = map_object_type(gcat_type, name)
            mass = parse_float(rec.get("Mass"))
            enrichment = build_enrichment(rec)

            if norad_id is not None:
                # Try upsert by NORAD ID
                existing_q = select(CelestialObject).where(CelestialObject.norad_id == norad_id)
                existing = (await db.execute(existing_q)).scalar_one_or_none()

                if existing:
                    # Enrich existing object
                    if mass and not existing.mass_kg:
                        existing.mass_kg = mass
                    if enrichment:
                        existing_meta = dict(existing.extra_data) if existing.extra_data else {}
                        existing_meta.update(enrichment)
                        existing.extra_data = existing_meta
                        existing.updated_at = now
                    enriched += 1
                else:
                    # Create new object with NORAD ID via upsert
                    tbl = CelestialObject.__table__
                    meta_dict = enrichment
                    stmt = insert(tbl).values(
                        norad_id=norad_id,
                        name=name,
                        object_type=obj_type,
                        source="jsr",
                        international_designator=intl_des,
                        mass_kg=mass,
                        metadata=meta_dict,
                        updated_at=now,
                    ).on_conflict_do_update(
                        index_elements=["norad_id"],
                        set_={
                            "metadata": text(
                                "COALESCE(celestial_objects.metadata, '{}'::jsonb) || EXCLUDED.metadata::jsonb"
                            ),
                            "updated_at": now,
                        },
                    )
                    await db.execute(stmt)

                    # Create orbital elements if we have orbital data
                    await _create_orbital_elements(db, norad_id, rec, now, by_norad=True)
                    created += 1
            else:
                # No NORAD ID - lookup by international designator
                if intl_des:
                    existing_q = select(CelestialObject).where(
                        CelestialObject.international_designator == intl_des
                    )
                    existing = (await db.execute(existing_q)).scalar_one_or_none()

                    if existing:
                        if mass and not existing.mass_kg:
                            existing.mass_kg = mass
                        if enrichment:
                            existing_meta = dict(existing.extra_data) if existing.extra_data else {}
                            existing_meta.update(enrichment)
                            existing.extra_data = existing_meta
                            existing.updated_at = now
                        enriched += 1
                    else:
                        # Insert new object without NORAD ID
                        tbl = CelestialObject.__table__
                        stmt = insert(tbl).values(
                            norad_id=None,
                            name=name,
                            object_type=obj_type,
                            source="jsr",
                            international_designator=intl_des,
                            mass_kg=mass,
                            metadata=enrichment,
                            updated_at=now,
                        ).returning(tbl.c.id)
                        result = await db.execute(stmt)
                        new_id = result.scalar_one()

                        await _create_orbital_elements_by_id(db, new_id, rec, now)
                        created += 1
                else:
                    # No NORAD ID and no international designator - insert by name
                    tbl = CelestialObject.__table__
                    stmt = insert(tbl).values(
                        norad_id=None,
                        name=name,
                        object_type=obj_type,
                        source="jsr",
                        international_designator=None,
                        mass_kg=mass,
                        metadata=enrichment,
                        updated_at=now,
                    ).returning(tbl.c.id)
                    result = await db.execute(stmt)
                    new_id = result.scalar_one()

                    await _create_orbital_elements_by_id(db, new_id, rec, now)
                    created += 1

            processed += 1
            if processed % BATCH_SIZE == 0:
                await db.commit()
                logger.info(f"JSR GCAT progress: {processed}/{len(rows)} processed, {created} created, {enriched} enriched")

        await db.commit()

        # Phase 2: Enrich with psatcat.tsv (mission purpose & category)
        await _ingest_psatcat(db, client)

        # Phase 3: Enrich with launch vehicle names from lv.tsv + launchlog.tsv
        await _ingest_launch_vehicles(db, client)

    logger.info(
        f"JSR GCAT ingestion complete: {processed} processed, {created} created, {enriched} enriched"
    )


async def _ingest_psatcat(db: AsyncSession, client: httpx.AsyncClient):
    """Phase 2: Enrich existing objects with mission purpose & category from psatcat.tsv."""
    logger.info("JSR GCAT Phase 2: fetching psatcat.tsv for mission enrichment")
    rows = await fetch_tsv(client, PSATCAT_URL)
    logger.info(f"JSR psatcat: fetched {len(rows)} records")

    if not rows:
        return

    # Detect available columns from first row
    # psatcat.tsv uses JCAT/Piece (intl designator), NOT Satcat (NORAD ID)
    sample = rows[0] if rows else {}
    cat_col = next((c for c in ["Category", "Cat", "MissionCategory"] if c in sample), None)
    disc_col = next((c for c in ["Discipline", "Disc", "Purpose", "Mission"] if c in sample), None)
    eol_col = next((c for c in ["EndOfLife", "EOL", "EDate", "TDate", "DecommDate"] if c in sample), None)
    un_col = next((c for c in ["UNReg", "UN", "UNRegistration"] if c in sample), None)
    piece_col = next((c for c in ["Piece", "IntlDes", "INTLDES"] if c in sample), "Piece")

    logger.info(
        f"psatcat columns detected: piece={piece_col}, category={cat_col}, "
        f"discipline={disc_col}, eol={eol_col}, un={un_col}"
    )

    now = datetime.now(timezone.utc)
    enriched = 0
    processed = 0

    for rec in rows:
        piece = rec.get(piece_col, "").strip()
        if not piece or piece == "-":
            processed += 1
            continue

        enrichment = {}

        if cat_col:
            raw_cat = rec.get(cat_col, "").strip()
            if raw_cat and raw_cat != "-":
                enrichment["mission_category"] = MISSION_CATEGORY_MAP.get(raw_cat, raw_cat)

        if disc_col:
            raw_disc = rec.get(disc_col, "").strip()
            if raw_disc and raw_disc != "-":
                enrichment["mission_discipline"] = MISSION_DISCIPLINE_MAP.get(raw_disc, raw_disc)

        if eol_col:
            raw_eol = rec.get(eol_col, "").strip()
            if raw_eol and raw_eol != "-":
                enrichment["end_of_life"] = raw_eol

        if un_col:
            raw_un = rec.get(un_col, "").strip()
            if raw_un and raw_un != "-":
                enrichment["un_registration"] = raw_un

        if not enrichment:
            processed += 1
            continue

        try:
            existing_q = select(CelestialObject).where(
                CelestialObject.international_designator == piece
            )
            matches = (await db.execute(existing_q)).scalars().all()
            for existing in matches:
                existing_meta = dict(existing.extra_data) if existing.extra_data else {}
                existing_meta.update(enrichment)
                existing.extra_data = existing_meta
                existing.updated_at = now
                enriched += 1
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.warning(f"Error enriching piece {piece}: {e}")

        processed += 1
        if processed % BATCH_SIZE == 0:
            logger.info(f"JSR psatcat progress: {processed}/{len(rows)} processed, {enriched} enriched")
    logger.info(f"JSR psatcat enrichment complete: {processed} processed, {enriched} enriched")


async def _ingest_launch_vehicles(db: AsyncSession, client: httpx.AsyncClient):
    """Phase 3: Enrich existing objects with launch vehicle names from lv.tsv + launchlog.tsv."""
    logger.info("JSR GCAT Phase 3: fetching launch vehicle data")

    lv_rows = await fetch_tsv(client, LV_URL)
    logger.info(f"JSR lv.tsv: fetched {len(lv_rows)} records")

    if not lv_rows:
        return

    # Build lv_code -> lv_name lookup. The first column is #LV_Name (the code/name used
    # in launchlog's LV_Type field). lv.tsv uses LV_Name as both code and display name.
    sample = lv_rows[0] if lv_rows else {}
    lv_name_col = next((c for c in ["LV_Name", "#LV_Name", "LV"] if c in sample), None)

    lv_name_map = {}
    if lv_name_col:
        for row in lv_rows:
            lv_code = row.get(lv_name_col, "").strip()
            if lv_code and lv_code not in ("-", "?"):
                lv_name_map[lv_code] = lv_code

    logger.info(f"JSR lv.tsv: built lookup with {len(lv_name_map)} launch vehicles")

    launchlog_rows = await fetch_tsv(client, LAUNCHLOG_URL)
    logger.info(f"JSR launchlog.tsv: fetched {len(launchlog_rows)} records")

    if not launchlog_rows:
        return

    # Detect columns in launchlog
    ll_sample = launchlog_rows[0] if launchlog_rows else {}
    piece_col = next((c for c in ["Piece", "INTLDES", "IntlDes"] if c in ll_sample), "Piece")
    lv_col = next((c for c in ["LV_Type", "LV", "LaunchVehicle"] if c in ll_sample), "LV_Type")

    logger.info(f"launchlog columns detected: piece={piece_col}, lv={lv_col}")

    now = datetime.now(timezone.utc)
    enriched = 0
    processed = 0

    for rec in launchlog_rows:
        intl_des = rec.get(piece_col, "").strip()
        lv_code = rec.get(lv_col, "").strip()

        if not intl_des or intl_des == "-":
            processed += 1
            continue

        if not lv_code or lv_code in ("-", "?"):
            processed += 1
            continue

        # Look up human-readable name (in lv.tsv the name IS the code)
        lv_name = lv_name_map.get(lv_code, lv_code)

        try:
            existing_q = select(CelestialObject).where(
                CelestialObject.international_designator == intl_des
            )
            matches = (await db.execute(existing_q)).scalars().all()
            for existing in matches:
                existing_meta = dict(existing.extra_data) if existing.extra_data else {}
                existing_meta["launch_vehicle"] = lv_name
                existing.extra_data = existing_meta
                existing.updated_at = now
                enriched += 1
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.warning(f"Error enriching launch vehicle for {intl_des}: {e}")

        processed += 1
        if processed % BATCH_SIZE == 0:
            logger.info(f"JSR launchlog progress: {processed}/{len(launchlog_rows)} processed, {enriched} enriched")
    logger.info(f"JSR launchlog enrichment complete: {processed} processed, {enriched} enriched")


async def _create_orbital_elements(
    db: AsyncSession, norad_id: int, rec: dict, now: datetime, *, by_norad: bool = True
):
    """Create orbital elements for an object identified by NORAD ID."""
    perigee = parse_float(rec.get("Perigee"))
    apogee = parse_float(rec.get("Apogee"))
    inc = parse_float(rec.get("Inc"))
    if perigee is None or apogee is None:
        return

    obj_q = select(CelestialObject.id).where(CelestialObject.norad_id == norad_id)
    obj_id = (await db.execute(obj_q)).scalar_one_or_none()
    if not obj_id:
        return

    await _create_orbital_elements_by_id(db, obj_id, rec, now)


async def _create_orbital_elements_by_id(
    db: AsyncSession, obj_id: int, rec: dict, now: datetime
):
    """Create orbital elements for an object identified by DB id."""
    perigee = parse_float(rec.get("Perigee"))
    apogee = parse_float(rec.get("Apogee"))
    inc = parse_float(rec.get("Inc"))
    if perigee is None or apogee is None:
        return

    orbital = compute_orbital_elements(perigee, apogee, inc)

    epoch = parse_gcat_date(rec.get("ODate", "")) or now

    # Mark any existing current elements as not current
    await db.execute(
        update(OrbitalElement)
        .where(OrbitalElement.object_id == obj_id, OrbitalElement.is_current == True)
        .values(is_current=False)
    )

    elem_stmt = insert(OrbitalElement).values(
        object_id=obj_id,
        epoch=epoch,
        semi_major_axis_au=orbital.get("semi_major_axis_au"),
        eccentricity=orbital.get("eccentricity"),
        inclination_deg=orbital.get("inclination_deg"),
        mean_motion=orbital.get("mean_motion"),
        orbital_period_days=orbital.get("orbital_period_days"),
        is_current=True,
    ).on_conflict_do_nothing()
    await db.execute(elem_stmt)
