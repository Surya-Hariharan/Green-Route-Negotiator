"""Pins the numbers: scoring, switch gate, agent adjustments, factors, guardrails."""

import asyncio
from datetime import UTC, datetime, timedelta

import pytest

from app import seeds
from app.core import guardrails, matching
from app.core.adjust import apply_agent_adjustments, enrich, shared_car
from app.core.agents.conditions import aqi_factor, exposure_units
from app.core.coordinator import judge_baseline, judge_change, switch_verdict
from app.core.models import AGENT_ROLES, Conditions, ModeMetrics, RateCard, RouteMetrics, Score
from app.core.scoring import DEFAULT_WEIGHTS, score_modes
from app.services import llm
from app.services.llm import _fallback_negotiation
from app.services.voice import parse_heuristic


def rate_card():
    data = seeds.load("reference")["rate_card_defaults"]
    return RateCard(id=1, city_id="coimbatore", **data)


CARD = rate_card()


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
    assert CARD.cost_per_km("car") == 6.994
    assert CARD.cost_per_km("two_wheeler") == 2.025
    assert CARD.cost_per_km("bus") == 1.5  # a stated fare wins over the fuel price
    dearer = CARD.model_copy(update={"fuel_price_inr_per_l": 204.24})
    assert dearer.cost_per_km("car") == pytest.approx(2 * 6.994, abs=0.01)
    m = enrich(RouteMetrics(mode="car", distance_km=10, duration_min=20, source="google-live"), CARD)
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
    shared = shared_car(car, CARD)
    assert (shared.mode, shared.duration_min) == ("shared_car", 25)
    assert (shared.estimated_cost_inr, shared.estimated_carbon_g) == (85, 435)
    assert car.estimated_cost_inr == 100  # the solo car is untouched


NOON = datetime(2030, 1, 1, 12, tzinfo=UTC)
HOME, WORK = (76.9558, 11.0168), (76.9958, 11.0168)  # about 4.4 km apart


@pytest.mark.parametrize(("destination", "minutes_later", "expected"), [
    (WORK, 0, "shared_ride"),
    ((76.9780, 11.0168), 10, "shared_first_leg"),  # drops the rider most of the way
    ((76.9660, 11.0168), 0, None),  # covers too little
    (WORK, 45, None),  # outside the driver's window
])
def test_which_offers_fit_a_trip(destination, minutes_later, expected):
    found = matching.fit(HOME, WORK, NOON, HOME, destination, NOON + timedelta(minutes=minutes_later), 30)
    assert (found and found.kind) == expected


def test_a_far_start_never_fits_and_a_repeating_offer_suits_any_time():
    assert matching.fit(HOME, WORK, NOON, (76.99, 11.05), WORK, NOON, 30) is None
    assert matching.fit(HOME, WORK, NOON, HOME, WORK, None, 30).score == 1.0


MODES = {"car": mode("car", 20, 60, 800), "cycling": mode("cycling", 30, 1, 0)}


def evaluation_for(winner, decision="RECOMMEND"):
    evaluation = judge_baseline(MODES, DEFAULT_WEIGHTS, winner)
    verdict = evaluation.verdict.model_copy(
        update={"decision": decision, "recommended_mode": winner, "top_mode": "cycling"})
    return evaluation.model_copy(update={"verdict": verdict})


def fake_model(monkeypatch, agents=AGENT_ROLES, message="I back my choice.", summary="The balance favours cycling.",
               winner="cycling", **other):
    async def call(model, system, user, name, parameters, temperature):
        if name == "submit_arguments":
            return {"arguments": [{"agent": a, "message": message} for a in agents]}
        if name == "submit_summary":
            return {"winner": winner, "summary": summary}
        return {"summary": summary, **other}

    monkeypatch.setattr(llm, "call_tool", call)


def negotiate():
    return asyncio.run(llm.negotiate(MODES, evaluation_for("cycling"), Conditions()))


def test_a_model_template_is_filled_with_computed_figures(monkeypatch):
    fake_model(monkeypatch, summary="Cycling wins at {cycling.estimated_carbon_g} g CO2.")
    talk = negotiate()
    assert talk.coordinator.provider == "groq" and talk.coordinator.summary == "Cycling wins at 0 g CO2."
    assert all(a.stance in ("rebut", "concede") for a in talk.round_2)


