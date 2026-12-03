/** Every figure here comes from recorded journeys; with none, it says so. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Award, Car, History, IndianRupee, Leaf, PieChart, Target, TreeDeciduous, TrendingDown, type LucideIcon } from 'lucide-react';
import { api } from '@/api/client';
import type { Impact, Journey } from '@/api/types';
import { journeyTime } from '@/lib/format';
import { useHistory } from '@/hooks/useHistory';
import { Bar, ErrorNote, Loading } from '@/components/Primitives';
import { ECO_GOAL_KG, modeInfo, progress } from '@/lib/modes';

function Card({ title, Icon, aside, children }: { title: string; Icon: LucideIcon; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="dark-glass-pane flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Icon className="h-4 w-4 text-[#8EE074]" /> {title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const Empty = () => <p className="py-6 text-center text-xs text-white/60">Confirm a trip to see data here.</p>;

function Trend({ days }: { days: Impact['recent_trajectory'] }) {
  const [hover, setHover] = useState<number>();
  if (!days.some((d) => d.baseline_carbon_kg)) return <Empty />;
  const top = Math.max(...days.map((d) => d.baseline_carbon_kg)) * 1.2;
  const x = (i: number) => 30 + (i * 500) / Math.max(days.length - 1, 1);
  const y = (v: number) => 130 - (v / top) * 120;
  const points = (key: 'baseline_carbon_kg' | 'actual_carbon_kg') => days.map((d, i) => `${x(i)},${y(d[key])}`).join(' ');
  const picked = hover === undefined ? undefined : days[hover];
  return (
    <>
      <svg viewBox="0 0 560 150" className="w-full" role="img" aria-label="Emissions over the last seven days" onMouseLeave={() => setHover(undefined)}>
        <polyline points={points('baseline_carbon_kg')} fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 3" />
        <polyline points={points('actual_carbon_kg')} fill="none" stroke="#8EE074" strokeWidth="2.5" />
        {days.map((d, i) => (
          <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - 30} width="60" height="150" fill="transparent" />
            <circle cx={x(i)} cy={y(d.actual_carbon_kg)} r={hover === i ? 5 : 3.5} fill="#8EE074" />
            <text x={x(i)} y="146" textAnchor="middle" fontSize="10" fill="rgba(255,255,255,0.6)">{d.day}</text>
          </g>
        ))}
      </svg>
      <p className="text-[11px] text-white/70">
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
    <div className="flex flex-col gap-2">
      {[...counts].sort((a, b) => b[1] - a[1]).map(([mode, n]) => (
        <div key={mode} className="flex items-center gap-2 text-xs text-white">
          <span className="w-28">{modeInfo(mode).emoji} {modeInfo(mode).label}</span>
          <Bar percent={(n / journeys.length) * 100} />
          <span className="w-16 text-right text-white/70">{n} trip{n > 1 && 's'}</span>
        </div>
      ))}
      <p className="text-[10px] text-white/50">Your {journeys.length} most recent journeys.</p>
    </div>
  );
}

function Recent({ journeys }: { journeys: Journey[] }) {
  if (!journeys.length) return <Empty />;
  return (
    <div className="flex flex-col gap-1.5">
      {journeys.slice(0, 3).map((j) => (
        <div key={j.trip_id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-2 text-[11px] text-white">
          <span className="min-w-0">
            <b className="block truncate">{modeInfo(j.selected_mode).emoji} {j.origin_name || 'Origin'} → {j.destination_name || 'Destination'}</b>
            <span className="text-white/50">{journeyTime(j)} · {j.distance_km} km</span>
          </span>
          <span className="shrink-0 font-bold text-[#8EE074]">-{(j.carbon_saved_vs_car_g / 1000).toFixed(1)} kg · <span className="text-amber-300">₹{Math.round(j.cost_inr)}</span></span>
        </div>
      ))}
    </div>
  );
}

export function ImpactPage() {
  const impact = useQuery({ queryKey: ['impact'], queryFn: api.impact });
  const history = useHistory();
  if (impact.error) return <div className="p-6"><ErrorNote error={impact.error} onRetry={() => void impact.refetch()} /></div>;
  if (!impact.data) return <Loading label="Loading your impact…" />;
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
    <main className="mx-auto flex w-full max-w-[1550px] flex-1 flex-col gap-3 px-3 py-3 text-white sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">Climate Impact &amp; Analytics</h1>
        <span className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold"><Award className="h-3.5 w-3.5 text-[#8EE074]" /> {level}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {kpis.map(({ label, value, Icon }) => (
          <div key={label} className="dark-glass-pane flex items-center justify-between rounded-xl p-3">
            <div>
              <p className="text-[10px] font-bold uppercase text-white/50">{label}</p>
              <p className="text-2xl font-extrabold text-[#8EE074]">{value}</p>
            </div>
            <Icon className="h-5 w-5 text-[#8EE074]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card title="Emissions Trajectory" Icon={TrendingDown}><Trend days={data.recent_trajectory} /></Card>
        <Card title="Mode Split" Icon={PieChart}><ModalSplit journeys={journeys} /></Card>
        <Card title="Recent Journeys" Icon={History} aside={<Link to="/profile" className="flex items-center gap-1 text-[10px] font-bold text-[#8EE074]">View Profile <ArrowRight className="h-3 w-3" /></Link>}>
          <Recent journeys={journeys} />
        </Card>
        <Card title="Sustainability Goal" Icon={Target}>
          <div className="flex justify-between text-xs font-bold">
            <span>Carbon goal ({ECO_GOAL_KG} kg)</span>
            <span className="text-[#8EE074]">{savedKg} / {ECO_GOAL_KG} kg ({goalPercent}%)</span>
          </div>
          <div className="flex"><Bar percent={goalPercent} /></div>
          <p className="text-xs text-white/70">{data.green_choices} of {data.total_trips} trips were low-carbon choices. Figures are estimates from per-km factors.</p>
        </Card>
      </div>
    </main>
  );
}
