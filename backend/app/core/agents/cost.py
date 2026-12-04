"""Cost judges money actually spent, so it adds what fuel alone leaves out."""

from app.core.agents.base import Metrics, Proposal, Specialist
from app.core.models import Conditions

OWNERSHIP_UPLIFT = {"car": 0.6, "two_wheeler": 0.35}
CYCLING_WEAR_INR = 1.0


def _propose(metrics: Metrics, _: Conditions) -> list[Proposal]:
    out = []
    for mode, m in metrics.items():
        if not m.usable:
            continue
        if mode == "cycling":
            out.append(Proposal(mode, "estimated_cost_inr", CYCLING_WEAR_INR,
                                f"Cycling burns no fuel; Rs.{CYCLING_WEAR_INR:g} stands in for per-trip wear."))
        elif uplift := OWNERSHIP_UPLIFT.get(mode):
            out.append(Proposal(mode, "estimated_cost_inr", m.estimated_cost_inr * uplift,
                                f"Fuel excludes parking, tolls and upkeep; +{uplift:.0%} adds a share for {mode}."))
    return out


SPECIALIST = Specialist(name="cost", value=lambda m, _: m.estimated_cost_inr, propose=_propose)
