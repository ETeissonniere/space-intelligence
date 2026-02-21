from fastapi import APIRouter

from src.ingestion.orgs import get_orgs

router = APIRouter()


@router.get("/orgs")
async def list_orgs():
    return get_orgs()
