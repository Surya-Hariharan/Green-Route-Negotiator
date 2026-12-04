/** Every figure here comes from recorded journeys; with none, it says so. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Award, Car, History, IndianRupee, Leaf, PieChart, Target, TreeDeciduous, TrendingDown, type LucideIcon } from 'lucide-react';
import { api } from '@/api/client';
import type { Impact, Journey } from '@/api/types';
import { journeyTime } from '@/lib/format';
import { useHistory } from '@/hooks/useHistory';
import { Bar, ErrorNote, Loading } from '@/components/Primitives';
import { cn, ECO_GOAL_KG, modeInfo, progress } from '@/lib/modes';

function Card({ title, Icon, aside, children }: { title: string; Icon: LucideIcon; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="dark-glass-pane flex h-full min-h-0 flex-col gap-2.5 overflow-hidden rounded-[20px] p-4">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Icon className="h-4 w-4 text-[#8EE074]" /> {title}
        </h3>
        {aside}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden">{children}</div>
    </section>
  );
}

const Empty = () => (
  <p className="flex flex-1 items-center justify-center text-center text-xs text-white/60">
    Confirm a trip to see data here.
  </p>
);

function Trend({ days }: { days: Impact['recent_trajectory'] }) {
  const [hover, setHover] = useState<number>();
  if (!days.some((d) => d.baseline_carbon_kg)) return <Empty />;
  const top = Math.max(...days.map((d) => d.baseline_carbon_kg)) * 1.2;
  const x = (i: number) => 30 + (i * 500) / Math.max(days.length - 1, 1);
  const y = (v: number) => 122 - (v / top) * 110;
  const points = (key: 'baseline_carbon_kg' | 'actual_carbon_kg') => days.map((d, i) => `${x(i)},${y(d[key])}`).join(' ');
  const picked = hover === undefined ? undefined : days[hover];

  return (
    <>
      <svg
        viewBox="0 0 560 142"
        preserveAspectRatio="xMidYMid meet"
        className="min-h-0 w-full flex-1"
        role="img"
        aria-label="Emissions over the last seven days"
        onMouseLeave={() => setHover(undefined)}
      >
        <polyline points={points('baseline_carbon_kg')} fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 3" />
        <polyline points={points('actual_carbon_kg')} fill="none" stroke="#8EE074" strokeWidth="2.5" />
        {days.map((d, i) => (
          <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - 30} width="60" height="142" fill="transparent" />
            <circle cx={x(i)} cy={y(d.actual_carbon_kg)} r={hover === i ? 5 : 3.5} fill="#8EE074" />
            <text x={x(i)} y="138" textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.65)">
              {d.day}
            </text>
          </g>
        ))}
      </svg>
      <p className="shrink-0 text-[11px] text-white/70">
        {picked
          ? `${picked.day}: driving ${picked.baseline_carbon_kg} kg · actual ${picked.actual_carbon_kg} kg · avoided ${picked.saved_kg} kg`
          : 'Green: your trips. Red dashes: the same trips driven alone.'}
      </p>
    </>
  );
}

function ModalSplit({ journeys }: { journeys: Journey[] }) {
  if (!journeys.length) return <Empty />;
  const counts = new Map<string, number>();
  journeys.forEach((j) => counts.set(j.selected_mode, (counts.get(j.selected_mode) ?? 0) + 1));

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-2 overflow-y-auto pr-1">
        {[...counts]
          .sort((a, b) => b[1] - a[1])
          .map(([mode, n]) => (
            <div key={mode} className="flex items-center gap-2.5 text-xs text-white">
              <span className="w-28 shrink-0 truncate">
                {modeInfo(mode).emoji} {modeInfo(mode).label}
              </span>
              <Bar percent={(n / journeys.length) * 100} />
              <span className="w-14 shrink-0 text-right text-[11px] text-white/70">
                {n} trip{n > 1 && 's'}
              </span>
            </div>
          ))}
      </div>
      <p className="shrink-0 text-[11px] text-white/55">Your {journeys.length} most recent journeys.</p>
    </>
  );
}

function Recent({ journeys }: { journeys: Journey[] }) {
  if (!journeys.length) return <Empty />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
      {journeys.slice(0, 3).map((j) => (
        <div key={j.trip_id} className="surface-item flex items-center justify-between gap-2 rounded-[14px] px-3 py-2 text-xs text-white">
          <span className="min-w-0">
            <b className="block truncate">
              {modeInfo(j.selected_mode).emoji} {j.origin_name || 'Origin'} → {j.destination_name || 'Destination'}
            </b>
            <span className="text-[11px] text-white/55">
              {journeyTime(j)} · {j.distance_km} km
            </span>
          </span>
          <span className="shrink-0 font-bold text-[#8EE074]">
            {(j.carbon_saved_vs_car_g / 1000).toFixed(1)} kg CO₂ saved · <span className="text-amber-300">₹{Math.round(j.cost_inr)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function ImpactPage() {
  const [mobileTab, setMobileTab] = useState<'charts' | 'activity'>('charts');
  const impact = useQuery({ queryKey: ['impact'], queryFn: api.impact });
  const history = useHistory();

  if (impact.error) {
    return (
      <div className="p-6">
        <ErrorNote error={impact.error} onRetry={() => void impact.refetch()} />
      </div>
    );
  }
  if (!impact.data) return <Loading label="Loading your impact…" className="h-full" />;

  const data = impact.data;
  const journeys = history.data ?? [];
  const { savedKg, greenRate, level, goalPercent } = progress(data);
  const kpis = [
    { label: 'Carbon Prevented', value: `${savedKg} kg`, Icon: TrendingDown },
    { label: 'Money Saved', value: `₹${Math.round(data.cost_saved_inr)}`, Icon: IndianRupee },
    { label: 'Green Rate', value: `${greenRate}%`, Icon: Leaf },
    { label: 'Tree Equivalent', value: `${data.trees_equivalent} trees`, Icon: TreeDeciduous },
    { label: 'Cars Avoided', value: `${data.vehicle_trips_prevented} shared`, Icon: Car },
  ];

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col gap-3 px-4 pb-3 pt-1 text-white sm:px-6 lg:px-8">
      <div className="flex shrink-0 items-center justify-end">
        <span className="flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-bold">
          <Award className="h-3.5 w-3.5 text-[#8EE074]" /> {level}
        </span>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map(({ label, value, Icon }) => (
          <div key={label} className="dark-glass-pane flex items-center justify-between rounded-[14px] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-wider text-white/55">{label}</p>
              <p className="truncate text-lg font-extrabold text-[#8EE074] sm:text-xl">{value}</p>
            </div>
            <Icon className="h-5 w-5 shrink-0 text-[#8EE074]/85" />
          </div>
        ))}
      </div>

      <div className="flex shrink-0 gap-1.5 rounded-[12px] border border-white/12 bg-black/40 p-1 md:hidden">
        {([['charts', 'Charts & Split'], ['activity', 'Activity & Goal']] as const).map(([key, label]) => (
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

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2 md:grid-rows-2">
        <div className={cn('min-h-0 md:block', mobileTab === 'charts' ? 'flex flex-col' : 'hidden')}>
          <Card title="Emissions Trajectory" Icon={TrendingDown}>
            <Trend days={data.recent_trajectory} />
          </Card>
        </div>
        <div className={cn('min-h-0 md:block', mobileTab === 'charts' ? 'flex flex-col' : 'hidden')}>
          <Card title="Mode Split" Icon={PieChart}>
            <ModalSplit journeys={journeys} />
          </Card>
        </div>
        <div className={cn('min-h-0 md:block', mobileTab === 'activity' ? 'flex flex-col' : 'hidden')}>
          <Card
            title="Recent Journeys"
            Icon={History}
            aside={
              <Link to="/profile" className="flex items-center gap-1 text-[11px] font-bold text-[#8EE074] hover:underline">
                View Profile <ArrowRight className="h-3 w-3" />
              </Link>
            }
          >
            <Recent journeys={journeys} />
          </Card>
        </div>
        <div className={cn('min-h-0 md:block', mobileTab === 'activity' ? 'flex flex-col' : 'hidden')}>
          <Card title="Sustainability Goal" Icon={Target}>
            <div className="flex flex-1 flex-col justify-center gap-3">
              <div className="flex justify-between text-xs font-bold">
                <span>Carbon goal ({ECO_GOAL_KG} kg)</span>
                <span className="text-[#8EE074]">
                  {savedKg} / {ECO_GOAL_KG} kg ({goalPercent}%)
                </span>
              </div>
              <div className="flex">
                <Bar percent={goalPercent} />
              </div>
              <p className="text-xs leading-relaxed text-white/75">
                {data.green_choices} of {data.total_trips} trips were low-carbon choices. Figures are estimates from per-km factors.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
