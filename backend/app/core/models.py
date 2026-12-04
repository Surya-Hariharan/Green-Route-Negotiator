"""Core data types. They double as API response models."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

TRACKED_MODES = ("car", "two_wheeler", "cycling", "bus", "metro", "shared_car")
AGENT_ROLES = ("speed", "cost", "carbon", "conditions")
OBJECTION_CATEGORIES = (
    "why_switch", "why_stay", "what_changed", "is_traffic_real",
    "are_emissions_exact", "why_this_mode", "unsupported_constraint",
)
PRESETS: dict[str, tuple[float, float, float]] = {  # (time, cost, carbon)
    "speed": (0.7, 0.2, 0.1),
    "cost": (0.2, 0.7, 0.1),
    "carbon": (0.1, 0.2, 0.7),
    "balanced": (0.45, 0.3, 0.25),
}
Point = tuple[float, float]  # (lon, lat)


def mode_name(mode: str | None) -> str:
    return "two-wheeler" if mode == "two_wheeler" else str(mode).replace("_", " ")


def sentence(text: str) -> str:
    return text[:1].upper() + text[1:]


class ModeRate(BaseModel):
    co2_g_per_km: float
    cost_inr_per_km: float | None = None  # None: the mode burns fuel and the card's fuel price applies
    park_min: float = 0.0
    wait_min: float = 0.0
    eco_score: float


class RateCard(BaseModel):
    """A city's real-world figures from a given date. Stored as reference data, never written into code."""

    id: int
    city_id: str
    effective_from: date
    source: str
    fuel_price_inr_per_l: float
    fuel_co2_g_per_l: float
    walk_kmh: float
    walk_detour: float  # streets are longer than the straight line
    unknown_stop_walk_km: float
    cycling_kmh: float
    share_pickup_min: float
    share_fare_saving_inr_per_km: float
    share_co2_saving_g_per_km: float
    share_driver_saving_inr_per_km: float
    modes: dict[str, ModeRate]

    def cost_per_km(self, mode: str) -> float:
        rate = self.modes[mode]
        if rate.cost_inr_per_km is not None:
            return rate.cost_inr_per_km
        # mileage implied by the carbon factor
        return round(self.fuel_price_inr_per_l / (self.fuel_co2_g_per_l / rate.co2_g_per_km), 3)


class City(BaseModel):
    id: str
    name: str
    country_code: str
    currency: str
    center: Point
    radius_km: float


class Leg(BaseModel):
    kind: Literal["walk", "wait", "ride", "park"]
    minutes: float
    distance_km: float | None = None


class RouteMetrics(BaseModel):
    mode: str
    distance_km: float | None = None
    duration_min: float | None = None  # in the vehicle only
    legs: list[Leg] | None = None
    geometry: dict | None = None
    source: str = "unavailable"
    stops: list[Point] | None = None
    traffic_segments: list[dict] | None = None


class ModeMetrics(BaseModel):
    mode: str
    distance_km: float | None
    duration_min: float | None  # door to door
    estimated_cost_inr: float | None
    estimated_carbon_g: float | None
    available: bool
    routing_source: str
    routing_disclosure: str | None = None
    route_geometry: dict | None = None
    stops: list[Point] | None = None
    traffic_segments: list[dict] | None = None
    legs: list[Leg] | None = None

    @property
    def usable(self) -> bool:
        return self.available and None not in (self.duration_min, self.estimated_cost_inr, self.estimated_carbon_g)


class Score(BaseModel):
    """Each figure in reference units, and their weighted sum. Lower is better."""

    mode: str
    time_units: float
    cost_units: float
    carbon_units: float
    exposure_units: float = 0.0  # from the Conditions agent; not scaled by the user's weights
    penalty: float


class DecisionDelta(BaseModel):
    time_saved_min: float
    cost_saved_inr: float
    carbon_saved_g: float


class GateCheck(DecisionDelta):
    advantage: float  # how much lower the winner's penalty is than the current mode's
    absolute_gate_passed: bool


class Conditions(BaseModel):
    """What is going on outside, as far as it is known."""

    aqi: float | None = None
    weather: dict | None = None


class Assessment(BaseModel):
    """One specialist's finding for a scenario."""

    agent: str
    advocates: str  # always a mode that has not been ruled out
    values: dict[str, float]  # the figure this agent judges, per mode; lower is better
    blocks: dict[str, str] = Field(default_factory=dict)  # mode -> cause


class Verdict(BaseModel):
    """The one answer for a scenario. Only core.coordinator creates it; everything else reads it."""

    scenario: Literal["baseline", "surge"]
    decision: Literal["RECOMMEND", "SWITCH", "STAY"]
    current_mode: str
    recommended_mode: str  # always a scored mode; on STAY it is the current one
    top_mode: str  # lowest penalty, which the switch gates may overrule
    reason: str
    blocked: dict[str, str] = Field(default_factory=dict)  # ruled out by conditions: mode -> cause
    deltas: DecisionDelta | None = None
    gate_check: GateCheck | None = None


class Evaluation(BaseModel):
    """A scenario's figures together with the verdict reached on them."""

    verdict: Verdict
    metrics: dict[str, ModeMetrics]
    scores: dict[str, Score]
    assessments: list[Assessment]
    excluded: dict[str, str] = Field(default_factory=dict)


class UserPreference(BaseModel):
    user_id: str
    w_time: float
    w_cost: float
    w_carbon: float
    trip_count: int

    def as_weights(self) -> dict[str, float]:
        return {"time": self.w_time, "cost": self.w_cost, "carbon": self.w_carbon}


class Trip(BaseModel):
    trip_id: str
    user_id: str
    city_id: str = ""
    rate_card_id: int = 0
    departs_at: datetime | None = None
    origin: Point
    destination: Point
    current_mode: str
    weights_used: dict[str, float]
    raw_metrics: dict[str, ModeMetrics]
    baseline: Evaluation
    surge: Evaluation | None = None
    adjustments: dict = Field(default_factory=dict)
    aqi: float | None = None
    weather: dict | None = None
    shared_ride: bool = False  # an offered ride covers the journey, so the shared car is an option
    selected_mode: str | None = None

    @property
    def evaluation(self) -> Evaluation:
        """The scenario in force: the surge once applied, otherwise the baseline."""
        return self.surge or self.baseline
