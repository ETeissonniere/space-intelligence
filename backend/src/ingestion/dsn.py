import asyncio
import json
import logging
from datetime import datetime, timezone
from defusedxml import ElementTree

import httpx

from src.cache import redis_client
from src.ingestion.status import set_status

logger = logging.getLogger(__name__)

DSN_XML_URL = "https://eyes.nasa.gov/apps/dsn-now/dsn.xml"

# Map DSN spacecraft abbreviations to NAIF IDs
DSN_SPACECRAFT_MAP = {
    "VGR1": "-31", "VGR2": "-32", "NHPC": "-98", "JWST": "-170",
    "SPP": "-96", "JNO": "-61", "LUCY": "-49", "SOLO": "-144",
    "BEPI": "-121", "M20": "-168", "MSL": "-76", "MRO": "-74",
    "MVN": "-202", "ORX": "-64", "ECLI": "-159", "PSYC": "-255", "JUIC": "-28",
    "ACE": "-92", "CHDR": "-151", "SOHO": "-21", "WIND": "-8",
    "THB": "-5", "STER": "-234", "SDO": "-136",
}


async def fetch_dsn_xml(client: httpx.AsyncClient) -> str | None:
    try:
        resp = await client.get(DSN_XML_URL, timeout=15)
        resp.raise_for_status()
        return resp.text
    except Exception as e:
        logger.warning(f"Failed to fetch DSN XML: {e}")
        return None


def parse_dsn_xml(xml_text: str) -> dict:
    """Parse DSN Now XML into structured station/dish/signal data.

    The XML has <station> and <dish> as siblings under <dsn>.
    Dishes belong to the most recently preceding <station> element.
    """
    root = ElementTree.fromstring(xml_text)

    stations = {}
    spacecraft_index = {}

    current_station_name = None
    current_friendly_name = None

    for el in root:
        if el.tag == "station":
            current_station_name = el.get("name", "Unknown")
            current_friendly_name = el.get("friendlyName", current_station_name)
            if current_station_name not in stations:
                stations[current_station_name] = {
                    "name": current_station_name,
                    "friendly_name": current_friendly_name,
                    "time_utc": el.get("timeUTC", ""),
                    "time_zone_offset": el.get("timeZoneOffset", "0"),
                    "dishes": [],
                }

        elif el.tag == "dish" and current_station_name:
            dish_name = el.get("name", "")
            azimuth = el.get("azimuthAngle", "")
            elevation = el.get("elevationAngle", "")
            wind_speed = el.get("windSpeed", "")
            is_mspa = el.get("isMSPA", "false")
            is_array = el.get("isArray", "false")
            is_ddor = el.get("isDDOR", "false")

            down_signals = []
            up_signals = []
            targets = []

            for down_el in el.findall("downSignal"):
                down_signals.append({
                    "signal_type": down_el.get("signalType", ""),
                    "signal_type_debug": down_el.get("signalTypeDebug", ""),
                    "data_rate": down_el.get("dataRate", ""),
                    "frequency": down_el.get("frequency", ""),
                    "power": down_el.get("power", ""),
                    "spacecraft": down_el.get("spacecraft", ""),
                    "spacecraft_id": down_el.get("spacecraftId", ""),
                })

            for up_el in el.findall("upSignal"):
                up_signals.append({
                    "signal_type": up_el.get("signalType", ""),
                    "signal_type_debug": up_el.get("signalTypeDebug", ""),
                    "data_rate": up_el.get("dataRate", ""),
                    "frequency": up_el.get("frequency", ""),
                    "power": up_el.get("power", ""),
                    "spacecraft": up_el.get("spacecraft", ""),
                    "spacecraft_id": up_el.get("spacecraftId", ""),
                })

            for target_el in el.findall("target"):
                target = {
                    "name": target_el.get("name", ""),
                    "id": target_el.get("id", ""),
                    "upleg_range": target_el.get("uplegRange", ""),
                    "downleg_range": target_el.get("downlegRange", ""),
                    "rtlt": target_el.get("rtlt", ""),
                }
                targets.append(target)

                sc_name = target.get("name", "")
                naif_id = DSN_SPACECRAFT_MAP.get(sc_name)
                if naif_id:
                    spacecraft_index[naif_id] = {
                        "name": sc_name,
                        "naif_id": naif_id,
                        "station": current_station_name,
                        "friendly_name": current_friendly_name,
                        "dish": dish_name,
                        "azimuth": azimuth,
                        "elevation": elevation,
                        "upleg_range": target.get("upleg_range", ""),
                        "downleg_range": target.get("downleg_range", ""),
                        "rtlt": target.get("rtlt", ""),
                        "down_signals": down_signals,
                        "up_signals": up_signals,
                        "active": len(down_signals) > 0 or len(up_signals) > 0,
                    }

            stations[current_station_name]["dishes"].append({
                "name": dish_name,
                "azimuth": azimuth,
                "elevation": elevation,
                "wind_speed": wind_speed,
                "is_mspa": is_mspa,
                "is_array": is_array,
                "is_ddor": is_ddor,
                "down_signals": down_signals,
                "up_signals": up_signals,
                "targets": targets,
            })

    return {"stations": stations, "spacecraft": spacecraft_index}


async def poll_dsn_loop(shutdown_event: asyncio.Event | None = None):
    """Continuously poll DSN XML feed and store in Redis."""
    logger.info("Starting DSN feed poller")
    await set_status("dsn", "running", "Starting DSN feed poller...")

    async with httpx.AsyncClient() as client:
        while True:
            try:
                xml_text = await fetch_dsn_xml(client)
                if xml_text:
                    data = parse_dsn_xml(xml_text)
                    now_iso = datetime.now(timezone.utc).isoformat()

                    stations_payload = json.dumps({
                        "stations": data["stations"],
                        "updated_at": now_iso,
                    })
                    await redis_client.set("satdb:dsn:status:stations", stations_payload, ex=60)

                    spacecraft_payload = json.dumps({
                        "spacecraft": data["spacecraft"],
                        "updated_at": now_iso,
                    })
                    await redis_client.set("satdb:dsn:status:spacecraft", spacecraft_payload, ex=60)

                    n_sc = len(data['spacecraft'])
                    n_st = len(data['stations'])
                    logger.info(f"DSN feed updated: {n_st} stations, {n_sc} active spacecraft")
                    await set_status("dsn", "completed", f"{n_st} stations, {n_sc} spacecraft active")
            except Exception as e:
                logger.error(f"DSN poll error: {e}")
                await set_status("dsn", "failed", str(e))

            if shutdown_event:
                try:
                    await asyncio.wait_for(shutdown_event.wait(), timeout=10)
                    break
                except asyncio.TimeoutError:
                    pass
            else:
                await asyncio.sleep(10)
