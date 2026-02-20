import math
from datetime import datetime, timedelta

from sgp4.api import Satrec, WGS72, jday


def propagate_tle_batch(
    tle_pairs: list[tuple[str, str]],
    timestamp: datetime,
) -> list[tuple[float | None, float | None, float | None]]:
    """Batch-propagate from TLE line pairs. Returns list of (x,y,z) in km ECI/TEME."""
    jd, fr = jday(
        timestamp.year, timestamp.month, timestamp.day,
        timestamp.hour, timestamp.minute,
        timestamp.second + timestamp.microsecond / 1e6,
    )
    results = []
    for line1, line2 in tle_pairs:
        try:
            sat = Satrec.twoline2rv(line1, line2)
            e, r, v = sat.sgp4(jd, fr)
            if e == 0:
                results.append((r[0], r[1], r[2]))
            else:
                results.append((None, None, None))
        except Exception:
            results.append((None, None, None))
    return results


def propagate_omm_batch(
    elements: list[dict],
    timestamp: datetime,
) -> list[tuple[float | None, float | None, float | None]]:
    """
    Batch-propagate from OMM orbital element dicts.
    Each dict has: epoch (datetime), norad_id, bstar, mean_motion, mean_motion_dot,
    mean_motion_ddot, eccentricity, inclination_deg, longitude_asc_node_deg,
    arg_perihelion_deg, mean_anomaly_deg, classification, intl_designator, element_set_no, rev_at_epoch.
    """
    jd_target, fr_target = jday(
        timestamp.year, timestamp.month, timestamp.day,
        timestamp.hour, timestamp.minute,
        timestamp.second + timestamp.microsecond / 1e6,
    )

    DEG2RAD = math.pi / 180.0
    results = []

    for elem in elements:
        try:
            epoch = elem["epoch"]
            jd_epoch, fr_epoch = jday(
                epoch.year, epoch.month, epoch.day,
                epoch.hour, epoch.minute,
                epoch.second + epoch.microsecond / 1e6,
            )

            sat = Satrec()
            sat.sgp4init(
                WGS72,
                'i',  # improved mode
                elem.get("norad_id", 0) or 0,
                (jd_epoch + fr_epoch) - 2433281.5,  # epoch as days since 1949 Dec 31
                elem.get("bstar", 0.0) or 0.0,
                (elem.get("mean_motion_dot", 0.0) or 0.0) / (1440.0 * 1440.0) * (2 * math.pi),  # ndot (rad/min^2)
                0.0,  # nddot
                elem.get("eccentricity", 0.0) or 0.0,
                (elem.get("arg_perihelion_deg", 0.0) or 0.0) * DEG2RAD,
                (elem.get("inclination_deg", 0.0) or 0.0) * DEG2RAD,
                (elem.get("mean_anomaly_deg", 0.0) or 0.0) * DEG2RAD,
                (elem.get("mean_motion", 15.0) or 15.0) / 1440.0 * (2 * math.pi),  # n0 (rad/min)
                (elem.get("longitude_asc_node_deg", 0.0) or 0.0) * DEG2RAD,
            )

            e, r, v = sat.sgp4(jd_target, fr_target)
            if e == 0:
                results.append((r[0], r[1], r[2]))
            else:
                results.append((None, None, None))
        except Exception:
            results.append((None, None, None))

    return results


def propagate_omm_trajectory(
    elem: dict,
    start_time: datetime,
    steps: int,
    step_minutes: float,
) -> list[tuple[float | None, float | None, float | None]]:
    """Propagate a single satellite over multiple time steps to get a trajectory."""
    DEG2RAD = math.pi / 180.0

    epoch = elem["epoch"]
    jd_epoch, fr_epoch = jday(
        epoch.year, epoch.month, epoch.day,
        epoch.hour, epoch.minute,
        epoch.second + epoch.microsecond / 1e6,
    )

    sat = Satrec()
    sat.sgp4init(
        WGS72,
        'i',
        elem.get("norad_id", 0) or 0,
        (jd_epoch + fr_epoch) - 2433281.5,
        elem.get("bstar", 0.0) or 0.0,
        (elem.get("mean_motion_dot", 0.0) or 0.0) / (1440.0 * 1440.0) * (2 * math.pi),
        0.0,
        elem.get("eccentricity", 0.0) or 0.0,
        (elem.get("arg_perihelion_deg", 0.0) or 0.0) * DEG2RAD,
        (elem.get("inclination_deg", 0.0) or 0.0) * DEG2RAD,
        (elem.get("mean_anomaly_deg", 0.0) or 0.0) * DEG2RAD,
        (elem.get("mean_motion", 15.0) or 15.0) / 1440.0 * (2 * math.pi),
        (elem.get("longitude_asc_node_deg", 0.0) or 0.0) * DEG2RAD,
    )

    results = []
    for i in range(steps + 1):
        t = start_time + timedelta(minutes=step_minutes * i)
        jd, fr = jday(
            t.year, t.month, t.day,
            t.hour, t.minute,
            t.second + t.microsecond / 1e6,
        )
        e, r, v = sat.sgp4(jd, fr)
        if e == 0:
            results.append((r[0], r[1], r[2]))
        else:
            results.append((None, None, None))

    return results
