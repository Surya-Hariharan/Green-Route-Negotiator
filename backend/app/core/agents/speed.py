"""Speed judges door-to-door time. The legs already carry walking, waiting and parking, so it adjusts nothing."""

from app.core.agents.base import Specialist

SPECIALIST = Specialist(name="speed", value=lambda m, _: m.duration_min)
