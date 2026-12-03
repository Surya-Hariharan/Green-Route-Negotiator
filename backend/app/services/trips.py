"""The trip lifecycle: baseline, selection, condition change, explanation, negotiation."""

import asyncio
import json
import uuid

from app import db, schemas
from app.core.adjust import apply_agent_adjustments, apply_carpool_discount, enrich
from app.core.models import PRESETS, TRACKED_MODES, Trip
from app.core.utility import best_of, compute_utility_scores, evaluate_switch
from app.errors import DecisionFailureError, ValidationError
from app.services import cooperation, llm, routing
from app.services.external import current_weather

SURGE_MULTIPLIER = 1.5
_LONG_TRIP_KM = 50.0
_ECO_SCORE = {"cycling": 100.0, "metro": 95.0, "bus": 90.0, "two_wheeler": 80.0, "car": 55.0}
_CARPOOL_ECO_SCORE = 75.0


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
    if min(weights.values()) < 0 or total <= 0:
        raise ValidationError("custom_weights must be non-negative and sum to a positive value")
    return {k: v / total for k, v in weights.items()}


async def _with_destination_weather(weather: dict | None, destination) -> dict | None:
    far = await current_weather(destination)
    if weather is None or far is None:
        return weather or far
    return {**weather, "dest_temp_c": far["temp_c"], "dest_description": far["description"],
            "is_raining": weather["is_raining"] or far["is_raining"]}


async def evaluate_baseline(body: schemas.BaselineRequest, user_id: str) -> schemas.BaselineResponse:
    custom = _check_baseline(body)
    origin, destination = (body.origin_lon, body.origin_lat), (body.dest_lon, body.dest_lat)
    preference = db.get_or_create_preference(user_id, body.stated_priority)
    weights = custom or preference.as_weights()

    # Weather for the origin is fetched alongside routing; long trips add one destination lookup.
    routes, weather = await asyncio.gather(routing.route_all_modes(origin, destination), current_weather(origin))
    raw = {mode: enrich(route) for mode, route in routes.items()}
    if (raw["car"].distance_km or 0) > _LONG_TRIP_KM:
        weather = await _with_destination_weather(weather, destination)

    adjusted, audit = apply_agent_adjustments(raw, aqi=body.aqi, weather=weather)
    carpool = body.willing_to_carpool and adjusted["car"].usable and cooperation.has_match(origin, destination)
    if carpool:
        adjusted = apply_carpool_discount(adjusted)
    scores, excluded = compute_utility_scores(list(adjusted.values()), weights)
    best = best_of(scores)
    trip = Trip(
        trip_id=str(uuid.uuid4()), user_id=user_id, origin=origin, destination=destination,
        current_mode=body.current_mode or best or TRACKED_MODES[0], best_mode=best, weights_used=weights,
        raw_metrics=raw, baseline_metrics=adjusted, baseline_utilities=scores, adjustments=audit,
        aqi=body.aqi, weather=weather, carpool_discount=bool(carpool),
    )
    db.save_trip(trip)
    return schemas.BaselineResponse(
        trip_id=trip.trip_id, current_mode=trip.current_mode, modes=list(adjusted.values()),
        raw_modes=list(raw.values()), adjustments=audit, weather=weather, aqi=body.aqi, utilities=scores,
        excluded=excluded, best_mode=best, preference=preference, weights_used=weights,
    )


def change_conditions(trip: Trip) -> schemas.ConditionChangeResponse:
    """Simulate a traffic surge on the stored car route and re-run the SWITCH/STAY gate."""
    raw = dict(trip.raw_metrics)
    car = raw.get("car")
    if car is None or not car.usable:
        raise DecisionFailureError("this trip has no usable car route to apply a traffic surge to")
    points = (car.route_geometry or {}).get("coordinates")
    raw["car"] = car.model_copy(update={
        "duration_min": car.duration_min * SURGE_MULTIPLIER,
        "traffic_segments": routing.segments(points, ("heavy", "mild")) if points else car.traffic_segments,
    })
    adjusted, audit = apply_agent_adjustments(raw, aqi=trip.aqi, weather=trip.weather)
    if trip.carpool_discount:
        adjusted = apply_carpool_discount(adjusted)
    scores, excluded = compute_utility_scores(list(adjusted.values()), trip.weights_used)
    decision = evaluate_switch(trip.current_mode, {k: m for k, m in adjusted.items() if m.available}, scores)
    trip = trip.model_copy(update={
        "surged": True, "post_change_metrics": adjusted, "post_change_utilities": scores,
        "decision": decision, "adjustments": audit,
    })
    db.save_trip(trip)
    return schemas.ConditionChangeResponse(
        trip_id=trip.trip_id,
        before=schemas.StateSnapshot(modes=list(trip.baseline_metrics.values()), utilities=trip.baseline_utilities),
        after=schemas.StateSnapshot(modes=list(adjusted.values()), utilities=scores, excluded=excluded),
        switch_decision=decision, traffic_disclosure=llm.TRAFFIC_DISCLOSURE,
        surge_experiment_timings={"api_call_seconds": 0.0, "surge_multiplier": SURGE_MULTIPLIER, "simulated": True},
    )


