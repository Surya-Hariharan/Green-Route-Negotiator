"""Offering rides and asking for a seat. Every route needs an account."""

from fastapi import APIRouter, Depends, Response

from app import schemas
from app.auth import current_user, load_own_trip
from app.db import rides as store
from app.services import limits, rides

router = APIRouter(prefix="/api/v1/rides", tags=["rides"])
_LIMITED = [Depends(limits.provider)]


@router.post("/offers", response_model=schemas.OfferView, status_code=201, dependencies=_LIMITED)
def publish(body: schemas.RideOfferRequest, user: schemas.User = Depends(current_user)):
    return rides.publish(body, user.id)


@router.get("/offers/mine", response_model=list[schemas.OfferView])
def my_offers(user: schemas.User = Depends(current_user)):
    return rides.my_offers(user.id)


@router.delete("/offers/{offer_id}", status_code=204)
def cancel_offer(offer_id: str, user: schemas.User = Depends(current_user)):
    store.cancel_offer(offer_id, user.id)
    return Response(status_code=204)


@router.post("/requests", response_model=schemas.RequestState, status_code=201, dependencies=_LIMITED)
def ask(body: schemas.RideRequestCreate, user: schemas.User = Depends(current_user)):
    return rides.ask(body, load_own_trip(body.trip_id, user.id))


@router.get("/requests/mine", response_model=list[schemas.OutgoingRequest])
def my_requests(user: schemas.User = Depends(current_user)):
    return rides.my_requests(user.id)


@router.post("/requests/{request_id}/decision", status_code=204)
def decide(request_id: str, body: schemas.RideDecision, user: schemas.User = Depends(current_user)):
    store.decide(request_id, user.id, body.accept)
    return Response(status_code=204)


@router.delete("/requests/{request_id}", status_code=204)
def withdraw(request_id: str, user: schemas.User = Depends(current_user)):
    store.withdraw(request_id, user.id)
    return Response(status_code=204)
