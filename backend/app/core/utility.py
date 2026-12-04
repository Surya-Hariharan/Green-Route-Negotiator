"""Deterministic utility scoring."""

import math

from app.core.models import ModeMetrics, UtilityScore

DEFAULT_WEIGHTS = {"time": 0.45, "cost": 0.3, "carbon": 0.25}


def _malformed(value: float | None) -> bool:
    return value is None or math.isnan(value) or value < 0


def _normalize(values: dict[str, float]) -> dict[str, float]:
    """Min-max, lower is better. All-equal values score 1.0."""
    high, low = max(values.values()), min(values.values())
    if high == low:
        return dict.fromkeys(values, 1.0)
    return {k: (high - v) / (high - low) for k, v in values.items()}


def compute_utility_scores(
    modes: list[ModeMetrics], weights: dict[str, float] | None = None
) -> tuple[dict[str, UtilityScore], dict[str, str]]:
    """Returns (scores by mode, excluded mode -> why)."""
    weights = weights or DEFAULT_WEIGHTS
    usable, excluded = {}, {}
    for m in modes:
        if not m.available:
            excluded[m.mode] = "mode marked unavailable (routing or enrichment failed)"
        elif any(_malformed(v) for v in (m.duration_min, m.estimated_cost_inr, m.estimated_carbon_g)):
            excluded[m.mode] = "malformed metrics (missing, NaN, or negative value)"
        else:
            usable[m.mode] = m
    if not usable:
        return {}, excluded

    time = _normalize({k: m.duration_min for k, m in usable.items()})
    cost = _normalize({k: m.estimated_cost_inr for k, m in usable.items()})
    carbon = _normalize({k: m.estimated_carbon_g for k, m in usable.items()})
    scores = {
        mode: UtilityScore(
            mode=mode,
            norm_time=round(time[mode], 6),
            norm_cost=round(cost[mode], 6),
            norm_carbon=round(carbon[mode], 6),
            utility=round(
                weights["time"] * time[mode] + weights["cost"] * cost[mode] + weights["carbon"] * carbon[mode], 6
            ),
        )
        for mode in usable
    }
    return scores, excluded


def best_of(scores: dict[str, UtilityScore]) -> str | None:
    return max(scores, key=lambda m: scores[m].utility) if scores else None
