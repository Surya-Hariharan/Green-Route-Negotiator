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

export const BaselineSchema = z.object({
  trip_id: str,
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

const CandidateSchema = z.object({
  commuter_id: str, commuter_name: str, compatibility_score: num, cooperation_type: str,
  estimated_user_cost_saving_inr: num, estimated_carbon_saved_g: num, cooperation_narrative: str,
});
export const CooperationSchema = z.object({
  candidates: z.array(CandidateSchema),
  negotiation: z.object({ user_position: str, commuter_position: str, mediator_deal: str }).nullable(),
});
export type Cooperation = z.infer<typeof CooperationSchema>;

export const ImpactSchema = z.object({
  total_trips: num, green_choices: num, carbon_saved_g: num, cost_saved_inr: num,
  vehicle_trips_prevented: num, trees_equivalent: num,
  recent_trajectory: z.array(z.object({ day: str, actual_carbon_kg: num, baseline_carbon_kg: num, saved_kg: num })),
});
export type Impact = z.infer<typeof ImpactSchema>;

const UserSchema = z.object({
  id: str, email: str.nullable(), phone: str.nullable(), name: str, location: str, personality_tag: str,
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
  user_id: string; current_mode?: TravelMode; willing_to_carpool?: boolean;
}
export interface SelectionRequest {
  selected_mode: TravelMode;
  origin_name?: string; destination_name?: string;
}
export interface ProfileUpdate {
  name?: string; location?: string; personality_tag?: string; preferred_modes?: string[]; avatar_base64?: string;
}
