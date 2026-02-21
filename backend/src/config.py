from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://satdb:satdb_dev@db:5432/satdb"
    redis_url: str = "redis://redis:6379/0"
    nasa_api_key: str = "DEMO_KEY"
    skyfield_data_dir: str = "/app/skyfield_data"

    celestrak_interval_hours: int = 6
    horizons_interval_hours: int = 24
    sbdb_interval_hours: int = 168  # weekly
    neows_interval_hours: int = 12
    jsr_interval_hours: int = 24
    ops_status_interval_hours: int = 6
    orgs_interval_hours: int = 24
    sentry_interval_hours: int = 24
    cad_interval_hours: int = 24
    fireball_interval_hours: int = 168  # weekly
    satnogs_interval_hours: int = 24

    model_config = {"env_file": ".env"}


settings = Settings()
