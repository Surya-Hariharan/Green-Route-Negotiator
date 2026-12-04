"""Per-address request limits over a sliding minute. In memory, so each server instance counts on its own."""

import time
from collections import deque

from fastapi import Request

from app.config import get_settings
from app.errors import RateLimitedError

_WINDOW_S = 60.0
_MAX_KEYS = 10_000
_hits: dict[tuple[str, str], deque[float]] = {}


def reset() -> None:
    _hits.clear()


def _check(bucket: str, address: str, per_minute: int) -> None:
    if per_minute <= 0:
        return
    now = time.monotonic()
    if len(_hits) >= _MAX_KEYS:
        for key in [k for k, seen in _hits.items() if not seen or now - seen[-1] > _WINDOW_S]:
            del _hits[key]
    seen = _hits.setdefault((bucket, address), deque())
    while seen and now - seen[0] > _WINDOW_S:
        seen.popleft()
    if len(seen) >= per_minute:
        raise RateLimitedError("Too many requests. Wait a minute and try again.")
    seen.append(now)


def sign_in(request: Request) -> None:
    _check("sign-in", request.client.host if request.client else "", get_settings().rate_limit_auth_per_min)


def provider(request: Request) -> None:
    """For routes that spend a paid provider's quota."""
    _check("provider", request.client.host if request.client else "", get_settings().rate_limit_provider_per_min)
