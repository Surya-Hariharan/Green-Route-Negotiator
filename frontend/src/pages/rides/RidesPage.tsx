/** Offer a ride, answer the people asking, and follow your own requests. */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Contact, OfferView, OutgoingRequest } from '@/api/types';
import { DateTimePicker } from '@/components/DateTimePicker';
import { LocationInput } from '@/components/map/LocationInput';
import { NumberStepper } from '@/components/NumberStepper';
import { ErrorNote, Loading } from '@/components/Primitives';
import { SelectDropdown } from '@/components/SelectDropdown';
import { fmtWhen, localInputValue } from '@/lib/format';
import { cn, modeInfo } from '@/lib/modes';
import type { LocationPoint } from '@/lib/places';

const pane = 'dark-glass-pane flex min-h-0 flex-col gap-3 overflow-hidden rounded-[20px] p-4 sm:p-5';
const field = 'surface-input flex h-10 items-center gap-2 rounded-[10px] px-3 text-xs text-white';
const button = 'cursor-pointer rounded-[10px] px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50';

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
        mode,
        seats: mode === 'car' ? seats : 1,
        window_min: windowMin,
        departs_at: new Date(when).toISOString(),
        origin_lat: origin!.lat,
        origin_lon: origin!.lon,
        origin_name: origin!.label,
        dest_lat: destination!.lat,
        dest_lon: destination!.lon,
        destination_name: destination!.label,
      }),
    onSuccess: onPublished,
  });

  return (
    <form
      className={cn(pane, 'h-full justify-between')}
      onSubmit={(e) => {
        e.preventDefault();
        publish.mutate();
      }}
    >
      <div className="flex flex-col gap-3">
        <h2 className="text-base font-bold text-white">Offer a ride</h2>
        <div className={field}>
          <span className="w-12 shrink-0 font-semibold text-white/55">From</span>
          <LocationInput value={origin} onChange={setOrigin} placeholder="Start of your ride" />
        </div>
        <div className={field}>
          <span className="w-12 shrink-0 font-semibold text-white/55">To</span>
          <LocationInput value={destination} onChange={setDestination} placeholder="End of your ride" />
        </div>
        <div className={field}>
          <span className="w-12 shrink-0 font-semibold text-white/55">Leaves</span>
          <DateTimePicker value={when} onChange={setWhen} ariaLabel="Departure date and time" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className={field}>
            <SelectDropdown
              ariaLabel="Vehicle"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'car', label: 'Car' },
                { value: 'two_wheeler', label: 'Two-wheeler' },
              ]}
            />
          </div>
          <NumberStepper
            label="Seats"
            value={mode === 'car' ? seats : 1}
            min={1}
            max={mode === 'car' ? 6 : 1}
            disabled={mode !== 'car'}
            onChange={setSeats}
          />
          <NumberStepper
            label="± min"
            value={windowMin}
            min={5}
            max={120}
            step={5}
            onChange={setWindow}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <p className="text-[11px] leading-relaxed text-white/60">
          Matching riders see your first name and the places above. Your contact details are shared only when you accept someone.
        </p>
        <button type="submit" disabled={!origin || !destination || publish.isPending} className={cn(button, 'h-10 bg-[#8EE074] text-[#0F1F0C] hover:bg-[#7ED064]')}>
          {publish.isPending ? 'Publishing…' : 'Publish ride'}
        </button>
        {publish.error && <ErrorNote error={publish.error} />}
      </div>
    </form>
  );
}

