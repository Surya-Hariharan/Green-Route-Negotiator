"""Deterministic utility scoring and the SWITCH/STAY dual gate."""

import math

from app.core.models import Decision, DecisionDelta, GateCheck, ModeMetrics, UtilityScore

DEFAULT_WEIGHTS = {"time": 0.45, "cost": 0.3, "carbon": 0.25}
UTILITY_GATE = 0.15
TIME_SAVED_GATE_MIN = 5.0
COST_SAVED_GATE_INR = 15.0
CARBON_SAVED_GATE_G = 100.0
TIE_EPSILON = 0.01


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


def evaluate_switch(
    current_mode: str, metrics: dict[str, ModeMetrics], scores: dict[str, UtilityScore]
) -> Decision:
    """Switch only if an alternative clears BOTH the utility gap and one absolute savings gate."""
    if current_mode not in scores or current_mode not in metrics:
        return Decision(
            decision="STAY",
            current_mode=current_mode,
            reason=f"current mode {current_mode!r} has no usable metrics for comparison; defaulting to STAY",
        )
    current = metrics[current_mode]
    current_utility = scores[current_mode].utility
    passing: dict[str, GateCheck] = {}
    for mode, score in scores.items():
        if mode == current_mode:
            continue
        alt = metrics[mode]
        gap = round(score.utility - current_utility, 6)
        saved_min = round(current.duration_min - alt.duration_min, 4)
        saved_inr = round(current.estimated_cost_inr - alt.estimated_cost_inr, 4)
        saved_g = round(current.estimated_carbon_g - alt.estimated_carbon_g, 4)
        absolute = (
            saved_min >= TIME_SAVED_GATE_MIN or saved_inr >= COST_SAVED_GATE_INR or saved_g >= CARBON_SAVED_GATE_G
        )
        if gap >= UTILITY_GATE and absolute:
            passing[mode] = GateCheck(
                utility_gap=gap, absolute_gate_passed=True,
                time_saved_min=saved_min, cost_saved_inr=saved_inr, carbon_saved_g=saved_g,
            )

    if not passing:
        any_better = any(s.utility > current_utility for m, s in scores.items() if m != current_mode)
        reason = (
            "no alternative meets the switch threshold; conditions have worsened overall"
            if not any_better and len(scores) > 1
            else "no alternative cleared both the utility-advantage and absolute-savings gates"
        )
        return Decision(decision="STAY", current_mode=current_mode, reason=reason)

    top = max(scores[m].utility for m in passing)
    tied = [m for m in passing if abs(scores[m].utility - top) <= TIE_EPSILON]
    winner = min(tied, key=lambda m: metrics[m].estimated_carbon_g)  # ties go to lowest carbon
    gate = passing[winner]
    return Decision(
        decision="SWITCH",
        current_mode=current_mode,
        recommended_mode=winner,
        deltas=DecisionDelta(**gate.model_dump(exclude={"utility_gap", "absolute_gate_passed"})),
        gate_check=gate,
        reason=f"{winner} clears both gates (utility +{gate.utility_gap}) over {current_mode}",
    )
