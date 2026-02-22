from pydantic_settings import BaseSettings

from src.logging_config import setup_logging


class Settings(BaseSettings):
    database_url: str
    redis_url: str
    nasa_api_key: str = "DEMO_KEY"
    cors_origins: str = "http://localhost:5173"
    log_level: str = "INFO"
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

    satnogs_interval_hours: int = 24

    model_config = {"env_file": ".env"}


settings = Settings()
setup_logging(settings.log_level)
