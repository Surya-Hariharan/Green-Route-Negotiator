/** Runtime-validated mirror of backend/app/schemas.py and core/models.py. */
import { z } from 'zod';

const str = z.string();
const num = z.number();
const bool = z.boolean();
const maybeNum = num.nullable();
const point = z.tuple([num, num]);

export const TravelModeSchema = z.enum(['car', 'two_wheeler', 'cycling', 'bus', 'metro', 'shared_car']);
export type TravelMode = z.infer<typeof TravelModeSchema>;
export const AgentSchema = z.enum(['speed', 'cost', 'carbon', 'conditions']);
export type Agent = z.infer<typeof AgentSchema>;

export const ModeMetricsSchema = z.object({
  mode: str,
  distance_km: maybeNum,
  duration_min: maybeNum,
  estimated_cost_inr: maybeNum,
  estimated_carbon_g: maybeNum,
  available: bool,
  routing_source: str,
  routing_disclosure: str.nullish(),
  route_geometry: z.object({ type: z.literal('LineString'), coordinates: z.array(point) }).nullish(),
  stops: z.array(point).nullish(),
  traffic_segments: z.array(z.object({ start_idx: num, end_idx: num, level: str })).nullish(),
});
export type ModeMetrics = z.infer<typeof ModeMetricsSchema>;

const ScoreSchema = z.object({ mode: str, time_units: num, cost_units: num, carbon_units: num, penalty: num });
const PreferenceSchema = z.object({ user_id: str, w_time: num, w_cost: num, w_carbon: num, trip_count: num });
export type Preference = z.infer<typeof PreferenceSchema>;

export const AdjustmentsSchema = z.object({
  agents_active: z.array(str),
  proposals: z.array(z.object({ agent: AgentSchema, mode: str, channel: str, delta: num, reason: str })),
  resolved: z.array(
    z.object({
      mode: str, channel: str, proposed_delta: num, applied_delta: num,
      was_clamped: bool, baseline_value: num, adjusted_value: num,
    }),
  ),
});
export type Adjustments = z.infer<typeof AdjustmentsSchema>;

export const VerdictSchema = z.object({
  scenario: z.enum(['baseline', 'surge']), decision: z.enum(['RECOMMEND', 'SWITCH', 'STAY']),
  current_mode: str, recommended_mode: str, top_mode: str, reason: str, blocked: z.record(str, str),
});
export type Verdict = z.infer<typeof VerdictSchema>;

const CityContextSchema = z.object({
  id: str, name: str, currency: str, covers_trip: bool, rates_effective_from: str, rates_source: str,
});

export const PlaceSchema = z.object({ label: str, lat: num, lon: num });
export const MetaSchema = z.object({
  demo_mode: bool,
  cities: z.array(z.object({ id: str, name: str, center: point, radius_km: num })),
  default_city: str,
  demo_trip: z.object({ origin: PlaceSchema, destination: PlaceSchema }).nullable(),
  sign_in_providers: z.array(str),
});
export type Meta = z.infer<typeof MetaSchema>;

export const BaselineSchema = z.object({
  trip_id: str,
  city: CityContextSchema,
  departs_at: str,
  current_mode: str,
  modes: z.array(ModeMetricsSchema),
  adjustments: AdjustmentsSchema.nullish(),
  weather: z.object({ temp_c: num, description: str, precip_mm: num, is_raining: bool }).nullish(),
  aqi: num.nullish(),
  scores: z.record(str, ScoreSchema),
  excluded: z.record(str, str),
  verdict: VerdictSchema,
  preference: PreferenceSchema,
});
export type Baseline = z.infer<typeof BaselineSchema>;

export const SelectionSchema = z.object({
  trip_id: str, selected_mode: str, recommended_mode: str, weights_changed: bool, preference: PreferenceSchema,
});

export type SelectionResult = z.infer<typeof SelectionSchema>;

export const SurgeSchema = z.object({
  trip_id: str,
  after: z.object({ modes: z.array(ModeMetricsSchema), scores: z.record(str, ScoreSchema) }),
  verdict: VerdictSchema,
  traffic_disclosure: str,
});
export type Surge = z.infer<typeof SurgeSchema>;
export const StoredTripSchema = z.object({ surge: SurgeSchema.nullable() });

const ArgumentSchema = z.object({
  agent: AgentSchema, round: num, mode_advocated: str, message: str, stance: z.enum(['concede', 'rebut']).nullish(),
});
export const NegotiationSchema = z.object({
  trip_id: str,
  round_1: z.array(ArgumentSchema),
  round_2: z.array(ArgumentSchema),
  coordinator: z.object({ winner: str, summary: str, provider: str }),
  verdict: VerdictSchema,
});
export type Negotiation = z.infer<typeof NegotiationSchema>;

