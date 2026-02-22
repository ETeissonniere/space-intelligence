CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE celestial_objects (
    id                      BIGSERIAL PRIMARY KEY,
    norad_id                INTEGER UNIQUE,
    jpl_id                  VARCHAR(32),
    spkid                   VARCHAR(32),
    name                    VARCHAR(256) NOT NULL,
    object_type             VARCHAR(20) NOT NULL,
    source                  VARCHAR(20) NOT NULL,
    international_designator VARCHAR(32),
    radius_km               DOUBLE PRECISION,
    mass_kg                 DOUBLE PRECISION,
    albedo                  DOUBLE PRECISION,
    absolute_magnitude      DOUBLE PRECISION,
    is_potentially_hazardous BOOLEAN DEFAULT FALSE,
    orbit_class             VARCHAR(32),
    metadata                JSONB DEFAULT '{}',
    created_at              TIMESTAMPTZ DEFAULT NOW(),
    updated_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_objects_type ON celestial_objects (object_type);
CREATE INDEX idx_objects_name ON celestial_objects USING gin (name gin_trgm_ops);
CREATE INDEX idx_objects_norad ON celestial_objects (norad_id) WHERE norad_id IS NOT NULL;
CREATE INDEX idx_objects_source ON celestial_objects (source);
CREATE INDEX idx_objects_metadata ON celestial_objects USING gin (metadata jsonb_path_ops);

CREATE TABLE orbital_elements (
    id                      BIGSERIAL PRIMARY KEY,
    object_id               BIGINT NOT NULL REFERENCES celestial_objects(id) ON DELETE CASCADE,
    epoch                   TIMESTAMPTZ NOT NULL,
    tle_line1               VARCHAR(70),
    tle_line2               VARCHAR(70),
    bstar                   DOUBLE PRECISION,
    mean_motion             DOUBLE PRECISION,
    mean_motion_dot         DOUBLE PRECISION,
    mean_motion_ddot        DOUBLE PRECISION,
    semi_major_axis_au      DOUBLE PRECISION,
    eccentricity            DOUBLE PRECISION,
    inclination_deg         DOUBLE PRECISION,
    longitude_asc_node_deg  DOUBLE PRECISION,
    arg_perihelion_deg      DOUBLE PRECISION,
    mean_anomaly_deg        DOUBLE PRECISION,
    orbital_period_days     DOUBLE PRECISION,
    is_current              BOOLEAN DEFAULT TRUE,
    created_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_elements_object ON orbital_elements (object_id);
CREATE INDEX idx_elements_current ON orbital_elements (object_id) WHERE is_current = TRUE;

CREATE TABLE ephemeris_cache (
    id                      BIGSERIAL PRIMARY KEY,
    object_id               BIGINT NOT NULL REFERENCES celestial_objects(id) ON DELETE CASCADE,
    timestamp               TIMESTAMPTZ NOT NULL,
    x                       DOUBLE PRECISION NOT NULL,
    y                       DOUBLE PRECISION NOT NULL,
    z                       DOUBLE PRECISION NOT NULL,
    vx                      DOUBLE PRECISION,
    vy                      DOUBLE PRECISION,
    vz                      DOUBLE PRECISION,
    CONSTRAINT uq_object_time UNIQUE (object_id, timestamp)
);

CREATE INDEX idx_ephemeris_object_time ON ephemeris_cache (object_id, timestamp);
