"""Core data types. They double as API response models."""

from pydantic import BaseModel, Field

TRACKED_MODES = ("car", "two_wheeler", "cycling", "bus", "metro")
AGENT_ROLES = ("speed", "cost", "carbon", "weather")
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


class RouteMetrics(BaseModel):
    mode: str
    distance_km: float | None = None
    duration_min: float | None = None
    geometry: dict | None = None
    source: str = "unavailable"
    stops: list[Point] | None = None
    traffic_segments: list[dict] | None = None


class ModeMetrics(BaseModel):
    mode: str
    distance_km: float | None
    duration_min: float | None
    estimated_cost_inr: float | None
    estimated_carbon_g: float | None
    available: bool
    routing_source: str
    routing_disclosure: str | None = None
    route_geometry: dict | None = None
    stops: list[Point] | None = None
    traffic_segments: list[dict] | None = None

    @property
    def usable(self) -> bool:
        return self.available and None not in (self.duration_min, self.estimated_cost_inr, self.estimated_carbon_g)


class UtilityScore(BaseModel):
    mode: str
    norm_time: float
    norm_cost: float
    norm_carbon: float
    utility: float


class DecisionDelta(BaseModel):
    time_saved_min: float
    cost_saved_inr: float
    carbon_saved_g: float


class GateCheck(DecisionDelta):
    utility_gap: float
    absolute_gate_passed: bool


class Decision(BaseModel):
    decision: str  # SWITCH | STAY
    current_mode: str
    recommended_mode: str | None = None
    deltas: DecisionDelta | None = None
    gate_check: GateCheck | None = None
    reason: str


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
    origin: Point
    destination: Point
    current_mode: str
    best_mode: str | None
    weights_used: dict[str, float]
    raw_metrics: dict[str, ModeMetrics]
    baseline_metrics: dict[str, ModeMetrics]
    baseline_utilities: dict[str, UtilityScore]
    adjustments: dict = Field(default_factory=dict)
    aqi: float | None = None
    weather: dict | None = None
    carpool_discount: bool = False
    surged: bool = False
    post_change_metrics: dict[str, ModeMetrics] | None = None
    post_change_utilities: dict[str, UtilityScore] | None = None
    decision: Decision | None = None
    selected_mode: str | None = None
