"""The trip lifecycle: baseline, selection, condition change, explanation, negotiation."""

import asyncio
import math
import uuid
from datetime import UTC, datetime, timedelta

from app import schemas
from app.core import learning, scenarios
from app.core.adjust import enrich
from app.core.coordinator import judge_baseline, judge_change
from app.core.models import (
    PRESETS,
    TRACKED_MODES,
    City,
    Conditions,
    RateCard,
    Trip,
    UserPreference,
    mode_name,
    sentence,
)
from app.db import reference, users
from app.db import trips as store
from app.errors import DecisionFailureError, ValidationError
from app.services import llm, rides, routing
from app.services.external import current_weather

_LONG_TRIP_KM = 50.0
_PAST_GRACE = timedelta(hours=1)


def _check_baseline(body: schemas.BaselineRequest) -> dict[str, float] | None:
    """Returns the normalized custom weights, if any."""
    if body.current_mode is not None and body.current_mode not in TRACKED_MODES:
        raise ValidationError(f"current_mode must be one of {TRACKED_MODES}, got {body.current_mode!r}")
    if body.stated_priority is not None and body.stated_priority not in PRESETS:
        raise ValidationError(f"stated_priority must be one of {tuple(PRESETS)}, got {body.stated_priority!r}")
    if body.custom_weights is None:
        return None
    keys = ("time", "cost", "carbon")
    if missing := [k for k in keys if k not in body.custom_weights]:
        raise ValidationError(f"custom_weights is missing keys: {missing}")
    weights = {k: body.custom_weights[k] for k in keys}
    total = sum(weights.values())
    if not all(map(math.isfinite, weights.values())) or min(weights.values()) < 0 or total <= 0:
        raise ValidationError("custom_weights must be non-negative and sum to a positive value")
    return {k: v / total for k, v in weights.items()}


async def _with_destination_weather(weather: dict | None, destination) -> dict | None:
    far = await current_weather(destination)
    if weather is None or far is None:
        return weather or far
    return {**weather, "dest_temp_c": far["temp_c"], "dest_description": far["description"],
            "precip_mm": max(weather["precip_mm"], far["precip_mm"]),
            "is_raining": weather["is_raining"] or far["is_raining"]}


async def evaluate_baseline(body: schemas.BaselineRequest, user_id: str) -> schemas.BaselineResponse:
    custom = _check_baseline(body)
    origin, destination = (body.origin_lon, body.origin_lat), (body.dest_lon, body.dest_lat)
    now = datetime.now(UTC)
    departs_at = body.departs_at or now
    if departs_at < now - _PAST_GRACE:
        raise ValidationError("departs_at is in the past")
    city, covered = reference.city_for(origin)
    card = reference.current_rate_card(city.id, now.date())
    preference = users.get_preference(user_id)
    stated = learning.preset(body.stated_priority) if body.stated_priority else None
    weights = custom or stated or preference.as_weights()

    # Weather for the origin is fetched alongside routing; long trips add one destination lookup.
    routes, weather = await asyncio.gather(
        routing.route_all_modes(origin, destination, card, reference.stations()), current_weather(origin))
    raw = {mode: enrich(route, card) for mode, route in routes.items()}
    if (raw["car"].distance_km or 0) > _LONG_TRIP_KM:
        weather = await _with_destination_weather(weather, destination)

    shared = body.willing_to_carpool and rides.has_shared_car(origin, destination, departs_at, user_id)
    adjusted, audit = scenarios.figures(raw, weather, card, shared)
    evaluation = judge_baseline(adjusted, weights, body.current_mode, Conditions(aqi=body.aqi, weather=weather))
    trip = Trip(
        trip_id=str(uuid.uuid4()), user_id=user_id, city_id=city.id, rate_card_id=card.id, departs_at=departs_at,
        origin=origin, destination=destination,
        current_mode=evaluation.verdict.current_mode, weights_used=weights, raw_metrics=raw, baseline=evaluation,
        adjustments=audit, aqi=body.aqi, weather=weather, shared_ride=shared,
    )
    store.create(trip)
    return _baseline_response(trip, preference, city, card, covered)


def _baseline_response(
    trip: Trip, preference: UserPreference, city: City, card: RateCard, covered: bool
) -> schemas.BaselineResponse:
    evaluation = trip.baseline
    context = schemas.CityContext(
        id=city.id, name=city.name, currency=city.currency, covers_trip=covered,
        rates_effective_from=card.effective_from.isoformat(), rates_source=card.source,
    )
    return schemas.BaselineResponse(
        city=context, departs_at=trip.departs_at, trip_id=trip.trip_id, current_mode=trip.current_mode,
        modes=list(evaluation.metrics.values()),
        raw_modes=list(trip.raw_metrics.values()), adjustments=trip.adjustments, weather=trip.weather, aqi=trip.aqi,
        scores=evaluation.scores, assessments=evaluation.assessments, excluded=evaluation.excluded,
        verdict=evaluation.verdict, preference=preference, weights_used=trip.weights_used,
    )


