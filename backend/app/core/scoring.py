"""Deterministic scoring on fixed reference scales: an option's score never depends on the other options."""

import math

from app.core.models import ModeMetrics, Score

DEFAULT_WEIGHTS = {"time": 0.45, "cost": 0.3, "carbon": 0.25}
# One unit of each: how much time, money and CO2 count as equally significant. Starting values, to be calibrated.
REFERENCE_MIN = 10.0
REFERENCE_INR = 20.0
REFERENCE_CO2_G = 200.0


def _malformed(value: float | None) -> bool:
    return value is None or not math.isfinite(value) or value < 0


def score_mode(m: ModeMetrics, weights: dict[str, float], exposure: float = 0.0) -> Score:
    time, cost = m.duration_min / REFERENCE_MIN, m.estimated_cost_inr / REFERENCE_INR
    carbon = m.estimated_carbon_g / REFERENCE_CO2_G
    return Score(
        mode=m.mode, time_units=round(time, 6), cost_units=round(cost, 6), carbon_units=round(carbon, 6),
        exposure_units=exposure,
        penalty=round(weights["time"] * time + weights["cost"] * cost + weights["carbon"] * carbon + exposure, 6),
    )


def score_modes(
    modes: list[ModeMetrics], weights: dict[str, float] | None = None, exposure: dict[str, float] | None = None
) -> tuple[dict[str, Score], dict[str, str]]:
    """Returns (scores by mode, excluded mode -> why)."""
    weights = weights or DEFAULT_WEIGHTS
    scores, excluded = {}, {}
    for m in modes:
        if not m.available:
            excluded[m.mode] = "mode marked unavailable (routing or enrichment failed)"
        elif any(_malformed(v) for v in (m.duration_min, m.estimated_cost_inr, m.estimated_carbon_g)):
            excluded[m.mode] = "malformed metrics (missing, non-finite, or negative value)"
        else:
            scores[m.mode] = score_mode(m, weights, (exposure or {}).get(m.mode, 0.0))
    return scores, excluded


def best_of(scores: dict[str, Score]) -> str | None:
    """Lowest penalty; equal penalties go to the lower carbon."""
    return min(scores, key=lambda m: (scores[m].penalty, scores[m].carbon_units, m)) if scores else None
