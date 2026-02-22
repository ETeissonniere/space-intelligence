"""Wikipedia description enrichment (on-demand).

When a user views an object without cached Wikipedia data, `fetch_on_demand()`
fetches and caches the Wikipedia summary in the DB. No background ingestion
is needed - data is fetched lazily and cached permanently.

Uses the Wikipedia REST API page/summary endpoint.
"""

import asyncio
import logging
import re
import urllib.parse
from datetime import datetime, timezone

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import CelestialObject

logger = logging.getLogger(__name__)

WIKIPEDIA_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary"

# Object types worth enriching (skip debris and rocket bodies)
ENRICHABLE_TYPES = {"probe", "planet", "moon", "dwarf_planet", "satellite", "comet", "asteroid", "star"}

REQUEST_DELAY = 0.5  # seconds between Wikipedia API calls

USER_AGENT = "SatDB/1.0 (space tracking app; https://github.com/satdb)"

# Pattern to match Horizons-style names:
#   "Name (spacecraft)  2004-026A   AltName"
#   "Name (spacecraft2011-070A    Curiosity MSL" (no closing paren - malformed)
#   "Name (spacecr1995-062A    ISO" (truncated word)
#   "Name (Spacecraft)  2004-026A" (capitalized)
# We want just the core name before the "(space..." parenthetical
HORIZONS_NAME_RE = re.compile(
    r"^(.+?)\s*\([Ss]pace.*$",
)
COSPAR_ID_RE = re.compile(r"\d{4}-\d{3}[A-Z]?")


def clean_name(raw_name: str) -> str:
    """Extract a clean object name suitable for Wikipedia lookup.

    Horizons names look like: 'Mars Science Laboratory (spacecraft)2011-070A    Curiosity MSL'
    CelesTrak names look like: 'ISS (ZARYA)'
    We want: 'Mars Science Laboratory', 'ISS'
    """
    name = raw_name.strip()

    # Handle Horizons "(spacecraft)" pattern
    m = HORIZONS_NAME_RE.match(name)
    if m:
        name = m.group(1).strip()
    else:
        # Remove COSPAR IDs and everything after them
        m2 = COSPAR_ID_RE.search(name)
        if m2:
            name = name[:m2.start()].strip()

    # Remove trailing parenthetical like "(ZARYA)" for CelesTrak names
    # but keep meaningful ones like "Parker Solar Probe"
    if name.endswith(")"):
        paren_start = name.rfind("(")
        if paren_start > 0:
            inside = name[paren_start + 1 : -1].strip()
            # If the parenthetical is all-caps and short, it's likely a code name - remove it
            if inside.isupper() and len(inside) < 15:
                name = name[:paren_start].strip()

    return name


def get_search_names(obj: CelestialObject) -> list[str]:
    """Generate a prioritized list of names to try on Wikipedia."""
    names = []
    raw = obj.name or ""

    # Primary: cleaned name
    clean = clean_name(raw)
    if not clean:
        return names

    # For moons, try the disambiguated "(moon)" suffix first to avoid
    # getting mythology articles (e.g., "Charon" -> Greek mythology)
    if obj.object_type == "moon":
        names.append(f"{clean} (moon)")
        names.append(clean)
    elif obj.object_type == "probe":
        # Try disambiguated name first - many probe names are common words
        # (e.g. "Lucy" -> Saint Lucy, "Dawn" -> twilight) that resolve to
        # unrelated articles which aren't disambiguation pages.
        names.append(f"{clean} (spacecraft)")
        names.append(clean)
    elif obj.object_type == "planet":
        names.append(f"{clean} (planet)")
        names.append(clean)
    elif obj.object_type == "dwarf_planet":
        names.append(f"{clean} (dwarf planet)")
        names.append(clean)
    else:
        names.append(clean)

    # Alt names from GCAT metadata
    meta = obj.extra_data or {}
    alt_names = meta.get("alt_names", "")
    if alt_names:
        for alt in alt_names.split(";"):
            alt = alt.strip()
            if alt and alt not in names:
                names.append(alt)

    # Payload name
    payload = meta.get("payload_name", "")
    if payload and payload not in names:
        names.append(payload)

    return names


