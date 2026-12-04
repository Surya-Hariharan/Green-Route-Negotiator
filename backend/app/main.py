"""FastAPI entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import manage
from app.config import get_settings
from app.db import reference, session
from app.errors import register_error_handlers
from app.routers import account, oauth, places, rides, system, trips, voice
from app.services.external import close_http

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # request URLs can carry API keys


@asynccontextmanager
async def lifespan(_: FastAPI):
    if problems := settings.problems():
        raise RuntimeError("unfit for production: " + "; ".join(problems))
    if settings.auto_migrate:
        manage.setup()
    if not reference.cities():
        raise RuntimeError("no reference data; run `python -m app.manage setup`")
    yield
    await close_http()
    session.dispose()


app = FastAPI(
    title="GreenRoute Negotiator", version="3.0.0", lifespan=lifespan,
    docs_url=None if settings.production else "/docs", redoc_url=None,
    openapi_url=None if settings.production else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allow_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
    expose_headers=["X-Speech-Provider", "X-Speech-Voice", "X-Speech-Characters"],
)
register_error_handlers(app)
for module in (system, trips, account, oauth, rides, places, voice):
    app.include_router(module.router)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response
