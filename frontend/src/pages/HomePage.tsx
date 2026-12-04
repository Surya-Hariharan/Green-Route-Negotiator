import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Car, Clock, Fuel, Leaf, MessageSquareText, Scale } from 'lucide-react';
import type { Meta } from '@/api/types';
import { api } from '@/api/client';
import { ErrorNote } from '@/components/Primitives';
import { useMeta } from '@/hooks/useMeta';
import type { TripState } from '@/pages/trip/TripPage';

const FACTS = [
  { Icon: Car, value: 'Share', label: 'Rides With Others' },
  { Icon: MessageSquareText, value: '4', label: 'Specialist Agents' },
  { Icon: Scale, value: '2', label: 'Negotiation Rounds' },
  { Icon: Leaf, value: 'Learns', label: 'Your Preference' },
];
const REASONS = [
  { Icon: Clock, title: 'Save Travel Time', text: 'Multi-modal routing and a surge re-check to beat traffic bottlenecks.' },
  { Icon: Fuel, title: 'Cut Fuel & Costs', text: 'Transparent direct operating costs across every mode.' },
  { Icon: Leaf, title: 'Lower Emissions', text: 'CO₂ estimates comparing cycling, two-wheelers, cars and transit.' },
];
const HEADLINE = 'text-4xl font-extrabold leading-[1.08] tracking-[0.03em] drop-shadow-sm sm:text-5xl lg:text-[3.5rem]';

/** Shown only when the server runs in demo mode. */
function DemoRoute({ trip }: { trip: NonNullable<Meta['demo_trip']> }) {
  const navigate = useNavigate();
  const { origin, destination } = trip;
  const demo = useMutation({
    mutationFn: () =>
      api.baseline({
        origin_lon: origin.lon, origin_lat: origin.lat, dest_lon: destination.lon, dest_lat: destination.lat,
        current_mode: 'car',
      }),
    onSuccess: (baseline) => {
      const state: TripState = { baseline, origin, destination };
      navigate(`/trip/${baseline.trip_id}`, { state });
    },
  });
  return (
    <div className="glass-pane rounded-[24px] p-4">
      <span className="text-[11px] font-semibold text-white/70">Try the Demo Route</span>
      <h4 className="text-xs font-bold text-white sm:text-sm">{origin.label} → {destination.label}</h4>
      <p className="mt-1 text-[11px] text-[#8EE074]">Demo mode: includes invented drivers and transit estimates</p>
      <div className="mt-1.5 flex justify-end">
        <button type="button" onClick={() => demo.mutate()} disabled={demo.isPending} className="flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#8EE074] disabled:opacity-60">
          {demo.isPending ? 'Loading…' : 'View Route'} <ArrowRight className="h-2.5 w-2.5" />
        </button>
      </div>
      {demo.error && <ErrorNote error={demo.error} />}
    </div>
  );
}

export function HomePage() {
  const demoTrip = useMeta().data?.demo_trip;
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-10 px-6 py-6 sm:px-10 lg:flex-row lg:items-end lg:justify-between lg:px-14 lg:py-8">
      <div className="flex w-full max-w-lg flex-col">
        <h1 className={`${HEADLINE} text-white`}>
          Smarter Routes <span className="block text-[#8EE074]">Greener Future</span>
        </h1>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-white/90 sm:text-sm">
          Find the most efficient and eco-friendly ways to travel. For you. For everyone. For tomorrow.
        </p>
        <Link to="/trip" className="glass-pane mt-4 flex w-full max-w-[340px] items-center justify-center gap-2 rounded-[22px] px-4 py-4 text-sm font-semibold text-white hover:bg-[#4D7C3E]/60">
          Plan Your Route <ArrowRight className="h-4 w-4" />
        </Link>
        <div className="glass-pane mt-8 grid w-full max-w-[380px] grid-cols-4 divide-x divide-white/10 rounded-[22px] p-3 lg:mt-12">
          {FACTS.map(({ Icon, value, label }) => (
            <div key={label} className="flex flex-col items-center px-1 text-center">
              <Icon className="mb-1 h-4 w-4 text-[#8EE074]" />
              <span className="text-base font-extrabold text-white">{value}</span>
              <span className="text-[10px] font-medium leading-tight text-white/75">{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex w-full max-w-[330px] flex-col gap-8 lg:gap-12">
        <div className="glass-pane flex flex-col gap-3.5 rounded-[26px] p-5">
          <h3 className="border-b border-white/10 pb-2.5 text-sm font-bold text-white">Why GreenRoute?</h3>
          {REASONS.map(({ Icon, title, text }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8EE074]/20 text-[#8EE074]">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <h4 className="text-xs font-bold text-white sm:text-sm">{title}</h4>
                <p className="text-[11px] leading-relaxed text-white/75">{text}</p>
              </div>
            </div>
          ))}
        </div>
        {demoTrip && <DemoRoute trip={demoTrip} />}
      </div>
    </div>
  );
}
