import { useState } from 'react';
import { ArrowRight, Check, Share2 } from 'lucide-react';
import type { Journey } from '@/api/types';
import { journeyTime } from '@/lib/format';
import { modeInfo } from '@/lib/modes';

/** The route's shape as an SVG line: no map library or tiles needed for a thumbnail. */
function RouteSketch({ coordinates }: { coordinates: number[][] }) {
  if (coordinates.length < 2) {
    return <div className="flex h-full items-center justify-center text-xs text-white/45">No route recorded</div>;
  }
  const xs = coordinates.map(([x]) => x);
  const ys = coordinates.map(([, y]) => y);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const scale = 100 / span;
  const points = coordinates.map(([x, y]) => [(x - Math.min(...xs)) * scale, (Math.max(...ys) - y) * scale]);
  const path = points.map((p) => p.join(',')).join(' ');
  const box = `-10 -10 ${(Math.max(...xs) - Math.min(...xs)) * scale + 20} ${(Math.max(...ys) - Math.min(...ys)) * scale + 20}`;
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const;

  return (
    <svg viewBox={box} className="h-full w-full bg-[#0c1610] p-3" role="img" aria-label="Route shape">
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
  const ModeIcon = mode.Icon;
  const origin = j.origin_name || 'Origin';
  const destination = j.destination_name || 'Destination';
  const minutes = Math.round(j.duration_min ?? 0);
  const avoided = Math.round(j.carbon_saved_vs_car_g);
  const stats = [
    ['Time', `${minutes} min`],
    ['Cost', `₹${Math.round(j.cost_inr)}`],
    ['CO₂', `${Math.round(j.carbon_g)}g`],
    ['CO₂ saved', `${avoided}g`],
  ];

  async function share() {
    await navigator.clipboard?.writeText(
      `GreenRoute Journey: ${origin} → ${destination} via ${mode.label} (${minutes} min, saved ${avoided}g CO₂!)`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <article className="surface-item flex h-fit flex-col gap-2.5 rounded-[16px] p-3.5 transition-colors hover:border-white/25">
      <div className="relative h-32 overflow-hidden rounded-[12px] border border-white/12">
        <RouteSketch coordinates={j.route_geometry} />
        <button
          type="button"
          onClick={() => void share()}
          className="absolute left-2.5 top-2.5 flex cursor-pointer items-center gap-1 rounded-full border border-white/20 bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/90"
        >
          {copied ? <Check className="h-3 w-3 text-[#8EE074]" /> : <Share2 className="h-3 w-3" />} {copied ? 'Copied' : 'Share'}
        </button>
        <div className="absolute right-2.5 top-2.5 flex gap-1.5 text-[11px] font-bold">
          <span className="rounded-full bg-[#8EE074] px-2.5 py-0.5 text-[#0F1F0C] tabular-nums">ECO {Math.round(j.eco_score)}</span>
          <span className="rounded-full border border-white/20 bg-black/75 px-2.5 py-0.5 text-white tabular-nums backdrop-blur-md">
            {j.distance_km} km
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-white/70">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          <ModeIcon className="h-3 w-3 text-[#8EE074]" /> {mode.label}
        </span>
        <span className="text-[11px] text-white/60">{journeyTime(j)}</span>
      </div>

      <h3 className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-xs font-bold text-white">
        <span className="truncate" title={origin}>{origin}</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#8EE074]" />
        <span className="truncate text-[#8EE074]" title={destination}>{destination}</span>
      </h3>

      <dl className="grid grid-cols-4 divide-x divide-white/10 rounded-[12px] border border-white/10 bg-black/45 p-2 text-center">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/50">{label}</dt>
            <dd className="text-xs font-bold tabular-nums text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