async def fetch_on_demand(db: AsyncSession, obj: CelestialObject) -> bool:
    """Fetch Wikipedia data for a single object on-demand (called from API).

    Skips if the object already has a cached description or is not an enrichable type.
    Returns True if new data was fetched and committed.
    """
    if obj.object_type not in ENRICHABLE_TYPES:
        return False

    meta = obj.extra_data or {}
    if meta.get("wiki_description"):
        return False  # already cached
    if meta.get("wiki_not_found"):
        return False  # already tried and failed

    now = datetime.now(timezone.utc)
    async with httpx.AsyncClient(
        headers={"User-Agent": USER_AGENT},
        timeout=15,
        follow_redirects=True,
    ) as client:
        success = await _enrich_object(client, obj, now)

    if success:
        await db.commit()
        logger.info(f"On-demand Wikipedia enrichment for {obj.name}")
        return True

    # Mark as "not found" so we don't retry on every page view
    existing_meta = dict(obj.extra_data) if obj.extra_data else {}
    existing_meta["wiki_not_found"] = True
    obj.extra_data = existing_meta
    obj.updated_at = now
    await db.commit()
    logger.debug(f"No Wikipedia article found for {obj.name}")
    return False


async def _enrich_object(
    client: httpx.AsyncClient, obj: CelestialObject, now: datetime
) -> bool:
    """Try to enrich a single object with Wikipedia data. Returns True on success."""
    names = get_search_names(obj)
    if not names:
        return False

    summary = None
    for candidate in names:
        summary = await _fetch_wikipedia_summary(client, candidate)
        if summary and summary.get("type") != "disambiguation":
            break
        summary = None
        await asyncio.sleep(REQUEST_DELAY)

    if not summary:
        return False

    # Build enrichment data
    enrichment = {}

    extract = summary.get("extract", "")
    if extract:
        enrichment["wiki_description"] = extract

    wikidata_id = summary.get("wikibase_item")
    if wikidata_id:
        enrichment["wikidata_id"] = wikidata_id

    title = summary.get("title", "")
    if title:
        enrichment["wikipedia_url"] = f"https://en.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"

    thumbnail = summary.get("thumbnail", {})
    if thumbnail and thumbnail.get("source"):
        enrichment["wiki_thumbnail"] = thumbnail["source"]

    short_desc = summary.get("description", "")
    if short_desc:
        enrichment["wiki_short_description"] = short_desc

    if not enrichment.get("wiki_description"):
        return False

    # Merge into extra_data
    existing_meta = dict(obj.extra_data) if obj.extra_data else {}
    existing_meta.update(enrichment)
    obj.extra_data = existing_meta
    obj.updated_at = now

    logger.debug(f"Enriched {obj.name} with Wikipedia data (QID: {wikidata_id})")
    return True


async def _fetch_wikipedia_summary(client: httpx.AsyncClient, title: str) -> dict | None:
    """Fetch Wikipedia page summary for a given title."""
    # Clean and encode the title
    title = title.strip()
    if not title:
        return None

    # Replace spaces with underscores (Wikipedia convention)
    encoded = urllib.parse.quote(title.replace(" ", "_"), safe="")
    url = f"{WIKIPEDIA_SUMMARY_URL}/{encoded}"

    try:
        resp = await client.get(url)
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        data = resp.json()

        # Skip disambiguation pages
        if data.get("type") == "disambiguation":
            return None

        return data
    except httpx.HTTPStatusError as e:
        if e.response.status_code != 404:
            logger.warning(f"Wikipedia API error for '{title}': {e.response.status_code}")
        return None
    except Exception as e:
        logger.warning(f"Wikipedia fetch error for '{title}': {e}")
        return None
