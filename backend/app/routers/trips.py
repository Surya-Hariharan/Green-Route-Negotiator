from fastapi import APIRouter, Depends, Query

from app import db, schemas
from app.auth import acting_user_id, optional_user, require_owner
from app.services import cooperation, llm, trips

router = APIRouter(prefix="/api/v1/trips", tags=["trips"])


@router.post("/baseline", response_model=schemas.BaselineResponse)
async def baseline(body: schemas.BaselineRequest, user: schemas.User | None = Depends(optional_user)):
    return await trips.evaluate_baseline(body, acting_user_id(body.user_id, user))


@router.get("/{trip_id}", response_model=schemas.TripResponse)
def stored(trip_id: str, user: schemas.User | None = Depends(optional_user)):
    trip = db.get_trip(trip_id)
    require_owner(trip.user_id, user)
    return trips.snapshot(trip)


@router.post("/{trip_id}/selection", response_model=schemas.SelectionResponse)
def selection(trip_id: str, body: schemas.SelectionRequest, user: schemas.User | None = Depends(optional_user)):
    trip = db.get_trip(trip_id)
    require_owner(trip.user_id, user)
    return trips.record_selection(trip, body)


@router.post("/{trip_id}/condition-change", response_model=schemas.ConditionChangeResponse)
def condition_change(trip_id: str):
    return trips.change_conditions(db.get_trip(trip_id))


@router.post("/{trip_id}/negotiation", response_model=schemas.NegotiationResponse)
async def negotiation(trip_id: str):
    return await trips.run_negotiation(db.get_trip(trip_id))


@router.post("/{trip_id}/cooperation", response_model=schemas.CooperationResponse)
async def find_cooperation(
    trip_id: str, departure_hour: float = Query(cooperation.DEFAULT_DEPARTURE_HOUR, ge=0, le=24)
):
    return await cooperation.find_cooperation(db.get_trip(trip_id), departure_hour)


@router.post("/{trip_id}/explanation", response_model=schemas.ExplanationResponse)
async def explanation(trip_id: str, body: schemas.ExplanationRequest | None = None):
    body = body or schemas.ExplanationRequest()
    facts = trips.explanation_facts(db.get_trip(trip_id))
    return await llm.explain(facts, body.objection_category, body.objection_text)
