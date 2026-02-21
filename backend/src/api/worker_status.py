from fastapi import APIRouter

from src.ingestion.status import get_all_status

router = APIRouter()


@router.get("/worker/status")
async def worker_status():
    return await get_all_status()
