from datetime import datetime

from pydantic import BaseModel, Field


class ObjectSummary(BaseModel):
    id: int
    norad_id: int | None = None
    jpl_id: str | None = None
    name: str
    object_type: str
    source: str
    international_designator: str | None = None

    model_config = {"from_attributes": True}


class OrbitalElementOut(BaseModel):
    epoch: datetime
    tle_line1: str | None = None
    tle_line2: str | None = None
    semi_major_axis_au: float | None = None
    eccentricity: float | None = None
    inclination_deg: float | None = None
    longitude_asc_node_deg: float | None = None
    arg_perihelion_deg: float | None = None
    mean_anomaly_deg: float | None = None
    orbital_period_days: float | None = None
    mean_motion: float | None = None
    bstar: float | None = None

    model_config = {"from_attributes": True}


class ObjectDetail(BaseModel):
    id: int
    norad_id: int | None = None
    jpl_id: str | None = None
    spkid: str | None = None
    name: str
    object_type: str
    source: str
    international_designator: str | None = None
    radius_km: float | None = None
    mass_kg: float | None = None
    albedo: float | None = None
    absolute_magnitude: float | None = None
    is_potentially_hazardous: bool = False
    orbit_class: str | None = None
    metadata: dict = Field(default={}, validation_alias="extra_data")
    created_at: datetime
    updated_at: datetime
    current_elements: OrbitalElementOut | None = None
    derived_orbital: dict | None = None

    model_config = {"from_attributes": True, "populate_by_name": True}


class ObjectListResponse(BaseModel):
    items: list[ObjectSummary]
    total: int
    limit: int
    offset: int


class StatsResponse(BaseModel):
    total_objects: int
    by_type: dict[str, int]
    last_update: dict[str, str | None]
