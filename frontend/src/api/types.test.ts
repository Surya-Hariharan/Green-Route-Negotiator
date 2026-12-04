import { describe, expect, it } from 'vitest';
import { AdjustmentsSchema, BaselineSchema, JourneySchema, SpeechStatusSchema } from './types';

const mode = {
  mode: 'car', distance_km: 2.3, duration_min: 9.8, estimated_cost_inr: 25.8, estimated_carbon_g: 365,
  available: true, routing_source: 'google-maps', route_geometry: { type: 'LineString', coordinates: [[76.9, 10.9]] },
};
const baseline = {
  trip_id: 't1', current_mode: 'car', modes: [mode], scores: {}, excluded: {}, departs_at: '2030-01-01T10:00:00Z',
  city: { id: 'c', name: 'C', currency: 'INR', covers_trip: true, rates_effective_from: '2026-01-01', rates_source: 's' },
  verdict: {
    scenario: 'baseline', decision: 'RECOMMEND', current_mode: 'car', recommended_mode: 'car', top_mode: 'car',
    reason: 'best score', blocked: {},
  },
  preference: { user_id: 'u', w_time: 0.45, w_cost: 0.3, w_carbon: 0.25, trip_count: 0 },
};

describe('API contract', () => {
  it('parses a baseline', () => {
    expect(BaselineSchema.parse(baseline).modes[0].mode).toBe('car');
  });

  it('accepts conditions-agent adjustments, which appear whenever it rains', () => {
    const proposal = { agent: 'conditions', mode: 'cycling', channel: 'duration_min', delta: 10, reason: 'rain' };
    const parsed = AdjustmentsSchema.parse({ agents_active: ['conditions'], proposals: [proposal], resolved: [] });
    expect(parsed.proposals[0].agent).toBe('conditions');
  });

  it('rejects a baseline with a missing number', () => {
    const { distance_km: _, ...broken } = mode;
    expect(BaselineSchema.safeParse({ ...baseline, modes: [broken] }).success).toBe(false);
  });

  it('defaults optional journey fields', () => {
    const journey = JourneySchema.parse({
      trip_id: 't', selected_mode: 'bus', distance_km: 1, carbon_g: 1, cost_inr: 1,
      carbon_saved_vs_car_g: 1, cost_saved_vs_car_inr: 1, cooperation_used: false,
    });
    expect(journey.route_geometry).toEqual([]);
  });

  it('parses a disabled speech status', () => {
    expect(SpeechStatusSchema.parse({ enabled: false, provider: null, voice_id: null }).enabled).toBe(false);
  });
});
