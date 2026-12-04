"""Pins the numbers: scoring, switch gate, agent adjustments, factors, guardrails."""

import pytest

from app.core import guardrails
from app.core.adjust import COST_INR_PER_KM, apply_agent_adjustments, enrich, shared_car
from app.core.agents.conditions import aqi_factor, exposure_units
from app.core.coordinator import judge_baseline, judge_change, switch_verdict
from app.core.models import AGENT_ROLES, Conditions, ModeMetrics, RouteMetrics, Score
from app.core.scoring import DEFAULT_WEIGHTS, score_modes
from app.schemas import AgentArgument, CoordinatorNarration, Transcript
from app.services import cooperation
from app.services.llm import _fallback_negotiation
from app.services.routing import km_between
from app.services.voice import parse_heuristic


def mode(name, minutes, rupees, grams, **extra):
    return ModeMetrics(mode=name, distance_km=5, duration_min=minutes, estimated_cost_inr=rupees,
                       estimated_carbon_g=grams, available=True, routing_source="test", **extra)


def test_score_is_weighted_reference_units():
    scores, excluded = score_modes([mode("car", 10, 20, 200), mode("cycling", 30, 0, 0), mode("bus", -1, 1, 1)])
    assert scores["car"].penalty == pytest.approx(1.0)  # one unit of each, weights summing to one
    assert scores["cycling"].penalty == pytest.approx(1.35)
    assert "bus" in excluded


def test_small_differences_stay_small():
    scores, _ = score_modes([mode("car", 20, 5, 5), mode("bus", 21, 5, 5)])
    assert scores["bus"].penalty - scores["car"].penalty == pytest.approx(0.045)


@pytest.mark.parametrize("extra", [
    mode("metro", 500, 900, 9000), mode("metro", 25, 40, 400), mode("metro", 20, 30, 300),
    mode("metro", 20.1, 30, 300),
])
@pytest.mark.parametrize("current", ["car", "bus"])
def test_a_worse_extra_option_never_changes_the_winner(extra, current):
    metrics = {"car": mode("car", 40, 80, 900), "bus": mode("bus", 20, 30, 300), "cycling": mode("cycling", 45, 1, 0)}
    with_extra = {**metrics, "metro": extra}
    for judge in (judge_baseline, judge_change):
        alone, crowded = judge(metrics, DEFAULT_WEIGHTS, current), judge(with_extra, DEFAULT_WEIGHTS, current)
        assert crowded.verdict.recommended_mode == alone.verdict.recommended_mode
        assert {k: crowded.scores[k] for k in metrics} == alone.scores


@pytest.mark.parametrize(("alt_penalty", "alt_minutes", "expected"),
                         [(0.8, 20, "SWITCH"), (0.86, 20, "STAY"), (0.5, 28, "STAY")])
def test_switch_needs_both_gates(alt_penalty, alt_minutes, expected):
    metrics = {"car": mode("car", 30, 20, 100), "bus": mode("bus", alt_minutes, 19, 99)}
    scores = {k: Score(mode=k, time_units=0, cost_units=0, carbon_units=0, penalty=p)
              for k, p in (("car", 1.0), ("bus", alt_penalty))}
    verdict = switch_verdict("car", metrics, scores)
    assert verdict.decision == expected
    assert verdict.recommended_mode == ("bus" if expected == "SWITCH" else "car")


def test_factors():
    assert COST_INR_PER_KM["car"] == 6.994
    assert COST_INR_PER_KM["two_wheeler"] == 2.025
    m = enrich(RouteMetrics(mode="car", distance_km=10, duration_min=20, source="google-live"))
    assert (m.estimated_cost_inr, m.estimated_carbon_g, m.routing_source) == (69.94, 1582.0, "google-maps")
    assert m.duration_min == 24  # 20 min riding plus parking


def test_agent_adjustments_and_clamp():
    metrics = {"car": mode("car", 20, 100, 1000), "cycling": mode("cycling", 10, 0, 0),
               "two_wheeler": mode("two_wheeler", 6, 10, 100)}
    adjusted, audit = apply_agent_adjustments(metrics, {"is_raining": True})
    assert adjusted["car"].duration_min == 20  # parking is part of the option, not an adjustment
    assert adjusted["car"].estimated_cost_inr == 160
    assert adjusted["car"].estimated_carbon_g == 1000  # nothing but emissions counts as carbon
    assert adjusted["cycling"].estimated_cost_inr == 1
    assert adjusted["two_wheeler"].duration_min == 11  # 15 rain, clamped to max(0.6 * 6, 5)
    assert any(r["was_clamped"] for r in audit["resolved"])
    assert aqi_factor(50) == 0 and aqi_factor(250) == 1 and aqi_factor(999) == 1.5


def test_shared_car_costs_less_but_takes_longer():
    car = mode("car", 20, 100, 1000)
    shared = shared_car(car)
    assert (shared.mode, shared.duration_min) == ("shared_car", 25)
    assert (shared.estimated_cost_inr, shared.estimated_carbon_g) == (85, 435)
    assert car.estimated_cost_inr == 100  # the solo car is untouched


