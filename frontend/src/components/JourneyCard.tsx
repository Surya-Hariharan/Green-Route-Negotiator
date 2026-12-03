import { useState } from 'react';
import { ArrowRight, Check, Share2 } from 'lucide-react';
import type { Journey } from '@/api/types';
import { journeyTime } from '@/lib/format';
import { modeInfo } from '@/lib/modes';

/** The route's shape as an SVG line: no map library or tiles needed for a thumbnail. */
function RouteSketch({ coordinates }: { coordinates: number[][] }) {
  if (coordinates.length < 2) return <div className="flex h-full items-center justify-center text-xs text-white/40">No route recorded</div>;
  const xs = coordinates.map(([x]) => x);
  const ys = coordinates.map(([, y]) => y);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const scale = 100 / span;
  const points = coordinates.map(([x, y]) => [(x - Math.min(...xs)) * scale, (Math.max(...ys) - y) * scale]);
  const path = points.map((p) => p.join(',')).join(' ');
  const box = `-10 -10 ${(Math.max(...xs) - Math.min(...xs)) * scale + 20} ${(Math.max(...ys) - Math.min(...ys)) * scale + 20}`;
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const;
  return (
    <svg viewBox={box} className="h-full w-full bg-[#0e1a14] p-3" role="img" aria-label="Route shape">
      <polyline points={path} stroke="#fff" strokeWidth={7} {...line} />
      <polyline points={path} stroke="#2563eb" strokeWidth={4} {...line} />
      <circle cx={points[0][0]} cy={points[0][1]} r={3} fill="#fff" />
      <circle cx={points.at(-1)![0]} cy={points.at(-1)![1]} r={3.5} fill="#8EE074" />
    </svg>
  );
}

export function JourneyCard({ journey: j }: { journey: Journey }) {
  const [copied, setCopied] = useState(false);
  const mode = modeInfo(j.selected_mode);
  const origin = j.origin_name || 'Origin';
  const destination = j.destination_name || 'Destination';
  const minutes = Math.round(j.duration_min ?? 0);
  const avoided = Math.round(j.carbon_saved_vs_car_g);
  const stats = [['Time', `${minutes} min`], ['Cost', `₹${Math.round(j.cost_inr)}`], ['CO₂', `${Math.round(j.carbon_g)}g`], ['Avoided', `-${avoided}g`]];

  async function share() {
    await navigator.clipboard?.writeText(`GreenRoute Journey: ${origin} → ${destination} via ${mode.label} (${minutes} min, saved ${avoided}g CO₂!)`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <article className="dark-glass-pane flex flex-col gap-3.5 rounded-[26px] p-4">
      <div className="relative h-44 overflow-hidden rounded-[20px] border border-white/15 sm:h-52">
        <RouteSketch coordinates={j.route_geometry} />
        <button type="button" onClick={() => void share()} className="absolute left-3 top-3 flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white">
          {copied ? <Check className="h-3.5 w-3.5 text-[#8EE074]" /> : <Share2 className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Share'}
        </button>
        <div className="absolute right-3 top-3 flex gap-1.5 text-xs font-bold">
          <span className="rounded-full bg-[#8EE074] px-2.5 py-1 text-slate-900">ECO {Math.round(j.eco_score)}</span>
          <span className="rounded-full border border-white/25 bg-black/75 px-3 py-1 text-white">{j.distance_km} km</span>
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-white/70">
        <span className="rounded-full border border-white/20 bg-white/15 px-3 py-1 font-semibold text-white">{mode.emoji} {mode.label}</span>
        <span>{journeyTime(j)}</span>
      </div>
      <h3 className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
        {origin} <ArrowRight className="h-3.5 w-3.5 text-[#8EE074]" /> <span className="text-[#8EE074]">{destination}</span>
      </h3>
      <dl className="grid grid-cols-4 divide-x divide-white/10 rounded-[18px] border border-white/10 bg-black/60 p-3 text-center">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] font-semibold uppercase text-white/50">{label}</dt>
            <dd className="text-sm font-bold text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
