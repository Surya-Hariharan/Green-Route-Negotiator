import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  AudioLines,
  Calculator,
  Layers,
  MessageSquareText,
  Navigation,
  Scale,
  SlidersHorizontal,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { AGENTS, cn } from '@/lib/modes';

const ROLES = [
  ...[
    [AGENTS.speed, 'Door-to-door time'],
    [AGENTS.cost, 'Trip & upkeep cost'],
    [AGENTS.carbon, 'CO₂ emissions'],
    [AGENTS.conditions, 'Rain & air quality'],
  ].map(([agent, role]) => ({ ...(agent as typeof AGENTS.speed), role: role as string })),
  {
    label: 'Coordinator',
    Icon: Scale,
    color: 'text-purple-300 bg-purple-400/15 border-purple-400/30',
    role: 'Combines & decides',
  },
];

const STACK = [
  { name: 'Google Maps routing', Icon: Navigation },
  { name: 'Groq narration (optional)', Icon: MessageSquareText },
  { name: 'ElevenLabs voice (optional)', Icon: AudioLines },
];

const FORMULA_TERMS = [
  { label: 'Time Weight', expr: 'Minutes ÷ 10', color: 'border-sky-400/30 bg-sky-400/10 text-sky-200' },
  { label: 'Cost Weight', expr: '₹ ÷ 20', color: 'border-amber-400/30 bg-amber-400/10 text-amber-200' },
  { label: 'Carbon Weight', expr: 'g CO₂ ÷ 200', color: 'border-[#8EE074]/30 bg-[#8EE074]/10 text-[#8EE074]' },
];

function Card({
  title,
  Icon,
  delay,
  children,
}: {
  title: string;
  Icon: LucideIcon;
  delay: number;
  children: ReactNode;
}) {
  return (
    <section
      className="dark-glass-pane flex h-full min-h-0 w-full animate-[rise_0.45s_ease-out_both] flex-col justify-between gap-2.5 overflow-hidden rounded-[20px] p-4 lg:p-5"
      style={{ animationDelay: `${delay}s` }}
    >
      <h3 className="flex shrink-0 items-center gap-2.5 text-base font-bold text-white lg:text-lg">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#8EE074]/15 text-[#8EE074]">
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h3>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5">{children}</div>
    </section>
  );
}

const bodyText = 'text-xs leading-relaxed text-white/75 lg:text-[13px]';

export function HowItWorksPage() {
  const [tab, setTab] = useState<'agents' | 'math'>('agents');

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1680px] flex-col gap-3 px-4 py-3 text-white sm:px-6 lg:px-8">
      <div className="flex shrink-0 items-center justify-end">
        <Link
          to="/trip"
          className="flex h-9 items-center gap-2 rounded-[10px] bg-[#8EE074] px-4 text-xs font-bold text-[#0F1F0C] transition-colors hover:bg-[#7ED064] sm:text-sm"
        >
          Plan a Trip <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="flex shrink-0 gap-2 rounded-[12px] border border-white/12 bg-black/35 p-1 lg:hidden">
        {([['agents', 'Agents & Memory'], ['math', 'Math & Stack']] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'flex-1 cursor-pointer rounded-[8px] py-1.5 text-xs font-semibold transition-colors',
              tab === key ? 'bg-[#4D7C3E] text-white' : 'text-white/65 hover:text-white',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-2">
        <div className={cn('min-h-0 lg:col-span-7 lg:block', tab === 'agents' ? 'flex flex-1 flex-col' : 'hidden')}>
          <Card title="Specialist Agent Negotiation" Icon={Workflow} delay={0}>
            <p className={bodyText}>
              Four rule-based specialists assess every option and a coordinator decides. The two-round debate presents their findings.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {ROLES.map(({ label, Icon, color, role }) => (
                <div key={label} className={cn('flex flex-col items-center justify-center gap-1.5 rounded-[14px] border p-2.5 text-center', color)}>
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="text-xs font-bold text-white">{label}</span>
                  <span className="text-[11px] leading-tight text-white/70">{role}</span>
                </div>
              ))}
            </div>
            <p className="text-center font-mono text-[11px] tracking-wider text-white/60">ADVOCACY → REBUTTAL → CONSENSUS</p>
          </Card>
        </div>

        <div className={cn('min-h-0 lg:col-span-5 lg:block', tab === 'agents' ? 'flex flex-1 flex-col' : 'hidden')}>
          <Card title="Preference Memory" Icon={SlidersHorizontal} delay={0.05}>
            <p className={bodyText}>
              When you pick a mode other than the recommendation, your weights for time, cost, and carbon shift slightly toward what your choice did better. Future recommendations adapt automatically using those learned weights.
            </p>
          </Card>
        </div>

        <div className={cn('min-h-0 lg:col-span-7 lg:block', tab === 'math' ? 'flex flex-1 flex-col' : 'hidden')}>
          <Card title="Math Before AI" Icon={Calculator} delay={0.1}>
            <p className={bodyText}>
              The winner is computed deterministically, never chosen by a language model. Narration that names another winner or an unsupported number is discarded for a verified template.
            </p>
            <div className="surface-item flex flex-col gap-2.5 rounded-[14px] p-3 lg:p-3.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-[8px] bg-white/10 px-2.5 py-1 font-bold text-white">Route Score =</span>
                {FORMULA_TERMS.map((term) => (
                  <span key={term.label} className="flex items-center gap-1.5">
                    <span className={cn('rounded-[8px] border px-2.5 py-1 font-semibold', term.color)}>
                      {term.label} × ({term.expr})
                    </span>
                    <span className="font-bold text-white/50">+</span>
                  </span>
                ))}
                <span className="rounded-[8px] border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-1 font-semibold text-indigo-200">
                  Air Exposure
                </span>
              </div>
              <p className="border-t border-white/10 pt-2 text-[11px] leading-relaxed text-white/65">
                <b className="text-[#8EE074]">Lower score wins.</b> Times are door-to-door, and switching modes only triggers when it saves at least{' '}
                <b className="text-white">5 min</b>, <b className="text-white">₹15</b>, or <b className="text-white">100 g CO₂</b>.
              </p>
            </div>
          </Card>
        </div>

        <div className={cn('min-h-0 lg:col-span-5 lg:block', tab === 'math' ? 'flex flex-1 flex-col' : 'hidden')}>
          <Card title="Core Stack" Icon={Layers} delay={0.15}>
            <div className="flex flex-col gap-2">
              {STACK.map(({ name, Icon }) => (
                <p key={name} className="surface-item flex items-center gap-2.5 rounded-[12px] px-3 py-2 text-xs font-semibold text-white">
                  <Icon className="h-4 w-4 shrink-0 text-[#8EE074]" /> {name}
                </p>
              ))}
            </div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/55">FastAPI • React • Tailwind CSS</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
