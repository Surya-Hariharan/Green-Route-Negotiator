import { lazy, Suspense, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { api } from '@/api/client';
import type { Baseline, Objection, TravelMode } from '@/api/types';
import { ErrorNote, Loading } from '@/components/Primitives';
import { DateTimePicker } from '@/components/DateTimePicker';
import { LocationInput } from '@/components/map/LocationInput';
import { cn } from '@/lib/modes';
import type { LocationPoint } from '@/lib/places';
import { Adjustments, NegotiationFeed } from './AgentPanels';
import { Cooperation } from './Cooperation';
import { Choice, Comparison, Explanation, SurgeResult } from './TripSections';

const MapView = lazy(() => import('@/components/map/MapView').then((m) => ({ default: m.MapView })));

/** Everything about the current trip travels in router state, so it survives a refresh. */
export interface TripState {
  baseline?: Baseline;
  origin?: LocationPoint | null;
  destination?: LocationPoint | null;
  willingToCarpool?: boolean;
}

/** All server data for one trip. Keys include the trip id, so one trip can never show another's results. */
function useTrip(id: string | undefined, baseline: Baseline | undefined, wantsCarpool: boolean, objection?: Objection) {
  const queryClient = useQueryClient();
  const surge = useMutation({ mutationFn: () => api.surge(id!) });
  const stored = useQuery({ queryKey: ['trip', id], queryFn: () => api.stored(id!), enabled: Boolean(id), retry: false, refetchOnMount: 'always' });
  const selection = useMutation({
    mutationFn: (body: Parameters<typeof api.select>[1]) => api.select(id!, body),
    onSuccess: () => ['me', 'history', 'impact'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] })),
  });
  const latest = surge.data ?? stored.data?.surge;
  const surged = id && latest?.trip_id === id ? latest : undefined;
  const selected = id && selection.data?.trip_id === id ? selection.data : undefined;
  const once = { staleTime: Infinity, retry: false } as const;
  const explanation = useQuery({
    queryKey: ['explanation', id, Boolean(surged), objection ?? 'initial'],
    queryFn: () => api.explanation(id!, objection),
    enabled: Boolean(baseline),
    ...once,
  });
  const usable = baseline?.modes.filter((m) => m.available).length ?? 0;
  const negotiation = useQuery({
    queryKey: ['negotiation', id, Boolean(surged)],
    queryFn: () => api.negotiation(id!),
    enabled: usable >= 2,
    ...once,
  });
  const cooperation = useQuery({
    queryKey: ['cooperation', id],
    queryFn: () => api.cooperation(id!),
    enabled: Boolean(id) && wantsCarpool,
    ...once,
  });
  return { surge, surged, selection, selected, explanation, negotiation, cooperation, usable };
}

