"""Trip planning and what follows from it. Every route acts only on the caller's own trips."""

from fastapi import APIRouter, Depends, Query

from app import schemas
from app.auth import caller, own_trip
from app.core.models import Trip
from app.services import cooperation, limits, llm, trips

router = APIRouter(prefix="/api/v1/trips", tags=["trips"])
_LIMITED = [Depends(limits.provider)]


@router.post("/baseline", response_model=schemas.BaselineResponse, dependencies=_LIMITED)
async def baseline(body: schemas.BaselineRequest, user_id: str = Depends(caller)):
    return await trips.evaluate_baseline(body, user_id)


@router.get("/{trip_id}", response_model=schemas.TripResponse)
def stored(trip: Trip = Depends(own_trip)):
    return trips.snapshot(trip)


@router.post("/{trip_id}/selection", response_model=schemas.SelectionResponse)
def selection(body: schemas.SelectionRequest, trip: Trip = Depends(own_trip)):
    return trips.record_selection(trip, body)


@router.post("/{trip_id}/condition-change", response_model=schemas.ConditionChangeResponse)
def condition_change(trip: Trip = Depends(own_trip)):
    return trips.change_conditions(trip)


@router.post("/{trip_id}/negotiation", response_model=schemas.NegotiationResponse, dependencies=_LIMITED)
async def negotiation(trip: Trip = Depends(own_trip)):
    return await trips.run_negotiation(trip)


@router.post("/{trip_id}/cooperation", response_model=schemas.CooperationResponse, dependencies=_LIMITED)
async def find_cooperation(
    trip: Trip = Depends(own_trip),
    departure_hour: float = Query(cooperation.DEFAULT_DEPARTURE_HOUR, ge=0, le=24),
):
    return await cooperation.find_cooperation(trip, departure_hour)


@router.post("/{trip_id}/explanation", response_model=schemas.ExplanationResponse, dependencies=_LIMITED)
async def explanation(body: schemas.ExplanationRequest | None = None, trip: Trip = Depends(own_trip)):
    body = body or schemas.ExplanationRequest()
    return await llm.explain(trips.explanation_facts(trip), body.objection_category, body.objection_text)
