/** Travel modes, formatting and form validation. */
import { Bike, Bus, Car, IndianRupee, Leaf, Sparkles, TrainFront, Users, Zap, type LucideIcon } from 'lucide-react-native';
import type { Agent, Place, TravelMode } from '../api/types';
import { colors } from '../theme';

export const MODES: Record<TravelMode, { label: string; Icon: LucideIcon; color: string }> = {
  car: { label: 'Car', Icon: Car, color: 'rgba(255,255,255,0.45)' },
  two_wheeler: { label: 'Two-Wheeler', Icon: Bike, color: colors.amber },
  cycling: { label: 'Cycling', Icon: Bike, color: colors.sky },
  bus: { label: 'Bus', Icon: Bus, color: colors.purple },
  metro: { label: 'Metro', Icon: TrainFront, color: colors.red },
  shared_car: { label: 'Shared Car', Icon: Users, color: colors.green },
};
export const MODE_IDS = Object.keys(MODES) as TravelMode[];

export const AGENTS: Record<Agent, { label: string; Icon: LucideIcon; color: string; bg: string }> = {
  speed: { label: 'Speed Agent', Icon: Zap, color: colors.sky, bg: colors.skySoft },
  cost: { label: 'Cost Agent', Icon: IndianRupee, color: colors.amber, bg: colors.amberSoft },
  carbon: { label: 'Carbon Agent', Icon: Leaf, color: colors.green, bg: colors.greenSoft },
  conditions: { label: 'Conditions Agent', Icon: Sparkles, color: colors.purple, bg: colors.purpleSoft },
};

export const between = (origin: Place, destination: Place) => ({
  origin_lon: origin.lon,
  origin_lat: origin.lat,
  dest_lon: destination.lon,
  dest_lat: destination.lat,
});

const shown = (value: number | null | undefined, blank: string, format: (v: number) => string) =>
  value == null ? blank : format(value);
export const fmt = {
  minutes: (v?: number | null) => shown(v, '-- min', (n) => `${Math.round(n)} min`),
  cost: (v?: number | null) => shown(v, '₹--', (n) => `₹${Math.round(n)}`),
  carbon: (v?: number | null) =>
    shown(v, '-- g CO₂', (n) => (n >= 1000 ? `${(n / 1000).toFixed(2)} kg CO₂` : `${Math.round(n)} g CO₂`)),
  km: (v?: number | null) => shown(v, '-- km', (n) => `${n.toFixed(1)} km`),
};

export const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** The next moment the clock shows "HH:MM": today if still ahead, otherwise tomorrow. */
export function nextTimeOfDay(value: string, now = new Date()): Date | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  const at = new Date(now);
  at.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (at < now) at.setDate(at.getDate() + 1);
  return at;
}

export const MIN_PASSWORD = 8;
export const isIdentifier = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) || /^\+?[\d\s-]{7,15}$/.test(value.trim());
export function passwordError(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  return new TextEncoder().encode(password).length > 72 ? 'That password is too long.' : null;
}
/** 0 (too short) to 3 (strong). */
export function passwordStrength(password: string): number {
  if (password.length < MIN_PASSWORD) return 0;
  return 1 + Number(password.length >= 12) + Number(/[a-z]/i.test(password) && /[^a-z]/i.test(password));
}
