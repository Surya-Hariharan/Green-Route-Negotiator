import { Bike, Bus, Car, CloudSun, IndianRupee, Leaf, Motorbike, Train, Users, Zap, type LucideIcon } from 'lucide-react';
import type { Agent, Impact, TravelMode } from '@/api/types';

export const MODES: Record<TravelMode, { label: string; Icon: LucideIcon; emoji: string }> = {
  car: { label: 'Car', Icon: Car, emoji: '🚗' },
  two_wheeler: { label: 'Two-Wheeler', Icon: Motorbike, emoji: '⚡' },
  cycling: { label: 'Cycle', Icon: Bike, emoji: '🚲' },
  bus: { label: 'Bus', Icon: Bus, emoji: '🚌' },
  metro: { label: 'Metro', Icon: Train, emoji: '🚇' },
  shared_car: { label: 'Shared Car', Icon: Users, emoji: '🤝' },
};
export const MODE_IDS = Object.keys(MODES) as TravelMode[];
export const modeInfo = (id: string) => MODES[id as TravelMode] ?? { label: id, Icon: Car, emoji: '🚗' };

export const AGENTS: Record<Agent, { label: string; Icon: LucideIcon; color: string }> = {
  speed: { label: 'Speed', Icon: Zap, color: 'text-sky-300 bg-sky-400/15 border-sky-400/30' },
  cost: { label: 'Cost', Icon: IndianRupee, color: 'text-amber-300 bg-amber-400/15 border-amber-400/30' },
  carbon: { label: 'Carbon', Icon: Leaf, color: 'text-[#8EE074] bg-[#8EE074]/15 border-[#8EE074]/30' },
  conditions: { label: 'Conditions', Icon: CloudSun, color: 'text-indigo-300 bg-indigo-400/15 border-indigo-400/30' },
};

export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

const shown = (value: number | null | undefined, format: (v: number) => string) => (value == null ? '-' : format(value));
export const fmt = {
  minutes: (v?: number | null) => shown(v, (n) => `${Math.round(n)} min`),
  cost: (v?: number | null) => shown(v, (n) => `₹ ${n.toFixed(1)}`),
  carbon: (v?: number | null) => shown(v, (n) => `${n.toFixed(1)} gCO₂`),
  km: (v?: number | null) => shown(v, (n) => `${n.toFixed(1)} km`),
};

export const ECO_GOAL_KG = 15;

/** Everything the profile and impact pages show about progress, derived from recorded trips only. */
export function progress(impact: Impact) {
  const savedKg = Number((impact.carbon_saved_g / 1000).toFixed(1));
  const greenRate = impact.total_trips ? Math.round((impact.green_choices / impact.total_trips) * 100) : 0;
  const level =
    savedKg >= 50 ? 'Level 4 Climate Champion'
    : savedKg >= 15 ? 'Level 3 Eco Commuter'
    : savedKg >= 5 ? 'Level 2 Carbon Cutter'
    : 'Level 1 Green Starter';
  return { savedKg, greenRate, level, goalPercent: Math.min(100, Math.round((savedKg / ECO_GOAL_KG) * 100)) };
}