export function TripPage() {
  const state = (useLocation().state ?? {}) as TripState;
  const { baseline, willingToCarpool = true } = state;
  const navigate = useNavigate();
  const [origin, setOrigin] = useState(state.origin ?? null);
  const [destination, setDestination] = useState(state.destination ?? null);
  const [selected, setSelected] = useState<TravelMode>((baseline?.current_mode as TravelMode) ?? 'car');
  const [objection, setObjection] = useState<Objection>();
  const [leaving, setLeaving] = useState(''); // empty: now
  const [mobileTab, setMobileTab] = useState<'planner' | 'map' | 'agents'>('planner');

  const plan = useMutation({
    mutationFn: (mode: TravelMode) =>
      api.baseline({
        origin_lon: origin!.lon,
        origin_lat: origin!.lat,
        dest_lon: destination!.lon,
        dest_lat: destination!.lat,
        current_mode: mode,
        willing_to_carpool: willingToCarpool,
        departs_at: leaving ? new Date(leaving).toISOString() : undefined,
      }),
    onSuccess: (data) => {
      trip.surge.reset();
      trip.selection.reset();
      setObjection(undefined);
      const next: TripState = { baseline: data, origin, destination, willingToCarpool };
      navigate(`/trip/${data.trip_id}`, { state: next, replace: true });
    },
  });

  const trip = useTrip(baseline?.trip_id, baseline, willingToCarpool && (selected === 'car' || selected === 'shared_car'), objection);
  const { surge, surged, selection } = trip;

  const modes = surged?.after.modes ?? baseline?.modes ?? [];
  const verdict = surged?.verdict ?? baseline?.verdict;
  const highlighted = surged && surged.verdict.decision !== 'STAY' ? surged.verdict.recommended_mode : selected;
  const busy = plan.isPending || surge.isPending;

  function pickMode(mode: TravelMode) {
    setSelected(mode);
    selection.reset();
    if (baseline && origin && destination && mode !== baseline.current_mode) plan.mutate(mode);
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col gap-2.5 px-4 pb-3 pt-1 sm:px-6 lg:px-8">
      <div className="flex shrink-0 gap-1.5 rounded-[12px] border border-white/12 bg-black/40 p-1 lg:hidden">
        {([['planner', 'Plan & Compare'], ['map', 'Route Map'], ['agents', 'Agent Debate']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMobileTab(key)}
            className={cn(
              'flex-1 cursor-pointer rounded-[8px] py-1.5 text-xs font-semibold transition-colors',
              mobileTab === key ? 'bg-[#4D7C3E] text-white' : 'text-white/65 hover:text-white',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        <aside
          aria-label="Trip planner and decision"
          className={cn(
            'dark-glass-pane flex h-full min-h-0 flex-col gap-3.5 overflow-y-auto rounded-[20px] p-4 lg:col-span-4',
            mobileTab === 'planner' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <section className="flex shrink-0 flex-col gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">Route Planner</span>
            {([['From', origin, setOrigin], ['To', destination, setDestination]] as const).map(([label, value, set]) => (
              <div key={label} className="surface-input flex h-10 items-center gap-2 rounded-[10px] px-3 text-xs">
                <span className="w-10 shrink-0 font-semibold text-white/50">{label}</span>
                <LocationInput
                  value={value}
                  onChange={set}
                  placeholder={label === 'From' ? 'Select origin…' : 'Select destination…'}
                  disabled={busy}
                />
              </div>
            ))}
            <div className="surface-input flex h-10 items-center gap-2 rounded-[10px] px-3 text-xs">
              <span className="w-12 shrink-0 font-semibold text-white/50">Leaving</span>
              <DateTimePicker
                value={leaving}
                onChange={setLeaving}
                placeholder="Leave now"
                allowClear
                disabled={busy}
                ariaLabel="Departure date and time"
              />
            </div>
            <button
              type="button"
              disabled={busy || !origin || !destination}
              onClick={() => plan.mutate(selected)}
              className="mt-0.5 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#8EE074] px-4 text-xs font-bold text-[#0F1F0C] transition-colors hover:bg-[#7ED064] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {plan.isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              {plan.isPending ? 'Computing Route…' : baseline ? 'Recalculate Route' : 'Find Best Route'}
            </button>
            {plan.error && <ErrorNote error={plan.error} />}
            {baseline && !baseline.city.covers_trip && (
              <p className="rounded-[12px] border border-amber-400/30 bg-amber-400/10 p-2.5 text-[11px] text-amber-200">
                This trip starts outside the covered cities, so {baseline.city.name}'s fares and emission figures are used.
              </p>
            )}
          </section>

          {baseline && (
            <>
              <Comparison
                baseline={baseline}
                modes={modes}
                scores={surged?.after.scores ?? baseline.scores}
                recommended={verdict!.recommended_mode}
                blocked={verdict!.blocked}
                selected={selected}
                onSelect={pickMode}
                disabled={busy}
              />
              <button
                type="button"
                disabled={busy || Boolean(surged)}
                onClick={() => surge.mutate()}
                className="h-9 shrink-0 cursor-pointer rounded-[10px] border border-amber-400/40 bg-amber-400/10 px-3 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-400/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {surge.isPending ? 'Re-evaluating…' : surged ? 'Traffic surge applied' : 'Simulate Traffic Surge'}
              </button>
              {surge.error && <ErrorNote error={surge.error} onRetry={() => surge.mutate()} />}
              {surged && <SurgeResult surge={surged} />}
              {baseline.adjustments && <Adjustments adjustments={baseline.adjustments} />}
              {(selected === 'car' || selected === 'shared_car') && willingToCarpool && (
                <Cooperation query={trip.cooperation} tripId={baseline.trip_id} />
              )}
              <Choice
                selected={selected}
                result={trip.selected}
                pending={selection.isPending}
                error={selection.error}
                onConfirm={() =>
                  selection.mutate({
                    selected_mode: selected,
                    origin_name: origin?.label,
                    destination_name: destination?.label,
                  })
                }
              />
              <Explanation query={trip.explanation} surged={Boolean(surged)} objection={objection} onObject={setObjection} />
            </>
          )}
        </aside>

        <section
          aria-label="Route map"
          className={cn(
            'dark-glass-pane relative h-full min-h-0 flex-col overflow-hidden rounded-[20px] p-1.5 lg:col-span-5',
            mobileTab === 'map' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <Suspense fallback={<Loading label="Loading route map…" className="h-full" />}>
            <MapView routes={modes} selected={highlighted} />
          </Suspense>
          {surge.isPending && <Loading label="Recomputing under changed conditions…" className="absolute inset-0 bg-black/60" />}
        </section>

        <aside
          aria-label="Agent negotiation"
          className={cn(
            'dark-glass-pane h-full min-h-0 flex-col overflow-hidden rounded-[20px] p-4 lg:col-span-3',
            mobileTab === 'agents' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <NegotiationFeed query={trip.negotiation} ready={trip.usable >= 2} />
        </aside>
      </div>
    </div>
  );
}
