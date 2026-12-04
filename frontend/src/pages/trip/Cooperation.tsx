/** Drivers whose offered rides fit this trip, and asking them for a seat. */
import { useMutation, type UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '@/api/client';
import type { Cooperation as Matches, RideMatch } from '@/api/types';
import { ErrorNote, Loading, Section } from '@/components/Primitives';
import { fmtWhen } from '@/lib/format';
import { cn, modeInfo } from '@/lib/modes';

const KIND: Record<string, string> = { shared_ride: 'Whole journey', shared_first_leg: 'Part of the way' };

function Match({ match, tripId, canRequest, onAsked }: { match: RideMatch; tripId: string; canRequest: boolean; onAsked: () => void }) {
  const ask = useMutation({ mutationFn: () => api.requestRide({ offer_id: match.offer_id, trip_id: tripId }), onSuccess: onAsked });
  const asked = match.request && match.request.status !== 'cancelled';

  return (
    <div className="surface-item flex flex-col gap-1.5 rounded-[14px] p-3 text-xs">
      <span className="flex justify-between gap-2 font-bold text-white">
        {match.driver_name}
        {match.is_demo && ' (demo)'} · {modeInfo(match.driver_mode).label}
        <span className="text-[11px] text-[#8EE074]">{Math.round(match.compatibility_score * 100)}% fit</span>
      </span>
      <p className="text-[11px] text-white/75">
        {KIND[match.cooperation_type] ?? match.cooperation_type}: {match.origin_name} → {match.destination_name}
      </p>
      <p className="text-[11px] text-white/60">
        Leaves {fmtWhen(match.departs_at)} · starts {match.pickup_gap_m} m from you · {match.seats_left} seat
        {match.seats_left === 1 ? '' : 's'} left
        {match.cooperation_type === 'shared_first_leg' && ` · ${(match.remaining_distance_m / 1000).toFixed(1)} km left after drop-off`}
      </p>
      <p className="flex gap-4 font-bold">
        <span className="text-amber-300">Save about ₹{match.estimated_user_cost_saving_inr}</span>
        <span className="text-[#8EE074]">{match.estimated_carbon_saved_g} g CO₂ less</span>
      </p>
      {canRequest && (
        <button
          type="button"
          disabled={Boolean(asked) || ask.isPending}
          onClick={() => ask.mutate()}
          className={cn(
            'h-8 cursor-pointer rounded-[10px] px-3 text-xs font-bold disabled:cursor-default',
            asked ? 'bg-white/10 text-white/70' : 'bg-[#8EE074] text-[#0F1F0C]',
          )}
        >
          {asked ? `Request ${match.request!.status}` : ask.isPending ? 'Asking…' : 'Ask for a seat'}
        </button>
      )}
      {ask.error && <ErrorNote error={ask.error} />}
    </div>
  );
}

export function Cooperation({ query, tripId }: { query: UseQueryResult<Matches>; tripId: string }) {
  const { data, error, isFetching, refetch } = query;
  return (
    <Section
      title="Ride Sharing"
      aside={
        <>
          <button type="button" onClick={() => void refetch()} className="cursor-pointer font-bold underline">
            Re-check
          </button>
          <Link to="/rides" className="font-bold underline">
            Offer a ride
          </Link>
        </>
      }
    >
      {isFetching && <Loading label="Looking for rides…" className="min-h-12" />}
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {data && !data.candidates.length && (
        <p className="surface-item rounded-[14px] p-3 text-xs text-white/65">No offered ride fits this trip yet.</p>
      )}
      {data?.candidates.map((match) => (
        <Match key={match.offer_id} match={match} tripId={tripId} canRequest={data.can_request} onAsked={() => void refetch()} />
      ))}
      {data && <p className="text-[11px] text-white/55">{data.note}</p>}
    </Section>
  );
}
