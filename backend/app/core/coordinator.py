"""The Coordinator: the only code that decides which mode wins a scenario."""

from app.core import agents
from app.core.agents.conditions import exposure_units
from app.core.models import (
    Conditions,
    DecisionDelta,
    Evaluation,
    GateCheck,
    ModeMetrics,
    Score,
    Verdict,
    mode_name,
    sentence,
)
from app.core.scoring import best_of, score_modes
from app.errors import DecisionFailureError

SCORE_GATE = 0.15  # in reference units
TIME_SAVED_GATE_MIN = 5.0
COST_SAVED_GATE_INR = 15.0
CARBON_SAVED_GATE_G = 100.0
TIE_EPSILON = 0.01


def _assess(metrics: dict[str, ModeMetrics], weights: dict[str, float], context: Conditions):
    """Score every usable mode and collect the specialists' assessments."""
    exposure = {k: exposure_units(m, context) for k, m in metrics.items() if m.usable}
    scores, excluded = score_modes(list(metrics.values()), weights, exposure)
    scored = {k: metrics[k] for k in scores}
    blocked = agents.blocks(scored, context)
    if not set(scores) - set(blocked):
        raise DecisionFailureError("no mode is both usable and allowed under current conditions")
    return scores, excluded, blocked, agents.assess(scored, context)


def _recommend(scenario: str, current_mode: str, top: str, reason: str, blocked: dict[str, str]) -> Verdict:
    return Verdict(scenario=scenario, decision="RECOMMEND", current_mode=current_mode, recommended_mode=top,
                   top_mode=top, reason=reason, blocked=blocked)


def judge_baseline(
    metrics: dict[str, ModeMetrics], weights: dict[str, float], current_mode: str | None,
    context: Conditions | None = None,
) -> Evaluation:
    """A first look at a trip recommends the lowest penalty among the allowed modes."""
    scores, excluded, blocked, assessments = _assess(metrics, weights, context or Conditions())
    top = best_of({k: s for k, s in scores.items() if k not in blocked})
    reason = sentence(f"{mode_name(top)} has the best score for your weights")
    verdict = _recommend("baseline", current_mode or top, top, reason, blocked)
    return Evaluation(verdict=verdict, metrics=metrics, scores=scores, assessments=assessments, excluded=excluded)


def judge_change(
    metrics: dict[str, ModeMetrics], weights: dict[str, float], current_mode: str,
    context: Conditions | None = None,
) -> Evaluation:
    """After conditions change, the traveller moves only if an alternative clears both switch gates."""
    scores, excluded, blocked, assessments = _assess(metrics, weights, context or Conditions())
    verdict = switch_verdict(current_mode, metrics, scores, blocked)
    return Evaluation(verdict=verdict, metrics=metrics, scores=scores, assessments=assessments, excluded=excluded)


def switch_verdict(
    current_mode: str, metrics: dict[str, ModeMetrics], scores: dict[str, Score],
    blocked: dict[str, str] | None = None,
) -> Verdict:
    """Switch only if an alternative clears BOTH the score advantage and one absolute savings gate."""
    blocked = blocked or {}
    allowed = {k: s for k, s in scores.items() if k not in blocked}
    top = best_of(allowed)
    if current_mode not in allowed:
        why = f"ruled out by {blocked[current_mode]}" if current_mode in blocked else "not usable on this trip"
        reason = f"{mode_name(current_mode)} is {why}, so there is nothing to stay with; "
        reason += f"{mode_name(top)} has the best score"
        return _recommend("surge", current_mode, top, sentence(reason), blocked)
    current = metrics[current_mode]
    current_penalty = scores[current_mode].penalty
    passing: dict[str, GateCheck] = {}
    for mode, score in allowed.items():
        if mode == current_mode:
            continue
        alt = metrics[mode]
        advantage = round(current_penalty - score.penalty, 6)
        saved_min = round(current.duration_min - alt.duration_min, 4)
        saved_inr = round(current.estimated_cost_inr - alt.estimated_cost_inr, 4)
        saved_g = round(current.estimated_carbon_g - alt.estimated_carbon_g, 4)
        absolute = (
            saved_min >= TIME_SAVED_GATE_MIN or saved_inr >= COST_SAVED_GATE_INR or saved_g >= CARBON_SAVED_GATE_G
        )
        if advantage >= SCORE_GATE and absolute:
            passing[mode] = GateCheck(
                advantage=advantage, absolute_gate_passed=True,
                time_saved_min=saved_min, cost_saved_inr=saved_inr, carbon_saved_g=saved_g,
            )

    if not passing:
        reason = (
            "No alternative meets the switch threshold; conditions have worsened overall"
            if top == current_mode and len(allowed) > 1
            else "No alternative cleared both the score-advantage and absolute-savings gates"
        )
        return Verdict(scenario="surge", decision="STAY", current_mode=current_mode, recommended_mode=current_mode,
                       top_mode=top, reason=reason, blocked=blocked)

    best_passing = min(scores[m].penalty for m in passing)
    tied = [m for m in passing if scores[m].penalty - best_passing <= TIE_EPSILON]
    # Near-ties go to the lowest carbon, then the better score.
    winner = min(tied, key=lambda m: (metrics[m].estimated_carbon_g, scores[m].penalty, m))
    gate = passing[winner]
    return Verdict(
        scenario="surge", decision="SWITCH", current_mode=current_mode, recommended_mode=winner, top_mode=top,
        deltas=DecisionDelta(**gate.model_dump(exclude={"advantage", "absolute_gate_passed"})),
        gate_check=gate, blocked=blocked,
        reason=sentence(f"{mode_name(winner)} clears both gates: its score is {gate.advantage:.2f} better than "
                        f"staying with {mode_name(current_mode)}"),
    )
