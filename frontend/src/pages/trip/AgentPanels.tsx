/** What the specialist agents changed, and how they argued. */
import { useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ChevronDown, Sparkles } from 'lucide-react';
import type { Adjustments as Trail, Negotiation } from '@/api/types';
import { ErrorNote, Loading } from '@/components/Primitives';
import { SpeakButton } from '@/components/SpeakButton';
import { AGENTS, cn, modeInfo } from '@/lib/modes';

const CHANNEL: Record<string, [label: string, unit: string]> = {
  duration_min: ['Time', 'min'], estimated_cost_inr: ['Cost', '₹'], estimated_carbon_g: ['CO₂', 'g'],
};

export function Adjustments({ adjustments }: { adjustments: Trail }) {
  const [open, setOpen] = useState(false);
  const { resolved, proposals } = adjustments;
  if (!resolved.length) return null;
  const clamped = resolved.filter((r) => r.was_clamped).length;
  return (
    <section className="flex shrink-0 flex-col gap-2 border-t border-white/10 pt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex cursor-pointer items-center justify-between gap-2 text-[10px] text-white/50">
        <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider"><Sparkles className="h-3 w-3 text-[#8EE074]" /> Agent Adjustments</span>
        <span className="flex items-center gap-1.5">
          {resolved.length} values changed{clamped > 0 && ` · ${clamped} clamped`}
          <ChevronDown className={cn('h-3.5 w-3.5', open && 'rotate-180')} />
        </span>
      </button>
      <p className="text-[11px] text-white/60">The specialist agents adjusted the raw route data before the utility formula scored it.</p>
      {open && [...new Set(resolved.map((r) => r.mode))].map((mode) => (
        <div key={mode} className="flex flex-col gap-1 rounded-xl border border-white/10 bg-white/5 p-2.5">
          <span className="text-[11px] font-bold text-white">{modeInfo(mode).label}</span>
          {resolved.filter((r) => r.mode === mode).map((r) => {
            const [label, unit] = CHANNEL[r.channel] ?? [r.channel, ''];
            const reasons = proposals.filter((p) => p.mode === mode && p.channel === r.channel);
            return (
              <div key={r.channel} className="text-[10px] tabular-nums">
                <span className="flex justify-between gap-2 text-white/75">
                  <span className="w-10 text-white/55">{label}</span>
                  <span className="flex-1">{r.baseline_value.toFixed(1)} → <b className="text-white">{r.adjusted_value.toFixed(1)}</b> {unit}</span>
                  <b className={r.applied_delta > 0 ? 'text-amber-300' : 'text-[#8EE074]'}>{r.applied_delta > 0 && '+'}{r.applied_delta.toFixed(1)}</b>
                  {r.was_clamped && <span title={`Proposed ${r.proposed_delta.toFixed(1)}; clamped`} className="rounded bg-amber-400/15 px-1 text-[8px] font-bold uppercase text-amber-300">clamped</span>}
                </span>
                {reasons.map((p) => <p key={p.agent} className="pl-10 text-[9px] text-white/40">{AGENTS[p.agent].label}: {p.reason}</p>)}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

export function NegotiationFeed({ query, ready }: { query: UseQueryResult<Negotiation>; ready: boolean }) {
  const { data, error, isFetching, refetch } = query;
  if (isFetching) return <Loading label="Agents are negotiating…" className="h-full" />;
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-xs text-white/70">
        <Sparkles className="h-5 w-5 text-[#8EE074]" />
        <h3 className="text-sm font-semibold text-white">Agent Negotiation</h3>
        <p>{ready ? 'Negotiation has not run yet.' : 'Speed, Cost, Carbon, and Weather agents debate once a trip has at least two usable modes.'}</p>
      </div>
    );
  }
  const { winner, summary, provider } = data.coordinator;
  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto">
      <div className="rounded-xl border border-[#8EE074]/40 bg-[#8EE074]/10 p-3">
        <div className="flex justify-between text-[10px] font-bold uppercase text-[#8EE074]">
          Final Consensus <span className="text-white/60">{provider === 'groq' ? 'AI Mediated' : 'Verified'}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-sm font-extrabold text-white">Recommended: {modeInfo(winner).label}</p>
          <SpeakButton text={summary} />
        </div>
        <p className="mt-1 text-xs leading-relaxed text-white/85">{summary}</p>
      </div>
      {[data.round_2, data.round_1].map((round, index) => (
        <details key={index} open={index === 0} className="flex flex-col">
          <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-wider text-white/50">
            {index === 0 ? 'Agent Final Positions' : 'Opening Arguments'}
          </summary>
          {round.map((arg) => {
            const { label, Icon, color } = AGENTS[arg.agent];
            return (
              <div key={arg.agent} className={cn('mt-1.5 rounded-xl border p-2.5', color)}>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="flex items-center gap-1.5 text-xs font-bold"><Icon className="h-3.5 w-3.5" /> {label} Agent</span>
                  <span className="text-white/80">{arg.stance && <b className="mr-1.5 uppercase">{arg.stance}</b>}advocating {modeInfo(arg.mode_advocated).label}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-white/85">{arg.message}</p>
              </div>
            );
          })}
        </details>
      ))}
    </div>
  );
}
