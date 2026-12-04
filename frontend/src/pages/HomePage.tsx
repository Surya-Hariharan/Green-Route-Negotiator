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
  { Icon: Scale, value: '2', label: 'Debate Rounds' },
  { Icon: Leaf, value: 'Learns', label: 'Your Preference' },
];

const REASONS = [
  { Icon: Clock, title: 'Save Travel Time', text: 'Multi-modal routing and a surge re-check to beat traffic bottlenecks.' },
  { Icon: Fuel, title: 'Cut Fuel & Costs', text: 'Transparent direct operating costs across every mode.' },
  { Icon: Leaf, title: 'Lower Emissions', text: 'CO₂ estimates comparing cycling, two-wheelers, cars and transit.' },
];

/** Shown only when the server runs in demo mode. */
function DemoRoute({ trip }: { trip: NonNullable<Meta['demo_trip']> }) {
  const navigate = useNavigate();
  const { origin, destination } = trip;
  const demo = useMutation({
    mutationFn: () =>
      api.baseline({
        origin_lon: origin.lon,
        origin_lat: origin.lat,
        dest_lon: destination.lon,
        dest_lat: destination.lat,
        current_mode: 'car',
      }),
    onSuccess: (baseline) => {
      const state: TripState = { baseline, origin, destination };
      navigate(`/trip/${baseline.trip_id}`, { state });
    },
  });

  return (
    <div className="glass-pane flex flex-col gap-1.5 rounded-[20px] p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/70">Try the Demo Route</span>
        <button
          type="button"
          onClick={() => demo.mutate()}
          disabled={demo.isPending}
          className="flex cursor-pointer items-center gap-1 rounded-full bg-[#8EE074]/20 px-2.5 py-1 text-[11px] font-semibold text-[#8EE074] transition-colors hover:bg-[#8EE074]/30 disabled:opacity-60"
        >
          {demo.isPending ? 'Loading…' : 'View Route'} <ArrowRight className="h-3 w-3" />
        </button>
      </div>
      <h4 className="text-xs font-bold text-white sm:text-sm">
        {origin.label} → {destination.label}
      </h4>
      <p className="text-[11px] text-[#8EE074]/90">Demo mode: sample drivers. Transit estimates need live routing.</p>
      {demo.error && <ErrorNote error={demo.error} />}
    </div>
  );
}

export function HomePage() {
  const demoTrip = useMeta().data?.demo_trip;

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4 lg:flex-row lg:items-end lg:justify-between lg:px-8 lg:py-6">
      <div className="flex w-full max-w-xl flex-col justify-center lg:pb-2">
        <h1 className="text-[clamp(1.85rem,4vw,3.4rem)] font-extrabold leading-[1.06] tracking-tight text-white drop-shadow-sm">
          Smarter Routes <span className="block text-[#8EE074]">Greener Future</span>
        </h1>
        <p className="mt-2.5 max-w-md text-xs leading-relaxed text-white/85 sm:text-sm">
          Find the most efficient and eco-friendly ways to travel. For you. For everyone. For tomorrow.
        </p>

        <Link
          to="/trip"
          className="glass-pane mt-4 flex h-11 w-full max-w-xs items-center justify-center gap-2 rounded-[14px] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#4D7C3E]/60 sm:mt-5 sm:h-12"
        >
          Plan Your Route <ArrowRight className="h-4 w-4" />
        </Link>

        <div className="glass-pane mt-4 grid w-full max-w-md grid-cols-4 divide-x divide-white/12 rounded-[20px] p-2.5 sm:mt-6 sm:p-3">
          {FACTS.map(({ Icon, value, label }) => (
            <div key={label} className="flex flex-col items-center gap-0.5 px-1 text-center">
              <Icon className="mb-0.5 h-4 w-4 text-[#8EE074]" />
              <span className="text-sm font-extrabold text-white sm:text-base">{value}</span>
              <span className="text-[11px] font-medium leading-tight text-white/75">{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex w-full max-w-md flex-col gap-3 lg:w-[360px] lg:shrink-0">
        <div className="glass-pane flex flex-col gap-2.5 rounded-[20px] p-4 sm:gap-3 sm:p-5">
          <h3 className="border-b border-white/12 pb-2 text-sm font-bold text-white">Why GreenRoute?</h3>
          {REASONS.map(({ Icon, title, text }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8EE074]/20 text-[#8EE074]">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white sm:text-[13px]">{title}</h4>
                <p className="text-[11px] leading-snug text-white/75 sm:text-xs">{text}</p>
              </div>
            </div>
          ))}
        </div>
        {demoTrip && <DemoRoute trip={demoTrip} />}
      </div>
    </div>
  );
}
