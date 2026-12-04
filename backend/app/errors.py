"""Domain errors and their HTTP mapping."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


class GreenRouteError(Exception):
    status = 500


class ValidationError(GreenRouteError):
    status = 400


class ForbiddenError(GreenRouteError):
    status = 403


class RateLimitedError(GreenRouteError):
    status = 429


class TripNotFoundError(GreenRouteError):
    status = 404


class RideNotFoundError(GreenRouteError):
    status = 404


class ConflictError(GreenRouteError):
    status = 409


class ReferenceDataError(GreenRouteError):
    status = 503


class ClipNotFoundError(GreenRouteError):
    status = 404


class DecisionFailureError(GreenRouteError):
    status = 500


class RoutingUnavailableError(GreenRouteError):
    status = 502


class SpeechUnavailableError(GreenRouteError):
    status = 503


class SpeechProviderFailureError(GreenRouteError):
    status = 502


class VoiceProviderFailureError(GreenRouteError):
    status = 502


class LLMFailureError(GreenRouteError):
    status = 502


def _envelope(code: str, message: str, status: int) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error_code": code, "message": message, "request_id": None})


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(GreenRouteError)
    def handled(request: Request, exc: GreenRouteError):
        logger.warning("%s on %s: %s", type(exc).__name__, request.url.path, exc)
        return _envelope(type(exc).__name__, str(exc), exc.status)

    @app.exception_handler(RequestValidationError)
    def invalid(request: Request, exc: RequestValidationError):
        # The rejected input is not echoed: it may hold a password, or a value JSON cannot represent.
        detail = [{"type": e["type"], "loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": detail})

    @app.exception_handler(Exception)
    def unhandled(request: Request, exc: Exception):
        logger.exception("unhandled error on %s", request.url.path)
        return _envelope("Exception", "internal error", 500)
