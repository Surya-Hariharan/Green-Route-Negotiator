"""Request and response bodies."""

from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.core.models import (
    OBJECTION_CATEGORIES,
    TRACKED_MODES,
    Assessment,
    City,
    ModeMetrics,
    Point,
    Score,
    UserPreference,
    Verdict,
)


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
    departs_at: AwareDatetime | None = None  # now, when not given


class CityContext(BaseModel):
    """Which city's figures were applied, and where they came from."""

    id: str
    name: str
    currency: str
    covers_trip: bool  # False: the origin is outside every known city and the default city's figures were used
    rates_effective_from: str
    rates_source: str


class BaselineResponse(BaseModel):
    trip_id: str
    city: CityContext
    departs_at: datetime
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


Seats = Field(default=1, ge=1, le=6)


class RideOfferRequest(BaseModel):
    mode: Literal["car", "two_wheeler"]
    origin_lon: float = Field(ge=-180, le=180)
    origin_lat: float = Field(ge=-90, le=90)
    origin_name: str = Field(min_length=1, max_length=300)
    dest_lon: float = Field(ge=-180, le=180)
    dest_lat: float = Field(ge=-90, le=90)
    destination_name: str = Field(min_length=1, max_length=300)
    departs_at: AwareDatetime
    window_min: int = Field(default=30, ge=5, le=120)  # how far from departs_at the driver will go
    seats: int = Seats


class Contact(BaseModel):
    email: str | None
    phone: str | None


class RequestState(BaseModel):
    id: str
    status: str


class IncomingRequest(RequestState):
    rider_name: str
    created_at: datetime
    contact: Contact | None  # only once accepted


class OfferView(BaseModel):
    id: str
    mode: str
    origin_name: str
    destination_name: str
    departs_at: datetime
    window_min: int
    seats: int
    seats_left: int
    status: str
    requests: list[IncomingRequest]


class OutgoingRequest(RequestState):
    trip_id: str | None
    driver_name: str
    mode: str
    origin_name: str
    destination_name: str
    departs_at: datetime
    contact: Contact | None


class RideRequestCreate(BaseModel):
    offer_id: str = Field(min_length=1, max_length=36)
    trip_id: str = Field(min_length=1, max_length=36)


class RideDecision(BaseModel):
    accept: bool


class RideMatch(BaseModel):
    offer_id: str
    driver_name: str
    driver_mode: str
    departs_at: datetime
    cooperation_type: str  # shared_ride | shared_first_leg
    compatibility_score: float
    origin_name: str
    destination_name: str
    pickup: Point  # rounded
    dropoff: Point  # rounded
    pickup_gap_m: int
    remaining_distance_m: int
    seats_left: int
    estimated_user_cost_saving_inr: float
    estimated_driver_cost_saving_inr: float
    estimated_carbon_saved_g: float
    request: RequestState | None
    is_demo: bool


class CooperationResponse(BaseModel):
    candidates: list[RideMatch]
    can_request: bool
    note: str


class SignUpRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=72)
    name: str = Field(default="", max_length=100)
    first_name: str = Field(default="", max_length=60)
    last_name: str = Field(default="", max_length=60)
    phone_code: str = Field(default="+91", max_length=8)
    phone_number: str = Field(default="", max_length=32)
    location: str = Field(default="", max_length=200)
    personality_tag: str = Field(default="", max_length=100)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    first_name: str | None = Field(default=None, max_length=60)
    last_name: str | None = Field(default=None, max_length=60)
    phone_code: str | None = Field(default=None, max_length=8)
    phone: str | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=200)
    personality_tag: str | None = Field(default=None, max_length=100)
    preferred_modes: list[Literal[TRACKED_MODES]] | None = Field(default=None, max_length=10)
    avatar_base64: str | None = Field(default=None, max_length=400_000)


class User(BaseModel):
    id: str
    email: str | None
    phone: str | None
    name: str
    first_name: str = ""
    last_name: str = ""
    phone_code: str = "+91"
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


class DemoTrip(BaseModel):
    origin: Place
    destination: Place


class Meta(BaseModel):
    """What a client needs to know about this deployment."""

    demo_mode: bool
    cities: list[City]
    default_city: str
    demo_trip: DemoTrip | None
    voice_input: bool
    server_speech: bool
    sign_in_providers: list[str]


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
