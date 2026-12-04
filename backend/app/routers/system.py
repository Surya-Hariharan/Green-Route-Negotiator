"""Liveness, readiness and what a client needs to know about this deployment."""

import logging

from fastapi import APIRouter, Response

from app import schemas, seeds
from app.config import get_settings
from app.db import reference, session
from app.services import oauth

router = APIRouter(prefix="/api/v1", tags=["system"])
logger = logging.getLogger(__name__)


@router.get("/health")
def health():
    """The process is up."""
    return {"status": "ok", "environment": get_settings().environment}


@router.get("/ready")
def ready(response: Response):
    """It can serve: the database answers and reference data is there."""
    try:
        session.ping()
        seeded = bool(reference.cities())
    except Exception as exc:
        logger.error("not ready: %s", type(exc).__name__)
        seeded = False
    if not seeded:
        response.status_code = 503
    return {"status": "ready" if seeded else "unavailable"}


@router.get("/meta", response_model=schemas.Meta)
def meta():
    settings = get_settings()
    demo = None
    if settings.demo_mode:
        trip = seeds.load("demo")["trip"]
        demo = schemas.DemoTrip(**{end: schemas.Place(**trip[end]) for end in ("origin", "destination")})
    voice = bool(settings.elevenlabs_api_key)
    return schemas.Meta(demo_mode=settings.demo_mode, cities=reference.cities(), default_city=settings.default_city,
                        demo_trip=demo, voice_input=voice, server_speech=voice,
                        sign_in_providers=oauth.configured())
