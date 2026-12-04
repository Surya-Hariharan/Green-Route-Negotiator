/** Offer a ride, answer the people asking, and follow your own requests. */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Contact, OfferView, OutgoingRequest } from '@/api/types';
import { LocationInput } from '@/components/map/LocationInput';
import { ErrorNote, Loading } from '@/components/Primitives';
import { fmtWhen, localInputValue } from '@/lib/format';
import { modeInfo } from '@/lib/modes';
import type { LocationPoint } from '@/lib/places';

const pane = 'dark-glass-pane flex flex-col gap-3 rounded-3xl p-5';
const field = 'flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white';
const input = 'w-full bg-transparent text-sm font-semibold text-white outline-none [color-scheme:dark]';
const button = 'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50';

const reach = (contact: Contact | null) => (contact ? [contact.email, contact.phone].filter(Boolean).join(' · ') : '');

function useRides() {
  const client = useQueryClient();
  const refresh = () => void client.invalidateQueries({ queryKey: ['rides'] });
  return {
    offers: useQuery({ queryKey: ['rides', 'offers'], queryFn: api.myOffers }),
    requests: useQuery({ queryKey: ['rides', 'requests'], queryFn: api.myRequests }),
    cancel: useMutation({ mutationFn: api.cancelOffer, onSuccess: refresh }),
    decide: useMutation({ mutationFn: (v: { id: string; accept: boolean }) => api.decideRequest(v.id, v.accept), onSuccess: refresh }),
    withdraw: useMutation({ mutationFn: api.withdrawRequest, onSuccess: refresh }),
    refresh,
  };
}

function Publish({ onPublished }: { onPublished: () => void }) {
  const [origin, setOrigin] = useState<LocationPoint | null>(null);
  const [destination, setDestination] = useState<LocationPoint | null>(null);
  const [mode, setMode] = useState<'car' | 'two_wheeler'>('car');
  const [seats, setSeats] = useState(1);
  const [windowMin, setWindow] = useState(30);
  const [when, setWhen] = useState(() => localInputValue(new Date(Date.now() + 3_600_000)));
  const publish = useMutation({
    mutationFn: () =>
      api.publishRide({
        mode, seats: mode === 'car' ? seats : 1, window_min: windowMin, departs_at: new Date(when).toISOString(),
        origin_lat: origin!.lat, origin_lon: origin!.lon, origin_name: origin!.label,
        dest_lat: destination!.lat, dest_lon: destination!.lon, destination_name: destination!.label,
      }),
    onSuccess: onPublished,
  });
  return (
    <form className={pane} onSubmit={(e) => { e.preventDefault(); publish.mutate(); }}>
      <h2 className="text-lg font-extrabold text-white">Offer a ride</h2>
      <div className={field}><span className="w-14 text-white/50">From</span><LocationInput value={origin} onChange={setOrigin} placeholder="Start of your ride" /></div>
      <div className={field}><span className="w-14 text-white/50">To</span><LocationInput value={destination} onChange={setDestination} placeholder="End of your ride" /></div>
      <label className={field}><span className="w-14 text-white/50">Leaves</span><input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} className={input} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label className={field}>
          <select aria-label="Vehicle" value={mode} onChange={(e) => setMode(e.target.value as 'car' | 'two_wheeler')} className={input}>
            <option value="car">Car</option>
            <option value="two_wheeler">Two-wheeler</option>
          </select>
        </label>
        <label className={field}><span className="text-white/50">Seats</span><input type="number" min={1} max={mode === 'car' ? 6 : 1} value={mode === 'car' ? seats : 1} onChange={(e) => setSeats(Number(e.target.value))} className={input} /></label>
        <label className={field}><span className="text-white/50">± min</span><input type="number" min={5} max={120} value={windowMin} onChange={(e) => setWindow(Number(e.target.value))} className={input} /></label>
      </div>
      <p className="text-[11px] text-white/55">Matching riders see your first name and the places above. Your contact details are shared only when you accept someone.</p>
      <button type="submit" disabled={!origin || !destination || publish.isPending} className={`${button} bg-[#8EE074] py-2.5 text-slate-900`}>
        {publish.isPending ? 'Publishing…' : 'Publish ride'}
      </button>
      {publish.error && <ErrorNote error={publish.error} />}
    </form>
  );
}

