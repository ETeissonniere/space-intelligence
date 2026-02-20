from fastapi import APIRouter

from src.api.filters import router as filters_router
from src.api.objects import router as objects_router
from src.api.positions import router as positions_router
from src.api.stats import router as stats_router

api_router = APIRouter(prefix="/api")
api_router.include_router(stats_router, tags=["stats"])
api_router.include_router(objects_router, tags=["objects"])
api_router.include_router(positions_router, tags=["positions"])
api_router.include_router(filters_router, tags=["filters"])
