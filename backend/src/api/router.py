from fastapi import APIRouter

from src.api.filters import router as filters_router
from src.api.insights import router as insights_router
from src.api.objects import router as objects_router
from src.api.orgs import router as orgs_router
from src.api.positions import router as positions_router
from src.api.stats import router as stats_router
from src.api.dsn import router as dsn_router
from src.api.worker_status import router as worker_status_router

api_router = APIRouter(prefix="/api")
api_router.include_router(stats_router, tags=["stats"])
api_router.include_router(objects_router, tags=["objects"])
api_router.include_router(positions_router, tags=["positions"])
api_router.include_router(filters_router, tags=["filters"])
api_router.include_router(orgs_router, tags=["orgs"])
api_router.include_router(worker_status_router, tags=["worker"])
api_router.include_router(insights_router, tags=["insights"])
api_router.include_router(dsn_router, tags=["dsn"])