export const ExplanationSchema = z.object({
  summary: str, reason: str, decision: z.enum(['SWITCH', 'STAY', 'RECOMMEND']), limitations: z.array(str),
});

export const RequestStateSchema = z.object({ id: str, status: str });
const RideMatchSchema = z.object({
  offer_id: str, driver_name: str, driver_mode: str, departs_at: str, cooperation_type: str, compatibility_score: num,
  origin_name: str, destination_name: str, pickup_gap_m: num, remaining_distance_m: num, seats_left: num,
  estimated_user_cost_saving_inr: num, estimated_carbon_saved_g: num, request: RequestStateSchema.nullable(),
  is_demo: bool,
});
export type RideMatch = z.infer<typeof RideMatchSchema>;
export const CooperationSchema = z.object({ candidates: z.array(RideMatchSchema), can_request: bool, note: str });
export type Cooperation = z.infer<typeof CooperationSchema>;

const ContactSchema = z.object({ email: str.nullable(), phone: str.nullable() });
export type Contact = z.infer<typeof ContactSchema>;
export const OfferSchema = z.object({
  id: str, mode: str, origin_name: str, destination_name: str, departs_at: str, window_min: num, seats: num,
  seats_left: num, status: str,
  requests: z.array(RequestStateSchema.extend({ rider_name: str, created_at: str, contact: ContactSchema.nullable() })),
});
export type OfferView = z.infer<typeof OfferSchema>;
export const OutgoingRequestSchema = RequestStateSchema.extend({
  trip_id: str.nullable(), driver_name: str, mode: str, origin_name: str, destination_name: str, departs_at: str,
  contact: ContactSchema.nullable(),
});
export type OutgoingRequest = z.infer<typeof OutgoingRequestSchema>;

export const ImpactSchema = z.object({
  total_trips: num, green_choices: num, carbon_saved_g: num, cost_saved_inr: num,
  vehicle_trips_prevented: num, trees_equivalent: num,
  recent_trajectory: z.array(z.object({ day: str, actual_carbon_kg: num, baseline_carbon_kg: num, saved_kg: num })),
});
export type Impact = z.infer<typeof ImpactSchema>;

const UserSchema = z.object({
  id: str, email: str.nullable(), phone: str.nullable(), name: str,
  first_name: str.default(''), last_name: str.default(''), phone_code: str.default('+91'),
  location: str, personality_tag: str,
  preferred_modes: z.array(str), avatar_url: str.nullish(), created_at: str.nullish(),
});
export const ProfileSchema = z.object({ user: UserSchema, impact: ImpactSchema });
export type Profile = z.infer<typeof ProfileSchema>;
export const TokenSchema = z.object({ access_token: str, user: UserSchema });

export const JourneySchema = z.object({
  trip_id: str, selected_mode: str, distance_km: num, carbon_g: num, cost_inr: num,
  carbon_saved_vs_car_g: num, cost_saved_vs_car_inr: num, cooperation_used: bool, created_at: str.nullish(),
  origin_name: str.nullish(), destination_name: str.nullish(), duration_min: maybeNum.optional(),
  route_geometry: z.array(z.array(num)).default([]), eco_score: num.default(85),
});
export type Journey = z.infer<typeof JourneySchema>;

export const SpeechStatusSchema = z.object({ enabled: bool, provider: str.nullable(), voice_id: str.nullable() });

export const OBJECTIONS = {
  why_switch: 'Why switch?',
  why_stay: 'Why stay?',
  what_changed: 'What changed?',
  is_traffic_real: 'Is traffic real?',
  are_emissions_exact: 'Are emissions exact?',
  why_this_mode: 'Why this mode?',
} as const;
export type Objection = keyof typeof OBJECTIONS;

export interface BaselineRequest {
  origin_lon: number; origin_lat: number; dest_lon: number; dest_lat: number;
  current_mode?: TravelMode; willing_to_carpool?: boolean; departs_at?: string;
}
export interface RideOfferRequest {
  mode: 'car' | 'two_wheeler';
  origin_lat: number; origin_lon: number; origin_name: string;
  dest_lat: number; dest_lon: number; destination_name: string;
  departs_at: string; window_min: number; seats: number;
}
export interface SelectionRequest {
  selected_mode: TravelMode;
  origin_name?: string; destination_name?: string;
}
export interface ProfileUpdate {
  name?: string;
  first_name?: string;
  last_name?: string;
  phone_code?: string;
  phone?: string;
  location?: string;
  personality_tag?: string;
  preferred_modes?: string[];
  avatar_base64?: string;
}
