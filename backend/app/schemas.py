"""Request and response bodies."""

from typing import Literal

from pydantic import BaseModel, Field

from app.core.models import OBJECTION_CATEGORIES, Assessment, ModeMetrics, Score, UserPreference, Verdict


class BaselineRequest(BaseModel):
    origin_lon: float = Field(ge=-180, le=180)
    origin_lat: float = Field(ge=-90, le=90)
    dest_lon: float = Field(ge=-180, le=180)
    dest_lat: float = Field(ge=-90, le=90)
    current_mode: str | None = None
    stated_priority: str | None = None  # for this trip; takes precedence over learned weights
    custom_weights: dict[str, float] | None = None  # this call only, normalized server-side
    aqi: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    willing_to_carpool: bool = True


class BaselineResponse(BaseModel):
    trip_id: str
    current_mode: str
    modes: list[ModeMetrics]
    raw_modes: list[ModeMetrics]
    adjustments: dict
    weather: dict | None
    aqi: float | None
    scores: dict[str, Score]
    assessments: list[Assessment]
    excluded: dict[str, str]
    verdict: Verdict
    preference: UserPreference
    weights_used: dict[str, float]


class SelectionRequest(BaseModel):
    selected_mode: str
    origin_name: str | None = Field(default=None, max_length=300)
    destination_name: str | None = Field(default=None, max_length=300)


class SelectionResponse(BaseModel):
    trip_id: str
    selected_mode: str
    recommended_mode: str
    weights_changed: bool
    preference: UserPreference


class StateSnapshot(BaseModel):
    modes: list[ModeMetrics]
    scores: dict[str, Score]
    assessments: list[Assessment]
    excluded: dict[str, str] = Field(default_factory=dict)


class ConditionChangeResponse(BaseModel):
    trip_id: str
    before: StateSnapshot
    after: StateSnapshot
    verdict: Verdict
    traffic_disclosure: str
    surge_factors: dict[str, float]  # riding-time multiplier per affected mode


class TripResponse(BaseModel):
    """A stored trip, so a client can restore its screen."""

    baseline: BaselineResponse
    surge: ConditionChangeResponse | None
    selected_mode: str | None


class AgentArgument(BaseModel):
    agent: str
    round: int
    mode_advocated: str
    message: str
    stance: str | None = None


class CoordinatorNarration(BaseModel):
    winner: str
    summary: str
    provider: str


class Transcript(BaseModel):
    round_1: list[AgentArgument]
    round_2: list[AgentArgument]
    coordinator: CoordinatorNarration


class NegotiationResponse(Transcript):
    trip_id: str
    verdict: Verdict


class ExplanationRequest(BaseModel):
    objection_category: Literal[OBJECTION_CATEGORIES] | None = None
    objection_text: str | None = Field(default=None, max_length=500)


class ExplanationResponse(BaseModel):
    summary: str
    reason: str
    decision: str
    limitations: list[str]
    confidence_note: str
    provider: str


class CooperationCandidate(BaseModel):
    commuter_id: str
    commuter_name: str
    commuter_mode: str
    commuter_origin: list[float]
    commuter_destination: list[float]
    compatibility_score: float
    cooperation_type: str
    meeting_point: list[float]
    meeting_point_label: str
    split_point: list[float] | None = None
    split_point_label: str | None = None
    relay_hub: list[float] | None = None
    relay_hub_label: str | None = None
    relay_last_mile_mode: str | None = None
    relay_last_mile_distance_m: int | None = None
    relay_last_mile_time_min: float | None = None
    estimated_detour_min: float
    estimated_walk_m: float
    estimated_user_cost_saving_inr: float
    estimated_commuter_cost_saving_inr: float
    estimated_carbon_saved_g: float
    vehicle_trips_prevented: int
    cooperation_narrative: str


class TravelerNegotiation(BaseModel):
    user_position: str
    commuter_position: str
    mediator_deal: str
    deal_reached: bool


class CooperationResponse(BaseModel):
    candidates: list[CooperationCandidate]
    negotiation: TravelerNegotiation | None = None


class SignUpRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=72)
    name: str = Field(min_length=1, max_length=100)
    location: str = Field(default="Chennai, TN", max_length=200)
    personality_tag: str = Field(default="Eco-Smart Daily Commuter", max_length=100)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=200)
    personality_tag: str | None = Field(default=None, max_length=100)
    preferred_modes: list[str] | None = Field(default=None, max_length=10)
    avatar_base64: str | None = Field(default=None, max_length=400_000)


class User(BaseModel):
    id: str
    email: str | None
    phone: str | None
    name: str
    location: str
    personality_tag: str
    preferred_modes: list[str]
    avatar_url: str | None = None
    created_at: str | None = None


class DailyEmission(BaseModel):
    day: str
    actual_carbon_kg: float
    baseline_carbon_kg: float
    saved_kg: float


class ImpactStats(BaseModel):
    total_trips: int = 0
    green_choices: int = 0
    carbon_saved_g: float = 0.0
    cost_saved_inr: float = 0.0
    vehicle_trips_prevented: int = 0
    trees_equivalent: int = 0
    recent_trajectory: list[DailyEmission] = Field(default_factory=list)


class Journey(BaseModel):
    trip_id: str
    selected_mode: str
    distance_km: float
    carbon_g: float
    cost_inr: float
    carbon_saved_vs_car_g: float
    cost_saved_vs_car_inr: float
    cooperation_used: bool
    created_at: str | None = None
    origin_name: str | None = None
    destination_name: str | None = None
    duration_min: float | None = None
    route_geometry: list[list[float]] = Field(default_factory=list)
    eco_score: float = 85.0


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: User


class AnonymousToken(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str


class ProfileResponse(BaseModel):
    user: User
    impact: ImpactStats


class SpeechStatusResponse(BaseModel):
    enabled: bool
    provider: str | None
    voice_id: str | None


class NarrateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)


class Transcription(BaseModel):
    transcript: str


class VoiceInterpretRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=1000)
    device_lon: float | None = Field(default=None, ge=-180, le=180)
    device_lat: float | None = Field(default=None, ge=-90, le=90)


class Place(BaseModel):
    label: str
    lon: float
    lat: float


class VoiceInterpretResponse(BaseModel):
    transcript: str
    origin: Place | None
    destination: Place | None
    destination_query: str | None
    stated_priority: str | None
    is_trip_request: bool
    clarification: str | None
    intent_provider: str


class VoiceNarrationRequest(BaseModel):
    trip_id: str
    destination_label: str | None = Field(default=None, max_length=300)
    spoken_priority: str | None = None


class VoiceNarrationResponse(BaseModel):
    script: str
    speech_url: str | None
    provider: str
