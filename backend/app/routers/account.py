"""Sign-up, login, profile, history and impact."""

from fastapi import APIRouter, Depends

from app import db, schemas
from app.auth import create_token, current_user, new_anonymous, unauthorized
from app.services import limits

router = APIRouter(prefix="/api/v1", tags=["account"])


def _token(user: schemas.User) -> schemas.TokenResponse:
    return schemas.TokenResponse(access_token=create_token(user.id), user=user)


_LIMITED = [Depends(limits.sign_in)]


@router.post("/auth/anonymous", response_model=schemas.AnonymousToken, dependencies=_LIMITED)
def anonymous():
    return new_anonymous()


@router.post("/auth/signup", response_model=schemas.TokenResponse, dependencies=_LIMITED)
def signup(body: schemas.SignUpRequest):
    return _token(db.create_user(body))


@router.post("/auth/login", response_model=schemas.TokenResponse, dependencies=_LIMITED)
def login(body: schemas.LoginRequest):
    user = db.authenticate(body.identifier, body.password)
    if user is None:
        raise unauthorized("Incorrect email or password")
    return _token(user)


@router.get("/users/me", response_model=schemas.ProfileResponse)
def profile(user: schemas.User = Depends(current_user)):
    return schemas.ProfileResponse(user=user, impact=db.get_impact(user.id))


@router.put("/users/me", response_model=schemas.ProfileResponse)
def update_profile(body: schemas.UpdateProfileRequest, user: schemas.User = Depends(current_user)):
    return profile(db.update_user(user.id, body))


@router.get("/users/me/history", response_model=list[schemas.Journey])
def history(user: schemas.User = Depends(current_user)):
    return db.get_history(user.id)


@router.get("/users/me/impact", response_model=schemas.ImpactStats)
def impact(user: schemas.User = Depends(current_user)):
    return db.get_impact(user.id)


@router.get("/users/me/preference")
def preference(user: schemas.User = Depends(current_user)):
    """Learned weights, for the mobile profile screen."""
    learned = db.get_preference(user.id)
    return {**learned.model_dump(), "has_learned": learned.trip_count > 0}