def record_selection(trip: Trip, body: schemas.SelectionRequest) -> schemas.SelectionResponse:
    """Log the journey, and learn from it when the user overrode the recommendation."""
    selected = body.selected_mode
    if selected not in TRACKED_MODES:
        raise ValidationError(f"selected_mode must be one of {TRACKED_MODES}, got {selected!r}")
    if trip.decision:
        recommended = trip.decision.recommended_mode or trip.decision.current_mode
    else:
        recommended = trip.best_mode or trip.current_mode
    scores = trip.post_change_utilities or trip.baseline_utilities
    for mode in (selected, recommended):
        if mode not in scores:
            raise ValidationError(f"mode {mode!r} has no usable utility score on this trip to learn from")

    chosen, car = trip.baseline_metrics.get(selected), trip.baseline_metrics.get("car")
    if chosen and car:
        shared = body.cooperation_used
        db.record_journey(
            trip_id=trip.trip_id, user_id=trip.user_id, selected_mode=selected,
            distance_km=chosen.distance_km or 0.0, carbon_g=chosen.estimated_carbon_g or 0.0,
            cost_inr=chosen.estimated_cost_inr or 0.0,
            carbon_saved_vs_car_g=max(0.0, (car.estimated_carbon_g or 0) - (chosen.estimated_carbon_g or 0)),
            cost_saved_vs_car_inr=max(0.0, (car.estimated_cost_inr or 0) - (chosen.estimated_cost_inr or 0)),
            cooperation_used=shared, origin_name=body.origin_name, destination_name=body.destination_name,
            duration_min=body.duration_min if body.duration_min is not None else chosen.duration_min,
            route_geometry=json.dumps(chosen.route_geometry) if chosen.route_geometry else None,
            eco_score=_CARPOOL_ECO_SCORE if shared and selected == "car" else _ECO_SCORE[selected],
        )

    learn = selected != recommended and selected != trip.selected_mode  # re-confirming must not stack
    if learn:
        def vector(mode: str) -> dict[str, float]:
            s = scores[mode]
            return {"time": s.norm_time, "cost": s.norm_cost, "carbon": s.norm_carbon}

        preference = db.learn_preference(trip.user_id, vector(selected), vector(recommended))
    else:
        preference = db.get_or_create_preference(trip.user_id)
    db.save_trip(trip.model_copy(update={"selected_mode": selected}))
    return schemas.SelectionResponse(
        trip_id=trip.trip_id, selected_mode=selected, recommended_mode=recommended,
        weights_changed=learn, preference=preference,
    )


def explanation_facts(trip: Trip) -> dict:
    facts = {
        "current_mode": trip.current_mode, "utility_advantage": None, "time_saved_min": None,
        "cost_saved_inr": None, "carbon_saved_g": None, "is_simulated": trip.surged, "limitations": [],
    }
    if decision := trip.decision:
        facts.update(decision=decision.decision, recommended_mode=decision.recommended_mode)
        if decision.gate_check:
            facts.update(utility_advantage=decision.gate_check.utility_gap, **decision.deltas.model_dump())
        return facts
    scores, best = trip.baseline_utilities, trip.best_mode
    if best not in scores:
        raise DecisionFailureError(f"trip {trip.trip_id!r} has no usable recommendation to explain yet")
    if others := [s.utility for mode, s in scores.items() if mode != best]:
        facts["utility_advantage"] = round(scores[best].utility - max(others), 6)
    return {**facts, "decision": "RECOMMEND", "recommended_mode": best}


async def run_negotiation(trip: Trip) -> schemas.NegotiationResponse:
    metrics = trip.post_change_metrics or trip.baseline_metrics
    scores = trip.post_change_utilities or trip.baseline_utilities
    modes = {k: m for k, m in metrics.items() if m.available and k in scores}
    if len(modes) < 2:
        raise DecisionFailureError("fewer than 2 usable modes -- nothing to negotiate over")
    winner = max(modes, key=lambda k: scores[k].utility)
    transcript = await llm.negotiate(modes, winner, trip.weather)
    return schemas.NegotiationResponse(**transcript.model_dump(), trip_id=trip.trip_id, computed_winner=winner)
