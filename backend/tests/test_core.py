"""Pins the numbers: scoring, switch gate, agent adjustments, factors, guardrails."""

import pytest

from app.core import guardrails
from app.core.adjust import COST_INR_PER_KM, apply_agent_adjustments, apply_carpool_discount, aqi_factor, enrich
from app.core.coordinator import switch_verdict
from app.core.models import ModeMetrics, RouteMetrics, UtilityScore, Verdict
from app.core.utility import compute_utility_scores
from app.schemas import AgentArgument, CoordinatorNarration, Transcript
from app.services.llm import _fallback_negotiation
from app.services.voice import parse_heuristic


def mode(name, minutes, rupees, grams, **extra):
    return ModeMetrics(mode=name, distance_km=5, duration_min=minutes, estimated_cost_inr=rupees,
                       estimated_carbon_g=grams, available=True, routing_source="test", **extra)


def test_utility_is_weighted_min_max():
    scores, excluded = compute_utility_scores(
        [mode("car", 10, 50, 800), mode("cycling", 30, 0, 0), mode("bus", -1, 1, 1)])
    assert scores["car"].utility == pytest.approx(0.45)
    assert scores["cycling"].utility == pytest.approx(0.55)
    assert "bus" in excluded


def test_ties_score_one():
    scores, _ = compute_utility_scores([mode("car", 10, 5, 5), mode("bus", 10, 5, 5)])
    assert scores["car"].utility == 1.0


@pytest.mark.parametrize(("alt_utility", "alt_minutes", "expected"),
                         [(0.7, 20, "SWITCH"), (0.64, 20, "STAY"), (0.9, 28, "STAY")])
def test_switch_needs_both_gates(alt_utility, alt_minutes, expected):
    metrics = {"car": mode("car", 30, 20, 100), "bus": mode("bus", alt_minutes, 19, 99)}
    scores = {k: UtilityScore(mode=k, norm_time=0, norm_cost=0, norm_carbon=0, utility=u)
              for k, u in (("car", 0.5), ("bus", alt_utility))}
    verdict = switch_verdict("car", metrics, scores)
    assert verdict.decision == expected
    assert verdict.recommended_mode == ("bus" if expected == "SWITCH" else "car")


def test_factors():
    assert COST_INR_PER_KM["car"] == 6.994
    assert COST_INR_PER_KM["two_wheeler"] == 2.025
    m = enrich(RouteMetrics(mode="car", distance_km=10, duration_min=20, source="google-live"))
    assert (m.estimated_cost_inr, m.estimated_carbon_g, m.routing_source) == (69.94, 1582.0, "google-maps")


def test_agent_adjustments_and_clamp():
    metrics = {"car": mode("car", 20, 100, 1000), "cycling": mode("cycling", 10, 0, 0),
               "two_wheeler": mode("two_wheeler", 6, 10, 100)}
    adjusted, audit = apply_agent_adjustments(metrics, aqi=150, weather={"is_raining": True})
    assert adjusted["car"].duration_min == 24
    assert adjusted["car"].estimated_cost_inr == 160
    assert adjusted["car"].estimated_carbon_g == 1075  # +15% * aqi factor 0.5
    assert adjusted["cycling"].estimated_cost_inr == 1
    assert adjusted["two_wheeler"].duration_min == 11  # 1.5 + 15 rain, clamped to max(0.6 * 6, 5)
    assert any(r["was_clamped"] for r in audit["resolved"])
    assert aqi_factor(50) == 0 and aqi_factor(250) == 1 and aqi_factor(999) == 1.5


def test_carpool_discount():
    car = apply_carpool_discount({"car": mode("car", 20, 100, 1000)})["car"]
    assert (car.estimated_cost_inr, car.estimated_carbon_g) == (85, 435)


MODES = {"car": mode("car", 20, 60, 800), "cycling": mode("cycling", 30, 1, 0)}


def verdict_for(winner, decision="RECOMMEND"):
    return Verdict(scenario="baseline", decision=decision, current_mode=winner, recommended_mode=winner,
                   top_mode="cycling", reason="test")


def test_guardrails_reject_override_and_invented_numbers():
    good = _fallback_negotiation(MODES, verdict_for("cycling"), None)
    guardrails.validate_transcript(good, MODES, "cycling", None)
    for change in ({"winner": "car"}, {"summary": "It saves 999 rupees."}):
        bad = good.model_copy(update={"coordinator": good.coordinator.model_copy(update=change)})
        with pytest.raises(guardrails.GuardrailError):
            guardrails.validate_transcript(bad, MODES, "cycling", None)
    liar = Transcript(round_1=[AgentArgument(agent="speed", round=1, mode_advocated="car", message="car: 3 min")],
                      round_2=[], coordinator=CoordinatorNarration(winner="car", summary="", provider="x"))
    with pytest.raises(guardrails.GuardrailError):
        guardrails.validate_transcript(liar, MODES, "car", None)


def test_fallback_debate_explains_a_stay_that_overrules_the_top_score():
    talk = _fallback_negotiation(MODES, verdict_for("car", "STAY"), None)
    assert talk.coordinator.winner == "car" and "stay with car" in talk.coordinator.summary
    assert all("stay with car" in a.message for a in talk.round_2)


def test_weather_agent_backs_enclosed_modes_in_rain():
    modes = {"car": mode("car", 25, 1, 1), "two_wheeler": mode("two_wheeler", 10, 1, 1)}
    assert guardrails.advocate_for("weather", modes, {"is_raining": True}) == "car"
    assert guardrails.advocate_for("weather", modes, None) == "two_wheeler"


def test_number_extraction():
    assert guardrails.extract_numbers("10-15 min, Rs1,230 and 5g CO2") == {"10", "15", "1230", "5"}


@pytest.mark.parametrize(("said", "destination", "origin", "priority"), [
    ("take me to anna nagar as fast as possible", "Anna Nagar", None, "speed"),
    ("from gandhipuram to RS Puram please", "RS Puram", "Gandhipuram", None),
    ("what is the weather", None, None, None),
])
def test_heuristic_intent(said, destination, origin, priority):
    got = parse_heuristic(said)
    assert (got["destination_query"], got["origin_query"], got["priority"]) == (destination, origin, priority)