def _change_response(trip: Trip) -> schemas.ConditionChangeResponse:
    before, after = trip.baseline, trip.surge
    return schemas.ConditionChangeResponse(
        trip_id=trip.trip_id,
        before=schemas.StateSnapshot(
            modes=list(before.metrics.values()), scores=before.scores, assessments=before.assessments),
        after=schemas.StateSnapshot(
            modes=list(after.metrics.values()), scores=after.scores, assessments=after.assessments,
            excluded=after.excluded),
        verdict=after.verdict, traffic_disclosure=llm.TRAFFIC_DISCLOSURE, surge_factors=scenarios.SURGE_FACTORS,
    )


def snapshot(trip: Trip) -> schemas.TripResponse:
    city, covered = reference.city_for(trip.origin)
    card = reference.rate_card(trip.rate_card_id)
    return schemas.TripResponse(
        baseline=_baseline_response(trip, users.get_preference(trip.user_id), city, card, covered),
        surge=_change_response(trip) if trip.surge else None, selected_mode=trip.selected_mode,
    )


def change_conditions(trip: Trip) -> schemas.ConditionChangeResponse:
    """Simulate a traffic surge on the stored routes and have the Coordinator judge it."""
    card = reference.rate_card(trip.rate_card_id)
    adjusted, _ = scenarios.figures(scenarios.surged(trip.raw_metrics), trip.weather, card, trip.shared_ride)
    context = Conditions(aqi=trip.aqi, weather=trip.weather)
    trip = trip.model_copy(update={"surge": judge_change(adjusted, trip.weights_used, trip.current_mode, context)})
    store.save_surge(trip.trip_id, trip.surge)
    return _change_response(trip)


def record_selection(trip: Trip, body: schemas.SelectionRequest) -> schemas.SelectionResponse:
    """Log the journey with the figures in force, and learn from it when the user overrode the recommendation."""
    selected = body.selected_mode
    if selected not in TRACKED_MODES:
        raise ValidationError(f"selected_mode must be one of {TRACKED_MODES}, got {selected!r}")
    evaluation = trip.evaluation
    verdict, scores = evaluation.verdict, evaluation.scores
    if selected not in scores:
        raise ValidationError(f"mode {selected!r} is not a usable option on this trip")

    chosen, car = evaluation.metrics[selected], evaluation.metrics.get("car")
    solo = car if car and car.usable else chosen  # without a car route there is nothing to have saved
    # A ruled-out choice is not a comparable one, so it teaches nothing.
    overrode = selected != verdict.recommended_mode and selected not in verdict.blocked
    taught = learning.lesson(scores[selected], scores[verdict.recommended_mode]) if overrode else None
    before = users.get_preference(trip.user_id)
    store.record_selection(
        trip, taught, selected_mode=selected, recommended_mode=verdict.recommended_mode,
        distance_km=chosen.distance_km or 0.0, duration_min=chosen.duration_min, cost_inr=chosen.estimated_cost_inr,
        carbon_g=chosen.estimated_carbon_g,
        carbon_saved_vs_car_g=max(0.0, solo.estimated_carbon_g - chosen.estimated_carbon_g),
        cost_saved_vs_car_inr=max(0.0, solo.estimated_cost_inr - chosen.estimated_cost_inr),
        eco_score=reference.rate_card(trip.rate_card_id).modes[selected].eco_score,
        origin_name=body.origin_name, destination_name=body.destination_name, route_geometry=chosen.route_geometry,
    )
    preference = users.get_preference(trip.user_id)
    return schemas.SelectionResponse(
        trip_id=trip.trip_id, selected_mode=selected, recommended_mode=verdict.recommended_mode,
        weights_changed=preference != before, preference=preference,
    )


def explanation_facts(trip: Trip) -> dict:
    verdict, scores = trip.evaluation.verdict, trip.evaluation.scores
    facts = {
        "decision": verdict.decision, "current_mode": verdict.current_mode,
        "recommended_mode": verdict.recommended_mode, "score_advantage": None, "time_saved_min": None,
        "cost_saved_inr": None, "carbon_saved_g": None, "is_simulated": trip.surge is not None,
        "blocked": list(verdict.blocked),
        "limitations": [sentence(f"{mode_name(m)} is ruled out because of {c}.") for m, c in verdict.blocked.items()],
    }
    if verdict.gate_check:
        facts.update(score_advantage=verdict.gate_check.advantage, **verdict.deltas.model_dump())
    elif verdict.decision == "RECOMMEND":
        winner = verdict.recommended_mode
        if others := [s.penalty for mode, s in scores.items() if mode != winner and mode not in verdict.blocked]:
            facts["score_advantage"] = round(min(others) - scores[winner].penalty, 6)
    return facts


async def run_negotiation(trip: Trip) -> schemas.NegotiationResponse:
    evaluation = trip.evaluation
    modes = {k: m for k, m in evaluation.metrics.items()
             if m.available and k in evaluation.scores and k not in evaluation.verdict.blocked}
    if len(modes) < 2:
        raise DecisionFailureError("fewer than 2 usable modes -- nothing to negotiate over")
    transcript = await llm.negotiate(modes, evaluation, Conditions(aqi=trip.aqi, weather=trip.weather))
    return schemas.NegotiationResponse(**transcript.model_dump(), trip_id=trip.trip_id, verdict=evaluation.verdict)