function Offer({ offer, rides }: { offer: OfferView; rides: ReturnType<typeof useRides> }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-white">
      <span className="font-bold">{offer.origin_name} → {offer.destination_name}</span>
      <span className="text-white/60">{modeInfo(offer.mode).label} · {fmtWhen(offer.departs_at)} · {offer.seats_left}/{offer.seats} seats left · {offer.status}</span>
      {offer.requests.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/30 p-2">
          <span><b>{r.rider_name}</b> · {r.status}{r.contact && <> · {reach(r.contact)}</>}</span>
          {r.status === 'pending' && (
            <span className="flex gap-2">
              <button type="button" disabled={rides.decide.isPending} onClick={() => rides.decide.mutate({ id: r.id, accept: true })} className={`${button} bg-[#8EE074] text-slate-900`}>Accept</button>
              <button type="button" disabled={rides.decide.isPending} onClick={() => rides.decide.mutate({ id: r.id, accept: false })} className={`${button} bg-white/10`}>Decline</button>
            </span>
          )}
        </div>
      ))}
      {offer.status === 'open' && (
        <button type="button" onClick={() => rides.cancel.mutate(offer.id)} className={`${button} w-fit bg-red-500/15 text-red-300`}>Cancel ride</button>
      )}
    </li>
  );
}

function Request({ request, onWithdraw }: { request: OutgoingRequest; onWithdraw: () => void }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-white">
      <span className="font-bold">{request.driver_name}: {request.origin_name} → {request.destination_name}</span>
      <span className="text-white/60">{modeInfo(request.mode).label} · {fmtWhen(request.departs_at)} · {request.status}</span>
      {request.contact && <span className="text-[#8EE074]">Contact: {reach(request.contact)}</span>}
      {(request.status === 'pending' || request.status === 'accepted') && (
        <button type="button" onClick={onWithdraw} className={`${button} w-fit bg-white/10`}>Withdraw</button>
      )}
    </li>
  );
}

export function RidesPage() {
  const rides = useRides();
  const failure = rides.cancel.error ?? rides.decide.error ?? rides.withdraw.error;
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-6 lg:grid-cols-2">
      <Publish onPublished={rides.refresh} />
      <div className="flex flex-col gap-5">
        {failure && <ErrorNote error={failure} />}
        <section className={pane}>
          <h2 className="text-lg font-extrabold text-white">Rides you offer</h2>
          {rides.offers.isLoading && <Loading label="Loading your rides…" className="min-h-12" />}
          {rides.offers.error && <ErrorNote error={rides.offers.error} onRetry={() => void rides.offers.refetch()} />}
          {rides.offers.data && !rides.offers.data.length && <p className="text-xs text-white/60">You have not offered a ride yet.</p>}
          <ul className="flex flex-col gap-2">{rides.offers.data?.map((o) => <Offer key={o.id} offer={o} rides={rides} />)}</ul>
        </section>
        <section className={pane}>
          <h2 className="text-lg font-extrabold text-white">Seats you asked for</h2>
          {rides.requests.error && <ErrorNote error={rides.requests.error} onRetry={() => void rides.requests.refetch()} />}
          {rides.requests.data && !rides.requests.data.length && <p className="text-xs text-white/60">Plan a trip by car to find rides you can join.</p>}
          <ul className="flex flex-col gap-2">{rides.requests.data?.map((r) => <Request key={r.id} request={r} onWithdraw={() => rides.withdraw.mutate(r.id)} />)}</ul>
        </section>
      </div>
    </div>
  );
}
