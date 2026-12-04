/** State of the trip on screen. Every response is checked against the trip it was requested for. */
import { useEffect, useRef, useState } from 'react';
import { api, messageOf } from '../api/client';
import type { Baseline, BaselineRequest, Explanation, Negotiation, Objection, Place, Selection, Surge, TravelMode } from '../api/types';
import { useSession } from '../providers/SessionProvider';
import { useMeta } from '../lib/meta';
import { between } from '../lib/travel';
import type { VoiceTrip } from '../voice/useVoiceTripFlow';

export interface TripParams extends VoiceTrip {
  /** How the trip was planned, so re-planning keeps the same priorities. */
  options?: Partial<BaselineRequest>;
}

interface Results {
  surge?: Surge;
  explanation?: Explanation;
  negotiation?: Negotiation;
  selection?: Selection;
}
type Task = keyof Results | 'plan';

interface State {
  trip?: TripParams;
  selected: TravelMode;
  results: Results;
  busy: Partial<Record<Task, boolean>>;
  error: string | null;
}

const fresh = (trip?: TripParams, selected?: TravelMode): State => ({
  trip,
  selected: selected ?? trip?.baseline.verdict.recommended_mode ?? 'car',
  results: {},
  busy: {},
  error: null,
});

export function useTrip(incoming: TripParams | undefined) {
  const { ready } = useSession();
  const demo = useMeta()?.demo_trip;
  const [state, setState] = useState<State>(() => fresh(incoming));
  const current = useRef<string | undefined>(incoming?.baseline.trip_id);
  const planning = useRef(0);
  const tripId = state.trip?.baseline.trip_id;

  function show(trip: TripParams, selected?: TravelMode) {
    current.current = trip.baseline.trip_id;
    setState(fresh(trip, selected));
  }

  async function run<K extends keyof Results>(task: K, call: (id: string) => Promise<NonNullable<Results[K]>>) {
    const id = current.current;
    if (!id) return;
    const apply = (change: (s: State) => State) => current.current === id && setState(change);
    apply((s) => ({ ...s, error: null, busy: { ...s.busy, [task]: true } }));
    try {
      const result = await call(id);
      apply((s) => ({ ...s, results: { ...s.results, [task]: result } }));
    } catch (failure) {
      apply((s) => ({ ...s, error: messageOf(failure) }));
    } finally {
      apply((s) => ({ ...s, busy: { ...s.busy, [task]: false } }));
    }
  }

  /** Labels and routes change together, and only once the new trip exists. */
  async function plan(origin: Place, destination: Place, mode?: TravelMode) {
    if (!ready) return;
    const ticket = ++planning.current;
    const options = state.trip?.options ?? {};
    setState((s) => ({ ...s, error: null, busy: { ...s.busy, plan: true } }));
    try {
      const baseline: Baseline = await api.baseline({
        ...options,
        ...between(origin, destination),
        current_mode: mode ?? state.selected,
      });
      if (ticket === planning.current) show({ baseline, origin, destination, options }, mode);
    } catch (failure) {
      if (ticket === planning.current) setState((s) => ({ ...s, error: messageOf(failure), busy: { ...s.busy, plan: false } }));
    }
  }

  useEffect(() => {
    if (incoming && incoming.baseline.trip_id !== current.current) {
      planning.current += 1;
      show(incoming);
    }
  }, [incoming]);

  const planDemo = () => demo && void plan(demo.origin, demo.destination, 'car');
  // In demo mode an empty workspace opens on the demo trip.
  useEffect(() => {
    if (!state.trip && ready) planDemo();
  }, [ready, demo]);

  const explain = (objection?: Objection) => run('explanation', (id) => api.explanation(id, objection));
  useEffect(() => {
    if (tripId) void explain();
  }, [tripId]);

  return {
    ...state,
    ready,
    plan,
    select: (mode: TravelMode) => setState((s) => ({ ...s, selected: mode })),
    hasDemo: Boolean(demo),
    retry: planDemo,
    explain,
    surge: () =>
      run('surge', async (id) => {
        const result = await api.surge(id);
        setTimeout(() => current.current === id && void explain(), 0);
        return result;
      }),
    negotiate: () => run('negotiation', api.negotiation),
    confirm: () => run('selection', (id) => api.select(id, state.selected)),
  };
}
export type TripState = ReturnType<typeof useTrip>;
