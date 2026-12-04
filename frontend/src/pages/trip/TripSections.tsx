/** The blocks of the trip panel. */
import { Link } from 'react-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, ThumbsUp } from 'lucide-react';
import { OBJECTIONS, type Baseline, type Cooperation as Coop, type ModeMetrics, type Objection, type Preference, type SelectionResult, type Surge, type TravelMode } from '@/api/types';
import { Bar, ErrorNote, Loading, Section } from '@/components/Primitives';
import { SpeakButton } from '@/components/SpeakButton';
import { cn, fmt, MODE_IDS, modeInfo, MODES } from '@/lib/modes';

interface ComparisonProps {
  baseline: Baseline;
  modes: ModeMetrics[];
  scores: Baseline['scores'];
  recommended: string;
  blocked: Record<string, string>;
  selected: TravelMode;
  onSelect: (mode: TravelMode) => void;
  disabled: boolean;
}

export function Comparison({ baseline, modes, scores, recommended, blocked, selected, onSelect, disabled }: ComparisonProps) {
  const { weather } = baseline;
  return (
    <Section
      title="Route Comparison"
      aside={weather && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">{weather.is_raining ? '🌧️' : '⛅'} {weather.description}, {weather.temp_c}°C</span>}
    >
      <div className="flex flex-col gap-1.5">
        {MODE_IDS.map((id) => {
          const { label, Icon } = MODES[id];
          const m = modes.find((x) => x.mode === id);
          const score = scores[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              disabled={disabled || !m?.available}
              title={m?.routing_disclosure ?? undefined}
              className={cn('flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50', selected === id ? 'border-[#8EE074]/60 bg-[#4D7C3E]/30' : 'border-white/10 bg-white/5 hover:bg-white/10')}
            >
              <Icon className="h-4 w-4 shrink-0 text-white/70" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                  {label}
                  {recommended === id && <span className="rounded-full bg-[#8EE074] px-1.5 py-0.5 text-[8px] font-extrabold uppercase text-[#1A2F16]">Recommended</span>}
                  {blocked[id] && <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-extrabold uppercase text-amber-300">Ruled out: {blocked[id]}</span>}
                </span>
                <span className="flex gap-2.5 text-[10px] text-white/60">
                  {m?.available ? (
                    <><span>{fmt.km(m.distance_km)}</span><span>{fmt.minutes(m.duration_min)}</span><span>{fmt.cost(m.estimated_cost_inr)}</span><span>{fmt.carbon(m.estimated_carbon_g)}</span></>
                  ) : 'Unavailable for this trip'}
                </span>
              </span>
              {score && (
                <span className="flex shrink-0 flex-col items-end" title="Weighted time, cost and CO₂. Lower is better.">
                  <span className="text-[9px] uppercase text-white/40">Score ↓</span>
                  <span className="text-xs font-bold tabular-nums text-[#8EE074]">{score.penalty.toFixed(2)}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

export function SurgeResult({ surge }: { surge: Surge }) {
  const { decision, current_mode, recommended_mode, reason } = surge.verdict;
  const find = (id: string) => surge.after.modes.find((m) => m.mode === id);
  const current = find(current_mode);
  const other = recommended_mode === current_mode ? undefined : find(recommended_mode);
  const rows = [['Time', 'duration_min', fmt.minutes], ['Cost', 'estimated_cost_inr', fmt.cost], ['CO₂', 'estimated_carbon_g', fmt.carbon]] as const;
  return (
    <Section title="Surge Decision">
      <div className={cn('flex flex-col gap-2 rounded-xl border p-3.5', decision !== 'STAY' ? 'border-[#8EE074]/50 bg-[#4D7C3E]/20' : 'border-white/20 bg-white/10')}>
        <span className="flex items-center gap-2 text-sm font-extrabold uppercase text-white">
          <CheckCircle2 className="h-4 w-4 text-[#8EE074]" />
          {{ SWITCH: 'Switch Route / Mode', STAY: 'Stay on Route', RECOMMEND: 'New Recommendation' }[decision]}
        </span>
        <p className="text-xs leading-relaxed text-white/85">{reason}</p>
        {current?.available && other && (
          <table className="w-full border-t border-white/10 text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase text-white/50">
                <th>Metric</th><th>Current ({modeInfo(current.mode).label})</th><th className="text-[#8EE074]">Alt ({modeInfo(other.mode).label})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, key, format]) => (
                <tr key={key}>
                  <td className="py-1 text-white/60">{label}</td><td>{format(current[key])}</td><td className="font-bold text-[#8EE074]">{format(other[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-[10px] text-white/50">{surge.traffic_disclosure}</p>
      </div>
    </Section>
  );
}

const COOP_LABEL: Record<string, string> = { shared_ride: 'Shared Ride', relay: 'Relay', shared_first_leg: 'Shared First Leg' };

export function Cooperation({ query, sharing, onSharing }: { query: UseQueryResult<Coop>; sharing: boolean; onSharing: (on: boolean) => void }) {
  const { data, error, isFetching, refetch } = query;
  const best = data?.candidates[0];
  return (
    <Section title="Mobility Cooperation" aside={<><button type="button" onClick={() => void refetch()} className="cursor-pointer font-bold underline">Re-check</button> Simulated commuters</>}>
      {isFetching && <Loading label="Finding overlapping commuters…" className="min-h-12" />}
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {data && !best && <p className="rounded-xl bg-white/5 p-3 text-xs text-white/60">No overlapping commuter journeys found for this route.</p>}
      {data?.candidates.map((c, i) => (
        <div key={c.commuter_id} className={cn('flex flex-col gap-1.5 rounded-xl border border-white/20 p-3 text-xs', i ? 'bg-white/5' : 'bg-[#4D7C3E]/20')}>
          <span className="flex justify-between gap-2 font-bold text-white">
            {COOP_LABEL[c.cooperation_type] ?? c.cooperation_type} with {c.commuter_name}
            <span className="text-[10px] text-[#8EE074]">{Math.round(c.compatibility_score * 100)}% Match</span>
          </span>
          <p className="text-[11px] text-white/70">{c.cooperation_narrative}</p>
          <p className="flex gap-4 font-bold">
            <span className="text-amber-300">You save ₹{c.estimated_user_cost_saving_inr}</span>
            <span className="text-[#8EE074]">{c.estimated_carbon_saved_g}g CO₂ prevented</span>
          </p>
        </div>
      ))}
      {best && data?.negotiation && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/40 p-3 text-xs">
          <span className="text-[10px] font-bold uppercase text-white/50">AI Mediation</span>
          <p><b className="text-sky-400">You:</b> {data.negotiation.user_position}</p>
          <p><b className="text-amber-400">{best.commuter_name}:</b> {data.negotiation.commuter_position}</p>
          <p className="text-[#8EE074]"><b>Deal:</b> {data.negotiation.mediator_deal}</p>
        </div>
      )}
      {best && (
        <label className="flex cursor-pointer items-center gap-2 text-xs text-white">
          <input type="checkbox" checked={sharing} onChange={(e) => onSharing(e.target.checked)} />
          I'm sharing this ride with {best.commuter_name}
        </label>
      )}
    </Section>
  );
}

function Weights({ preference }: { preference: Preference }) {
  const rows = [['Speed', preference.w_time, 'bg-sky-400'], ['Cost', preference.w_cost, 'bg-amber-400'], ['Carbon', preference.w_carbon, 'bg-[#8EE074]']] as const;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[9px] uppercase tracking-wider text-white/40">Your learned weights · trip #{preference.trip_count}</span>
      {rows.map(([label, value, color]) => (
        <div key={label} className="flex items-center gap-2 text-[10px] text-white/60">
          <span className="w-10">{label}</span>
          <Bar percent={Math.round(value * 100)} className={color} />
          <span className="w-8 text-right tabular-nums">{Math.round(value * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

interface ChoiceProps {
  selected: TravelMode;
  result?: SelectionResult;
  pending: boolean;
  error: Error | null;
  onConfirm: () => void;
}

export function Choice({ selected, result, pending, error, onConfirm }: ChoiceProps) {
  return (
    <Section title="Your Choice" aside={result && <span className="font-semibold text-[#8EE074]">{result.weights_changed ? 'Preference updated' : 'Recorded'}</span>}>
      {result ? (
        <>
          <div className="flex flex-col gap-2 rounded-xl border border-[#8EE074]/30 bg-[#8EE074]/10 p-3 text-xs font-bold text-white">
            <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-[#8EE074]" /> Trip completed &amp; saved to your profile!</span>
            <Link to="/profile" className="flex items-center justify-center gap-1.5 rounded-xl bg-[#8EE074] py-2 text-slate-900">
              View in Profile &amp; Goals <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <Weights preference={result.preference} />
        </>
      ) : (
        <button type="button" disabled={pending} onClick={onConfirm} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8EE074]/80 to-emerald-400/80 px-3 py-2.5 text-xs font-bold text-slate-900 disabled:opacity-50">
          <ThumbsUp className="h-3.5 w-3.5" />
          {pending ? 'Recording Journey…' : `Confirm & Complete Trip via ${MODES[selected].label}`}
        </button>
      )}
      {error && <ErrorNote error={error} />}
    </Section>
  );
}

interface ExplanationProps {
  query: UseQueryResult<{ summary: string; limitations: string[] }>;
  surged: boolean;
  objection?: Objection;
  onObject: (objection: Objection) => void;
}

export function Explanation({ query, surged, objection, onObject }: ExplanationProps) {
  const { data, error, isFetching, refetch } = query;
  return (
    <Section title={surged ? 'Why This Decision?' : 'Why This Recommendation?'} aside={<>{data && <SpeakButton text={data.summary} />} Grounded in backend math</>}>
      {isFetching && <Loading label="Generating fact-grounded explanation…" className="min-h-12" />}
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {data && !isFetching && (
        <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-relaxed text-white/85">
          <p>{data.summary}</p>
          {data.limitations.map((l) => <p key={l} className="text-[10px] text-white/50">{l}</p>)}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {(Object.entries(OBJECTIONS) as [Objection, string][]).map(([key, label]) => (
          <button key={key} type="button" disabled={isFetching} onClick={() => onObject(key)} className={cn('cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-medium disabled:opacity-50', objection === key ? 'border-[#8EE074] bg-[#4D7C3E] text-white' : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/15')}>
            {label}
          </button>
        ))}
      </div>
    </Section>
  );
}
