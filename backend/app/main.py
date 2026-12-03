"""FastAPI entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import init_db
from app.errors import register_error_handlers
from app.routers import account, trips, voice
from app.services.external import close_http

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # request URLs can carry API keys


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield
    await close_http()


app = FastAPI(title="GreenRoute Negotiator", version="3.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allow_origins,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["*"],
    expose_headers=["X-Speech-Provider", "X-Speech-Voice", "X-Speech-Characters"],
)
register_error_handlers(app)
for module in (trips, account, voice):
    app.include_router(module.router)


@app.get("/api/v1/health", tags=["health"])
def health():
    return {"status": "ok", "environment": settings.environment}
