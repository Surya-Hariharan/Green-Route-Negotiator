import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Bot, BrainCircuit, Cpu, Database, Route, ShieldCheck, Sparkles, Volume2, type LucideIcon } from 'lucide-react';
import { AGENTS } from '@/lib/modes';

const ROLES = [
  ...[
    [AGENTS.speed, 'Judges door-to-door time'],
    [AGENTS.cost, 'Judges money spent, including upkeep'],
    [AGENTS.carbon, 'Judges emissions'],
    [AGENTS.conditions, 'Weighs rain and air; can rule options out'],
  ].map(([agent, role]) => ({ ...(agent as typeof AGENTS.speed), role: role as string })),
  { label: 'Coordinator', Icon: Bot, color: 'text-purple-300 bg-purple-400/15 border-purple-400/30', role: 'Combines the findings and decides' },
];
const STACK = [
  { name: 'Google Maps routing', Icon: Route },
  { name: 'Groq narration (optional)', Icon: Sparkles },
  { name: 'ElevenLabs voice (optional)', Icon: Volume2 },
];

function Card({ title, Icon, wide, delay, children }: { title: string; Icon: LucideIcon; wide?: boolean; delay: number; children: ReactNode }) {
  return (
    <section
      className={`dark-glass-pane flex animate-[rise_0.5s_ease-out_both] flex-col gap-4 rounded-3xl p-6 md:p-8 ${wide ? 'lg:col-span-7' : 'lg:col-span-5'}`}
      style={{ animationDelay: `${delay}s` }}
    >
      <h3 className="flex items-center gap-3 text-xl font-extrabold text-white md:text-2xl"><Icon className="h-6 w-6 text-[#8EE074]" /> {title}</h3>
      {children}
    </section>
  );
}

const text = 'text-sm leading-relaxed text-white/70';

export function HowItWorksPage() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 text-white sm:px-6">
      <header className="flex flex-col items-center justify-between gap-4 border-b border-white/10 pb-4 md:flex-row">
        <h1 className="flex items-center gap-3 text-3xl font-extrabold md:text-4xl"><Cpu className="h-8 w-8 text-[#8EE074]" /> How GreenRoute Works</h1>
        <Link to="/trip" className="flex items-center gap-2 rounded-xl bg-[#8EE074] px-6 py-3 text-sm font-extrabold text-black">Launch Live Demo <ArrowRight className="h-5 w-5" /></Link>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Specialist Agent Negotiation" Icon={BrainCircuit} wide delay={0}>
          <p className={text}>Four rule-based specialists assess every option and a coordinator decides. The two-round debate presents their findings.</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {ROLES.map(({ label, Icon, color, role }) => (
              <div key={label} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 text-center ${color}`}>
                <Icon className="h-6 w-6" />
                <span className="text-sm font-bold text-white">{label}</span>
                <span className="text-[10px] leading-tight text-white/60">{role}</span>
              </div>
            ))}
          </div>
          <p className="text-center font-mono text-xs text-white/60">ADVOCACY → REBUTTAL → CONSENSUS</p>
        </Card>
        <Card title="Preference Memory" Icon={Database} delay={0.1}>
          <p className={text}>When you pick a mode other than the recommendation, your weights for time, cost and carbon shift a little toward what your choice did better. Future recommendations use those weights.</p>
        </Card>
        <Card title="Math Before AI" Icon={ShieldCheck} wide delay={0.15}>
          <p className={text}>The winner is computed, never chosen by a language model. Narration that names another winner or an unsupported number is discarded for a template.</p>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 font-mono text-sm">
            <p className="overflow-x-auto whitespace-nowrap font-bold text-emerald-400">score = w_time·(min / 10) + w_cost·(₹ / 20) + w_carbon·(g CO₂ / 200) + air exposure, lower is better</p>
            <p className="mt-3 border-t border-white/10 pt-3 text-xs text-white/60">Times are door to door. Switching needs a score at least 0.15 better and 5 min, ₹15 or 100 g CO₂ saved.</p>
          </div>
        </Card>
        <Card title="Core Stack" Icon={Cpu} delay={0.2}>
          {STACK.map(({ name, Icon }) => (
            <p key={name} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 font-bold"><Icon className="h-5 w-5 text-[#8EE074]" /> {name}</p>
          ))}
          <p className="text-xs font-bold uppercase tracking-widest text-white/50">FastAPI • React • Tailwind CSS</p>
        </Card>
      </div>
    </div>
  );
}