def test_relay_last_mile_runs_to_the_travellers_own_destination():
    commuter = cooperation.COMMUTERS[2]  # ends at the Junction hub
    origin, destination = (76.94, 11.02), (76.975, 11.018)
    kind, hub, last_km = cooperation.match_type(origin, destination, commuter)
    assert kind == "relay"
    assert last_km == pytest.approx(km_between(cooperation.HUBS[hub], destination))


MODES = {"car": mode("car", 20, 60, 800), "cycling": mode("cycling", 30, 1, 0)}


def evaluation_for(winner, decision="RECOMMEND"):
    evaluation = judge_baseline(MODES, DEFAULT_WEIGHTS, winner)
    verdict = evaluation.verdict.model_copy(
        update={"decision": decision, "recommended_mode": winner, "top_mode": "cycling"})
    return evaluation.model_copy(update={"verdict": verdict})


def test_guardrails_reject_override_and_invented_numbers():
    evaluation = evaluation_for("cycling")
    good = _fallback_negotiation(MODES, evaluation, Conditions())
    guardrails.validate_transcript(good, MODES, evaluation, Conditions())
    for change in ({"winner": "car"}, {"summary": "It saves 999 rupees."}):
        bad = good.model_copy(update={"coordinator": good.coordinator.model_copy(update=change)})
        with pytest.raises(guardrails.GuardrailError):
            guardrails.validate_transcript(bad, MODES, evaluation, Conditions())
    liar = Transcript(round_1=[AgentArgument(agent="speed", round=1, mode_advocated="car", message="car: 3 min")],
                      round_2=[], coordinator=CoordinatorNarration(winner="car", summary="", provider="x"))
    with pytest.raises(guardrails.GuardrailError):
        guardrails.validate_transcript(liar, MODES, evaluation_for("car"), Conditions())


def test_fallback_debate_explains_a_stay_that_overrules_the_top_score():
    talk = _fallback_negotiation(MODES, evaluation_for("car", "STAY"), Conditions())
    assert talk.coordinator.winner == "car" and "stay with car" in talk.coordinator.summary
    assert all("stay with car" in a.message for a in talk.round_2)


def advocate(evaluation, agent):
    return next(a.advocates for a in evaluation.assessments if a.agent == agent)


def test_conditions_agent_backs_enclosed_modes_in_rain():
    modes = {"car": mode("car", 25, 1, 1), "two_wheeler": mode("two_wheeler", 10, 1, 1)}
    wet = Conditions(weather={"is_raining": True, "precip_mm": 1, "description": "Light Rain"})
    assert advocate(judge_baseline(modes, DEFAULT_WEIGHTS, None, wet), "conditions") == "car"
    assert advocate(judge_baseline(modes, DEFAULT_WEIGHTS, None), "conditions") == "two_wheeler"


def test_bad_air_penalises_the_most_exposed_mode_without_touching_carbon():
    modes = {"car": mode("car", 30, 20, 500), "cycling": mode("cycling", 30, 1, 0)}
    air = Conditions(aqi=250)
    assert exposure_units(modes["cycling"], air) > exposure_units(modes["car"], air) > 0
    assert exposure_units(modes["cycling"], Conditions(aqi=40)) == 0
    evaluation = judge_baseline(modes, DEFAULT_WEIGHTS, None, air)
    assert evaluation.metrics["cycling"].estimated_carbon_g == 0
    assert evaluation.scores["cycling"].exposure_units == 1.3


@pytest.mark.parametrize(("context", "blocked"), [
    (Conditions(weather={"is_raining": True, "precip_mm": 12, "description": "Rain"}), {"cycling": "heavy rain"}),
    (Conditions(weather={"is_raining": True, "precip_mm": 1, "description": "Thundery outbreaks"}),
     {"cycling": "a thunderstorm", "two_wheeler": "a thunderstorm"}),
    (Conditions(aqi=320), {"cycling": "severe air pollution"}),
    (Conditions(aqi=200, weather={"is_raining": True, "precip_mm": 1, "description": "Light Rain"}), {}),
])
def test_conditions_agent_rules_unsafe_options_out(context, blocked):
    modes = {"car": mode("car", 60, 200, 3000), "two_wheeler": mode("two_wheeler", 50, 90, 900),
             "cycling": mode("cycling", 5, 0, 0)}
    for judge in (judge_baseline, judge_change):
        evaluation = judge(modes, DEFAULT_WEIGHTS, "cycling", context)
        verdict = evaluation.verdict
        assert verdict.blocked == blocked
        assert verdict.recommended_mode not in blocked
        assert [a.agent for a in evaluation.assessments] == list(AGENT_ROLES)
        assert all(a.advocates not in blocked for a in evaluation.assessments)
        if blocked:
            assert verdict.decision == "RECOMMEND"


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
