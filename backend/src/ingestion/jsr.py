"""Jonathan's Space Report (GCAT) ingester.

Fetches the comprehensive satellite catalog from planet4589.org and
enriches existing CelesTrak objects with additional metadata:
owner, manufacturer, mass, dimensions, shape, orbit details, etc.
"""

import csv
import io
import logging
import re
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)

SATCAT_URL = "https://planet4589.org/space/gcat/tsv/cat/satcat.tsv"
CURRENTCAT_URL = "https://planet4589.org/space/gcat/tsv/derived/currentcat.tsv"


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


async def fetch_tsv(client: httpx.AsyncClient, url: str) -> list[dict]:
    """Fetch a TSV file and parse it into a list of dicts."""
    try:
        resp = await client.get(url, timeout=60)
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
            # Header line
            headers = [h.strip() for h in line.lstrip("#").split("\t")]
            continue
        if headers is None:
            continue
        fields = line.split("\t")
        if len(fields) >= len(headers):
            row = {headers[i]: fields[i].strip() for i in range(len(headers))}
            rows.append(row)
    return rows


async def ingest(db: AsyncSession):
    logger.info("Starting JSR GCAT ingestion")
    now = datetime.now(timezone.utc)
    enriched = 0

    async with httpx.AsyncClient() as client:
        # Fetch the satcat for rich metadata
        rows = await fetch_tsv(client, SATCAT_URL)
        logger.info(f"JSR satcat: fetched {len(rows)} records")

        for rec in rows:
            satcat_id = rec.get("Satcat", "").strip()
            if not satcat_id:
                continue

            norad_id = parse_int(satcat_id)
            if norad_id is None:
                continue

            # Find matching CelesTrak object by NORAD ID
            q = select(CelestialObject).where(CelestialObject.norad_id == norad_id)
            obj = (await db.execute(q)).scalar_one_or_none()
            if not obj:
                continue

            # Build enrichment metadata
            enrichment = {}
            if rec.get("Owner"):
                enrichment["owner"] = rec["Owner"].strip()
            if rec.get("State"):
                enrichment["state"] = rec["State"].strip()
            if rec.get("Manufacturer"):
                enrichment["manufacturer"] = rec["Manufacturer"].strip()
            if rec.get("Bus"):
                enrichment["bus"] = rec["Bus"].strip()
            if rec.get("Shape"):
                enrichment["shape"] = rec["Shape"].strip()
            if rec.get("Type"):
                enrichment["jsr_type"] = rec["Type"].strip()

            mass = parse_float(rec.get("Mass"))
            dry_mass = parse_float(rec.get("DryMass"))
            length = parse_float(rec.get("Length"))
            diameter = parse_float(rec.get("Diameter"))
            span = parse_float(rec.get("Span"))

            if mass and not obj.mass_kg:
                obj.mass_kg = mass
            if length:
                enrichment["length_m"] = length
            if diameter:
                enrichment["diameter_m"] = diameter
            if span:
                enrichment["span_m"] = span
            if dry_mass:
                enrichment["dry_mass_kg"] = dry_mass

            # Extract launch year from LDate (format: "1957 Oct  4")
            ldate = rec.get("LDate", "").strip()
            if ldate:
                try:
                    launch_year = int(ldate[:4])
                    if 1957 <= launch_year <= 2100:
                        enrichment["launch_year"] = str(launch_year)
                except (ValueError, IndexError):
                    pass

            if rec.get("Name"):
                enrichment["jsr_name"] = rec["Name"].strip()
            if rec.get("PLName"):
                enrichment["payload_name"] = rec["PLName"].strip()
            if rec.get("AltNames"):
                alt = rec["AltNames"].strip()
                if alt and alt != "-":
                    enrichment["alt_names"] = alt

            # Merge into existing metadata
            if enrichment:
                existing = dict(obj.extra_data) if obj.extra_data else {}
                existing.update(enrichment)
                obj.extra_data = existing
                obj.updated_at = now
                enriched += 1

        await db.commit()

    logger.info(f"JSR GCAT enrichment complete: {enriched} objects enriched")
