"""Trips, their evaluations, and what the traveller chose."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas
from app.core.models import Evaluation, ModeMetrics, Trip
from app.db import users
from app.db.session import session
from app.db.tables import EvaluationRow, RideRequestRow, SelectionRow, TripModeRow, TripRow
from app.errors import TripNotFoundError

GRAMS_CO2_PER_TREE_YEAR = 21_000  # a mature tree's yearly uptake, used only for the "trees" illustration
_COLUMNS = {"duration_min": "duration_min", "distance_km": "distance_km", "estimated_cost_inr": "cost_inr",
            "estimated_carbon_g": "carbon_g", "available": "available", "routing_source": "routing_source"}


def _mode_row(trip_id: str, position: int, m: ModeMetrics) -> TripModeRow:
    data = m.model_dump(mode="json")
    mode = data.pop("mode")
    columns = {column: data.pop(field) for field, column in _COLUMNS.items()}
    return TripModeRow(trip_id=trip_id, mode=mode, position=position, details=data, **columns)


def _mode_metrics(row: TripModeRow) -> ModeMetrics:
    return ModeMetrics(mode=row.mode, **row.details,
                       **{field: getattr(row, column) for field, column in _COLUMNS.items()})


def _evaluation_row(trip_id: str, evaluation: Evaluation) -> EvaluationRow:
    verdict = evaluation.verdict
    return EvaluationRow(trip_id=trip_id, scenario=verdict.scenario, decision=verdict.decision,
                         recommended_mode=verdict.recommended_mode, snapshot=evaluation.model_dump(mode="json"))


def create(trip: Trip) -> None:
    with session() as s:
        users.ensure_user(s, trip.user_id)
        s.add(TripRow(
            id=trip.trip_id, user_id=trip.user_id, city_id=trip.city_id, rate_card_id=trip.rate_card_id,
            origin_lon=trip.origin[0], origin_lat=trip.origin[1], dest_lon=trip.destination[0],
            dest_lat=trip.destination[1], departs_at=trip.departs_at, current_mode=trip.current_mode,
            w_time=trip.weights_used["time"], w_cost=trip.weights_used["cost"], w_carbon=trip.weights_used["carbon"],
            aqi=trip.aqi, weather=trip.weather, adjustments=trip.adjustments, shared_ride=trip.shared_ride,
        ))
        s.flush()
        s.add_all(_mode_row(trip.trip_id, i, m) for i, m in enumerate(trip.raw_metrics.values()))
        s.add(_evaluation_row(trip.trip_id, trip.baseline))
        s.commit()


def save_surge(trip_id: str, evaluation: Evaluation) -> None:
    with session() as s:
        s.merge(_evaluation_row(trip_id, evaluation))
        s.get(TripRow, trip_id).updated_at = datetime.now(UTC)
        s.commit()


def get(trip_id: str) -> Trip:
    with session() as s:
        row = s.get(TripRow, trip_id)
        if row is None:
            raise TripNotFoundError(f"unknown trip_id {trip_id!r}")
        modes = s.scalars(select(TripModeRow).where(TripModeRow.trip_id == trip_id).order_by(TripModeRow.position))
        evaluations = {
            e.scenario: Evaluation.model_validate(e.snapshot)
            for e in s.scalars(select(EvaluationRow).where(EvaluationRow.trip_id == trip_id))
        }
        selection = s.get(SelectionRow, trip_id)
        return Trip(
            trip_id=row.id, user_id=row.user_id, city_id=row.city_id, rate_card_id=row.rate_card_id,
            departs_at=row.departs_at, origin=(row.origin_lon, row.origin_lat),
            destination=(row.dest_lon, row.dest_lat), current_mode=row.current_mode,
            weights_used={"time": row.w_time, "cost": row.w_cost, "carbon": row.w_carbon},
            raw_metrics={m.mode: _mode_metrics(m) for m in modes}, baseline=evaluations["baseline"],
            surge=evaluations.get("surge"), adjustments=row.adjustments, aqi=row.aqi, weather=row.weather,
            shared_ride=row.shared_ride, selected_mode=selection.selected_mode if selection else None,
        )


def record_selection(trip: Trip, lesson: dict[str, float] | None, **figures) -> None:
    """The choice and what it taught are written together."""
    with session() as s:
        row = s.get(SelectionRow, trip.trip_id)
        if row is None:
            s.add(SelectionRow(trip_id=trip.trip_id, **figures))
        else:
            for key, value in figures.items():
                setattr(row, key, value)
        users.set_lesson(s, trip.trip_id, trip.user_id, lesson)
        s.get(TripRow, trip.trip_id).updated_at = datetime.now(UTC)
        s.commit()


# --- history and impact ------------------------------------------------------------------------

def _accepted_trips(s: Session, user_id: str) -> set[str]:
    """Trips on which a driver actually accepted this user."""
    return set(s.scalars(select(RideRequestRow.trip_id).where(
        RideRequestRow.rider_id == user_id, RideRequestRow.status == "accepted", RideRequestRow.trip_id.is_not(None))))


def _history(user_id: str, limit: int | None = None) -> list[tuple[SelectionRow, bool]]:
    query = (select(SelectionRow).join(TripRow, TripRow.id == SelectionRow.trip_id)
             .where(TripRow.user_id == user_id).order_by(SelectionRow.created_at.desc()).limit(limit))
    with session() as s:
        shared = _accepted_trips(s, user_id)
        return [(row, row.selected_mode == "shared_car" and row.trip_id in shared) for row in s.scalars(query)]


def history(user_id: str, limit: int = 20) -> list[schemas.Journey]:
    return [
        schemas.Journey(
            trip_id=r.trip_id, selected_mode=r.selected_mode, distance_km=r.distance_km, carbon_g=r.carbon_g,
            cost_inr=r.cost_inr, carbon_saved_vs_car_g=r.carbon_saved_vs_car_g,
            cost_saved_vs_car_inr=r.cost_saved_vs_car_inr, cooperation_used=shared,
            created_at=r.created_at.isoformat().replace("+00:00", "Z"), origin_name=r.origin_name,
            destination_name=r.destination_name, duration_min=r.duration_min,
            route_geometry=(r.route_geometry or {}).get("coordinates", []), eco_score=r.eco_score,
        )
        for r, shared in _history(user_id, limit)
    ]


def impact(user_id: str) -> schemas.ImpactStats:
    rows = _history(user_id)
    if not rows:
        return schemas.ImpactStats()
    carbon_saved = sum(r.carbon_saved_vs_car_g for r, _ in rows)
    today = datetime.now(UTC).date()
    trajectory = []
    for day in (today - timedelta(days=n) for n in range(6, -1, -1)):
        todays = [r for r, _ in rows if r.created_at.date() == day]
        actual = sum(r.carbon_g for r in todays) / 1000
        saved = sum(r.carbon_saved_vs_car_g for r in todays) / 1000
        trajectory.append(schemas.DailyEmission(
            day=day.strftime("%a"), actual_carbon_kg=round(actual, 2),
            baseline_carbon_kg=round(actual + saved, 2), saved_kg=round(saved, 2),
        ))
    return schemas.ImpactStats(
        total_trips=len(rows),
        green_choices=sum(r.selected_mode != "car" for r, _ in rows),
        carbon_saved_g=round(carbon_saved, 1),
        cost_saved_inr=round(sum(r.cost_saved_vs_car_inr for r, _ in rows), 1),
        vehicle_trips_prevented=sum(shared for _, shared in rows),
        trees_equivalent=int(carbon_saved / GRAMS_CO2_PER_TREE_YEAR),
        recent_trajectory=trajectory,
    )
