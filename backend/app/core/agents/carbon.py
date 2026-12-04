"""Carbon judges emissions only. What the traveller breathes belongs to the Conditions agent."""

from app.core.agents.base import Specialist

SPECIALIST = Specialist(name="carbon", value=lambda m, _: m.estimated_carbon_g)
