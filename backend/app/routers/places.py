"""Place search for the pickers, answered by the geocoder rather than a list typed into a client."""

from fastapi import APIRouter, Depends, Query

from app import schemas
from app.auth import caller
from app.db import reference
from app.services import geocoding, limits

router = APIRouter(prefix="/api/v1/places", tags=["places"], dependencies=[Depends(caller), Depends(limits.provider)])


@router.get("/search", response_model=list[schemas.Place])
async def search(
    q: str = Query(min_length=2, max_length=200),
    lat: float | None = Query(None, ge=-90, le=90),
    lon: float | None = Query(None, ge=-180, le=180),
):
    near = None if lat is None or lon is None else (lon, lat)
    city = reference.city_for(near)[0] if near else reference.default_city()
    return await geocoding.search(q, near, city)


@router.get("/reverse", response_model=schemas.Place)
async def reverse(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    return await geocoding.reverse((lon, lat))