@pytest.mark.parametrize("bad", [
    {"agents": ["speed"] * 4},
    {"agents": []},
    {"agents": [*AGENT_ROLES, "speed"]},
    {"winner": "car"},
    {"summary": "The car wins this trip."},
    {"summary": "It saves 999 rupees."},
    {"summary": "It saves nine hundred rupees."},
    {"summary": "It saves {car.estimated_cost_inr} rupees."},  # another mode's figure
    {"summary": "It saves {invented} rupees."},
    {"message": "Take the metro instead."},
    {"message": ""},
])
def test_a_misbehaving_model_is_replaced_by_the_template(monkeypatch, bad):
    fake_model(monkeypatch, **bad)
    talk = negotiate()
    assert talk.coordinator.provider == "deterministic-fallback" and talk.coordinator.winner == "cycling"
    assert [a.agent for a in talk.round_1] == list(AGENT_ROLES)


FACTS = {"current_mode": "car", "recommended_mode": "cycling", "decision": "SWITCH", "score_advantage": 0.3,
         "time_saved_min": -12.0, "cost_saved_inr": 80.0, "carbon_saved_g": 900.0, "is_simulated": True,
         "blocked": [], "limitations": []}


def explain(category=None, text=None):
    return asyncio.run(llm.explain(FACTS, category, text))


def test_a_longer_journey_is_not_described_as_a_negative_saving():
    summary = llm._fallback_explanation(FACTS, None, None).summary
    assert "saves Rs80 and 900g CO2" in summary and "takes 12 minutes longer" in summary and "-12" not in summary
    assert "None" not in llm._fallback_explanation(FACTS, "unsupported_constraint", None).summary


def test_model_explanations_quote_only_computed_figures(monkeypatch):
    fake_model(monkeypatch, decision="SWITCH", reason="Cycling saves {cost_saved_inr} rupees.",
               summary="Cycling takes {time_added_min} minutes longer.",
               limitations=["Saves 9999 rupees."], confidence_note="97 percent sure")
    answer = explain()
    assert answer.provider == "groq" and answer.summary == "Cycling takes 12 minutes longer."
    assert "9999" not in str(answer) and "97" not in answer.confidence_note
    fake_model(monkeypatch, decision="SWITCH", reason="ok", summary="It saves {time_saved_min} minutes.")
    assert explain().provider == "deterministic-fallback"  # there is no time saving to quote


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


@pytest.mark.parametrize(("said", "destination", "origin", "priority"), [
    ("take me to anna nagar as fast as possible", "Anna Nagar", None, "speed"),
    ("from gandhipuram to RS Puram please", "RS Puram", "Gandhipuram", None),
    ("what is the weather", None, None, None),
    ("take me to the economics department", "Economics Department", None, None),
    ("take me to Eco Park", "Eco Park", None, None),
    ("take me to the budget hotel the greenest way", "Budget Hotel", None, "carbon"),
])
def test_heuristic_intent(said, destination, origin, priority):
    got = parse_heuristic(said)
    assert (got["destination_query"], got["origin_query"], got["priority"]) == (destination, origin, priority)


@pytest.mark.parametrize(("text", "modes"), [
    ("ride a motor bike", {"two_wheeler"}),
    ("a motor-bike", {"two_wheeler"}),
    ("take a two-wheeler", {"two_wheeler"}),
    ("a twoXwheeler", set()),
    ("get on your bike", {"cycling"}),
    ("book a shared ride", {"shared_car"}),
])
def test_mode_mentions(text, modes):
    assert guardrails.mentioned_modes(text) == modes


@pytest.mark.parametrize("text", ["It takes five minutes", "saves ten rupees", "about half an hour", "an hour faster"])
def test_small_spelled_figures_are_refused(text):
    with pytest.raises(guardrails.GuardrailError):
        guardrails.render(text, {})


@pytest.mark.parametrize("text", ["one of the options", "a two-wheeler", "a {walk} minute walk", "less CO2"])
def test_ordinary_wording_is_allowed(text):
    guardrails.render(text, {"walk": 4})


@pytest.mark.parametrize(("said", "destination", "priority"), [
    ("I need to get to the airport", "airport", None),
    ("I need to reach Race Course", "Race Course", None),
    ("I want to travel to Singanallur", "Singanallur", None),
    ("how do I reach the bus stand", "bus stand", None),
    ("can you take me to Brookefields mall by metro", "Brookefields mall", None),
    ("take me to Ukkadam cheaply", "Ukkadam", "cost"),
    ("get me to Peelamedu, the cheapest way please", "Peelamedu", "cost"),
    ("navigate to Saibaba Colony avoiding pollution", "Saibaba Colony", "carbon"),
    ("take me to the shop by the bus stand", "shop by the bus stand", None),
])
def test_spoken_destinations(said, destination, priority):
    intent = parse_heuristic(said)
    assert (intent["destination_query"].lower(), intent["priority"]) == (destination.lower(), priority)
