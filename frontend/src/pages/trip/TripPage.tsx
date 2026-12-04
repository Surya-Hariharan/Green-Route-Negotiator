import { lazy, Suspense, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { api } from '@/api/client';
import type { Baseline, Objection, TravelMode } from '@/api/types';
import { ErrorNote, Loading } from '@/components/Primitives';
import { LocationInput } from '@/components/map/LocationInput';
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
  // The server remembers a surge that a page refresh would otherwise lose.
  const stored = useQuery({ queryKey: ['trip', id], queryFn: () => api.stored(id!), enabled: Boolean(id), retry: false, refetchOnMount: 'always' });
  const selection = useMutation({
    mutationFn: (body: Parameters<typeof api.select>[1]) => api.select(id!, body),
    onSuccess: () => ['me', 'history', 'impact'].forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] })),
  });
  // Mutation results are only shown for the trip that produced them.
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

  const plan = useMutation({
    mutationFn: (mode: TravelMode) =>
      api.baseline({
        origin_lon: origin!.lon, origin_lat: origin!.lat,
        dest_lon: destination!.lon, dest_lat: destination!.lat,
        current_mode: mode, willing_to_carpool: willingToCarpool,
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
  // The verdict in force: the surge's once applied, otherwise the baseline's.
  const verdict = surged?.verdict ?? baseline?.verdict;
  const highlighted = surged && surged.verdict.decision !== 'STAY' ? surged.verdict.recommended_mode : selected;
  const busy = plan.isPending || surge.isPending;

  function pickMode(mode: TravelMode) {
    setSelected(mode);
    selection.reset();
    // The surge comparison is relative to the current mode, so a new choice re-plans the trip.
    if (baseline && origin && destination && mode !== baseline.current_mode) plan.mutate(mode);
  }

  const pane = 'dark-glass-pane flex min-h-[300px] flex-col overflow-hidden rounded-2xl';
  return (
    <div className="mx-auto flex w-full max-w-[1720px] flex-1 flex-col p-2 sm:p-3.5">
      <div className="grid flex-1 grid-cols-1 items-stretch gap-3.5 lg:min-h-[600px] lg:grid-cols-12">
        <aside aria-label="Trip planner and decision" className="dark-glass-pane order-last flex flex-col gap-4 overflow-y-auto rounded-2xl p-4 sm:p-5 lg:order-first lg:col-span-4 lg:max-h-[calc(100dvh-110px)]">
          <section className="flex shrink-0 flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">Route Planner</span>
            {([['From', origin, setOrigin], ['To', destination, setDestination]] as const).map(([label, value, set]) => (
              <div key={label} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs focus-within:border-white/30">
                <span className="w-8 shrink-0 font-medium text-white/40">{label}</span>
                <LocationInput value={value} onChange={set} placeholder={label === 'From' ? 'Select origin…' : 'Select destination…'} disabled={busy} />
              </div>
            ))}
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
              <span className="w-12 shrink-0 font-medium text-white/40">Leaving</span>
              <input type="datetime-local" value={leaving} disabled={busy} onChange={(e) => setLeaving(e.target.value)} className="w-full bg-transparent font-semibold text-white outline-none [color-scheme:dark]" />
              {!leaving && <span className="text-white/40">now</span>}
            </label>
            <button
              type="button"
              disabled={busy || !origin || !destination}
              onClick={() => plan.mutate(selected)}
              className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#8EE074] px-4 py-2.5 text-xs font-extrabold text-[#1A2F16] hover:bg-[#7ED064] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {plan.isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              {plan.isPending ? 'Computing Route…' : baseline ? 'Recalculate Route' : 'Find Best Route'}
            </button>
            {plan.error && <ErrorNote error={plan.error} />}
            {baseline && !baseline.city.covers_trip && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-2.5 text-[11px] text-amber-200">
                This trip starts outside the covered cities, so {baseline.city.name}'s fares and emission figures are used.
              </p>
            )}
          </section>
          {baseline && (
            <>
              <Comparison
                baseline={baseline} modes={modes} scores={surged?.after.scores ?? baseline.scores}
                recommended={verdict!.recommended_mode} blocked={verdict!.blocked} selected={selected} onSelect={pickMode} disabled={busy}
              />
              <button
                type="button"
                disabled={busy || Boolean(surged)}
                onClick={() => surge.mutate()}
                className="shrink-0 cursor-pointer rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {surge.isPending ? 'Re-evaluating…' : surged ? 'Traffic surge applied' : 'Simulate Traffic Surge'}
              </button>
              {surge.error && <ErrorNote error={surge.error} onRetry={() => surge.mutate()} />}
              {surged && <SurgeResult surge={surged} />}
              {baseline.adjustments && <Adjustments adjustments={baseline.adjustments} />}
              {(selected === 'car' || selected === 'shared_car') && willingToCarpool && <Cooperation query={trip.cooperation} tripId={baseline.trip_id} />}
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
        <main aria-label="Route map" className={`${pane} relative p-1 lg:col-span-5`}>
          <Suspense fallback={<Loading label="Loading route map…" className="h-full" />}>
            <MapView routes={modes} selected={highlighted} />
          </Suspense>
          {surge.isPending && <Loading label="Recomputing under changed conditions…" className="absolute inset-0 bg-black/60" />}
        </main>
        <div className={`${pane} p-4 lg:col-span-3 lg:max-h-[calc(100dvh-110px)]`}>
          <NegotiationFeed query={trip.negotiation} ready={trip.usable >= 2} />
        </div>
      </div>
    </div>
  );
}
