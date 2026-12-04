/** Mirrors backend/app/schemas.py. */
export type TravelMode = 'car' | 'two_wheeler' | 'cycling' | 'bus' | 'metro' | 'shared_car';
export type Agent = 'speed' | 'cost' | 'carbon' | 'conditions';
export type Priority = 'speed' | 'cost' | 'carbon' | 'balanced';
export interface Weights {
  time: number;
  cost: number;
  carbon: number;
}

export const OBJECTIONS = {
  why_switch: 'Why switch?',
  why_stay: 'Why stay?',
  what_changed: 'What changed?',
  is_traffic_real: 'Is traffic real?',
  are_emissions_exact: 'Are emissions exact?',
  why_this_mode: 'Why this mode?',
} as const;
export type Objection = keyof typeof OBJECTIONS;

export interface ModeMetrics {
  mode: TravelMode;
  distance_km: number | null;
  duration_min: number | null;
  estimated_cost_inr: number | null;
  estimated_carbon_g: number | null;
  available: boolean;
  route_geometry?: { type: 'LineString'; coordinates: [number, number][] } | null;
}

export interface Preference {
  user_id: string;
  w_time: number;
  w_cost: number;
  w_carbon: number;
  trip_count: number;
}
export interface LearnedPreference extends Preference {
  has_learned: boolean;
}

export interface BaselineRequest {
  origin_lon: number;
  origin_lat: number;
  dest_lon: number;
  dest_lat: number;
  current_mode?: TravelMode;
  stated_priority?: Priority;
  custom_weights?: Weights;
}
export interface Verdict {
  scenario: 'baseline' | 'surge';
  decision: 'RECOMMEND' | 'SWITCH' | 'STAY';
  current_mode: TravelMode;
  recommended_mode: TravelMode;
  top_mode: TravelMode;
  reason: string;
  blocked: Partial<Record<TravelMode, string>>;
}
export interface CityContext {
  name: string;
  covers_trip: boolean;
}
export interface Baseline {
  trip_id: string;
  city: CityContext;
  current_mode: TravelMode;
  modes: ModeMetrics[];
  scores: Partial<Record<TravelMode, { penalty: number }>>;
  verdict: Verdict;
}

export interface Selection {
  weights_changed: boolean;
  preference: Preference;
}

export interface Surge {
  before: { modes: ModeMetrics[] };
  after: { modes: ModeMetrics[]; scores: Baseline['scores'] };
  verdict: Verdict;
  traffic_disclosure: string;
}

export interface AgentArgument {
  agent: Agent;
  mode_advocated: TravelMode;
  message: string;
  stance?: 'concede' | 'rebut' | null;
}
export interface Negotiation {
  round_1: AgentArgument[];
  round_2: AgentArgument[];
  coordinator: { winner: TravelMode; summary: string; provider: string };
  verdict: Verdict;
}

export interface Explanation {
  summary: string;
  limitations: string[];
}

export interface Place {
  label: string;
  lon: number;
  lat: number;
}
export interface Interpretation {
  origin: Place | null;
  destination: Place | null;
  stated_priority: Priority | null;
  clarification: string | null;
}
export interface Narration {
  script: string;
  speech_url: string | null;
}

export interface User {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  created_at: string | null;
}
export interface Token {
  access_token: string;
  user: User;
}

export interface Meta {
  demo_mode: boolean;
  cities: { id: string; name: string; center: [number, number] }[];
  default_city: string;
  demo_trip: { origin: Place; destination: Place } | null;
}

export interface RequestState {
  id: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
}
export interface RideMatch {
  offer_id: string;
  driver_name: string;
  driver_mode: TravelMode;
  departs_at: string;
  origin_name: string;
  destination_name: string;
  pickup_gap_m: number;
  seats_left: number;
  estimated_user_cost_saving_inr: number;
  estimated_carbon_saved_g: number;
  request: RequestState | null;
  is_demo: boolean;
}
export interface Cooperation {
  candidates: RideMatch[];
  can_request: boolean;
  note: string;
}
export interface Contact {
  email: string | null;
  phone: string | null;
}
export interface OfferView {
  id: string;
  origin_name: string;
  destination_name: string;
  departs_at: string;
  seats: number;
  seats_left: number;
  status: 'open' | 'cancelled';
  requests: (RequestState & { rider_name: string; contact: Contact | null })[];
}
export interface OutgoingRequest extends RequestState {
  driver_name: string;
  origin_name: string;
  destination_name: string;
  departs_at: string;
  contact: Contact | null;
}
export interface RideOfferRequest {
  mode: 'car' | 'two_wheeler';
  origin_lat: number;
  origin_lon: number;
  origin_name: string;
  dest_lat: number;
  dest_lon: number;
  destination_name: string;
  departs_at: string;
  window_min: number;
  seats: number;
}
