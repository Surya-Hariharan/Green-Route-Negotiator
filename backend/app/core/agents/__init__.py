"""The four specialists. Each is a fixed rule set; none of them involves a language model."""

from app.core.agents import carbon, conditions, cost, speed
from app.core.agents.base import Metrics
from app.core.models import Assessment, Conditions

SPECIALISTS = (speed.SPECIALIST, cost.SPECIALIST, carbon.SPECIALIST, conditions.SPECIALIST)


def propose(metrics: Metrics, context: Conditions) -> list[dict]:
    return [
        {"agent": s.name, "mode": p.mode, "channel": p.channel, "delta": p.delta, "reason": p.reason}
        for s in SPECIALISTS for p in s.propose(metrics, context)
    ]


def blocks(metrics: Metrics, context: Conditions) -> dict[str, str]:
    found: dict[str, str] = {}
    for s in SPECIALISTS:
        found.update(s.blocks(metrics, context))
    return found


def assess(metrics: Metrics, context: Conditions) -> list[Assessment]:
    """`metrics` holds the scored modes. At least one of them must not be blocked."""
    blocked = blocks(metrics, context)
    allowed = [mode for mode in metrics if mode not in blocked]
    out = []
    for s in SPECIALISTS:
        values = {mode: round(s.value(m, context), 6) for mode, m in metrics.items()}
        # Equal figures go to the quicker mode.
        advocates = min(s.shortlist(allowed, context), key=lambda m: (values[m], metrics[m].duration_min, m))
        out.append(Assessment(agent=s.name, advocates=advocates, values=values, blocks=s.blocks(metrics, context)))
    return out
