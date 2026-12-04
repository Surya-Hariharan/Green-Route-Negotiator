"""The Coordinator: the only code that decides which mode wins a scenario."""

from app.core.models import DecisionDelta, Evaluation, GateCheck, ModeMetrics, Score, Verdict
from app.core.scoring import best_of, score_modes
from app.errors import DecisionFailureError

SCORE_GATE = 0.15  # in reference units
TIME_SAVED_GATE_MIN = 5.0
COST_SAVED_GATE_INR = 15.0
CARBON_SAVED_GATE_G = 100.0
TIE_EPSILON = 0.01


def _score(metrics: dict[str, ModeMetrics], weights: dict[str, float]):
    scores, excluded = score_modes(list(metrics.values()), weights)
    if not scores:
        raise DecisionFailureError("no mode has usable figures to decide between")
    return scores, excluded


def _recommend(scenario: str, current_mode: str, top: str, reason: str) -> Verdict:
    return Verdict(scenario=scenario, decision="RECOMMEND", current_mode=current_mode, recommended_mode=top,
                   top_mode=top, reason=reason)


def judge_baseline(
    metrics: dict[str, ModeMetrics], weights: dict[str, float], current_mode: str | None
) -> Evaluation:
    """A first look at a trip recommends the lowest penalty."""
    scores, excluded = _score(metrics, weights)
    top = best_of(scores)
    verdict = _recommend("baseline", current_mode or top, top, f"{top} has the best score for your weights")
    return Evaluation(verdict=verdict, metrics=metrics, scores=scores, excluded=excluded)


def judge_change(metrics: dict[str, ModeMetrics], weights: dict[str, float], current_mode: str) -> Evaluation:
    """After conditions change, the traveller moves only if an alternative clears both switch gates."""
    scores, excluded = _score(metrics, weights)
    verdict = switch_verdict(current_mode, metrics, scores)
    return Evaluation(verdict=verdict, metrics=metrics, scores=scores, excluded=excluded)


def switch_verdict(current_mode: str, metrics: dict[str, ModeMetrics], scores: dict[str, Score]) -> Verdict:
    """Switch only if an alternative clears BOTH the score advantage and one absolute savings gate."""
    top = best_of(scores)
    if current_mode not in scores:
        return _recommend("surge", current_mode, top,
                          f"{current_mode} is not usable on this trip, so there is nothing to stay with; "
                          f"{top} has the best score")
    current = metrics[current_mode]
    current_penalty = scores[current_mode].penalty
    passing: dict[str, GateCheck] = {}
    for mode, score in scores.items():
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
            "no alternative meets the switch threshold; conditions have worsened overall"
            if top == current_mode and len(scores) > 1
            else "no alternative cleared both the score-advantage and absolute-savings gates"
        )
        return Verdict(scenario="surge", decision="STAY", current_mode=current_mode, recommended_mode=current_mode,
                       top_mode=top, reason=reason)

    best_passing = min(scores[m].penalty for m in passing)
    tied = [m for m in passing if scores[m].penalty - best_passing <= TIE_EPSILON]
    # Near-ties go to the lowest carbon, then the better score.
    winner = min(tied, key=lambda m: (metrics[m].estimated_carbon_g, scores[m].penalty, m))
    gate = passing[winner]
    return Verdict(
        scenario="surge", decision="SWITCH", current_mode=current_mode, recommended_mode=winner, top_mode=top,
        deltas=DecisionDelta(**gate.model_dump(exclude={"advantage", "absolute_gate_passed"})),
        gate_check=gate,
        reason=f"{winner} clears both gates (score better by {gate.advantage}) over {current_mode}",
    )