function Offer({ offer, rides }: { offer: OfferView; rides: ReturnType<typeof useRides> }) {
  return (
    <li className="surface-item flex flex-col gap-2 rounded-[14px] p-3 text-xs text-white">
      <span className="font-bold">
        {offer.origin_name} → {offer.destination_name}
      </span>
      <span className="text-[11px] text-white/65">
        {modeInfo(offer.mode).label} · {fmtWhen(offer.departs_at)} · {offer.seats_left}/{offer.seats} seats left · {offer.status}
      </span>
      {offer.requests.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-black/35 p-2">
          <span>
            <b>{r.rider_name}</b> · {r.status}
            {r.contact && <> · {reach(r.contact)}</>}
          </span>
          {r.status === 'pending' && (
            <span className="flex gap-2">
              <button
                type="button"
                disabled={rides.decide.isPending}
                onClick={() => rides.decide.mutate({ id: r.id, accept: true })}
                className={cn(button, 'bg-[#8EE074] text-[#0F1F0C]')}
              >
                Accept
              </button>
              <button
                type="button"
                disabled={rides.decide.isPending}
                onClick={() => rides.decide.mutate({ id: r.id, accept: false })}
                className={cn(button, 'bg-white/10 text-white')}
              >
                Decline
              </button>
            </span>
          )}
        </div>
      ))}
      {offer.status === 'open' && (
        <button type="button" onClick={() => rides.cancel.mutate(offer.id)} className={cn(button, 'w-fit bg-red-500/15 text-red-300')}>
          Cancel ride
        </button>
      )}
    </li>
  );
}

function Request({ request, onWithdraw }: { request: OutgoingRequest; onWithdraw: () => void }) {
  return (
    <li className="surface-item flex flex-col gap-1.5 rounded-[14px] p-3 text-xs text-white">
      <span className="font-bold">
        {request.driver_name}: {request.origin_name} → {request.destination_name}
      </span>
      <span className="text-[11px] text-white/65">
        {modeInfo(request.mode).label} · {fmtWhen(request.departs_at)} · {request.status}
      </span>
      {request.contact && <span className="text-[11px] text-[#8EE074]">Contact: {reach(request.contact)}</span>}
      {(request.status === 'pending' || request.status === 'accepted') && (
        <button type="button" onClick={onWithdraw} className={cn(button, 'w-fit bg-white/10 text-white')}>
          Withdraw
        </button>
      )}
    </li>
  );
}

export function RidesPage() {
  const [mobileTab, setMobileTab] = useState<'offer' | 'offers' | 'requests'>('offer');
  const rides = useRides();
  const failure = rides.cancel.error ?? rides.decide.error ?? rides.withdraw.error;

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col gap-3 px-4 pb-3 pt-1 sm:px-6 lg:px-8">
      <div className="flex shrink-0 gap-1.5 rounded-[12px] border border-white/12 bg-black/40 p-1 lg:hidden">
        {([['offer', 'Offer Ride'], ['offers', 'My Offers'], ['requests', 'My Requests']] as const).map(([key, label]) => (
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

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cn('min-h-0 lg:block', mobileTab === 'offer' ? 'flex flex-col' : 'hidden')}>
          <Publish onPublished={rides.refresh} />
        </div>

        <div className={cn('min-h-0 flex-col gap-3 lg:grid lg:grid-rows-2', mobileTab === 'offer' ? 'hidden lg:grid' : 'flex flex-1')}>
          {failure && <ErrorNote error={failure} />}
          <section className={cn(pane, 'h-full', mobileTab === 'offers' ? 'flex flex-1' : 'hidden lg:flex')}>
            <h2 className="shrink-0 text-base font-bold text-white">Rides you offer</h2>
            {rides.offers.isLoading && <Loading label="Loading your rides…" className="min-h-12" />}
            {rides.offers.error && <ErrorNote error={rides.offers.error} onRetry={() => void rides.offers.refetch()} />}
            {rides.offers.data && !rides.offers.data.length && (
              <p className="text-xs text-white/60">You have not offered a ride yet.</p>
            )}
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
              {rides.offers.data?.map((o) => <Offer key={o.id} offer={o} rides={rides} />)}
            </ul>
          </section>

          <section className={cn(pane, 'h-full', mobileTab === 'requests' ? 'flex flex-1' : 'hidden lg:flex')}>
            <h2 className="shrink-0 text-base font-bold text-white">Seats you asked for</h2>
            {rides.requests.error && <ErrorNote error={rides.requests.error} onRetry={() => void rides.requests.refetch()} />}
            {rides.requests.data && !rides.requests.data.length && (
              <p className="text-xs text-white/60">Plan a trip by car to find rides you can join.</p>
            )}
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
              {rides.requests.data?.map((r) => (
                <Request key={r.id} request={r} onWithdraw={() => rides.withdraw.mutate(r.id)} />
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
