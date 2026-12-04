import { Minus, Plus } from 'lucide-react';

interface NumberStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function NumberStepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
}: NumberStepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;

  const btn =
    'flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:border-[#8EE074]/50 hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/12 disabled:hover:bg-white/[0.06]';

  return (
    <div className="surface-input flex h-10 items-center justify-between gap-2 rounded-[10px] px-3 text-xs text-white">
      <span className="shrink-0 font-semibold text-white/55">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={!canDec}
          onClick={() => onChange(clamp(value - step))}
          className={btn}
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-[1.75rem] text-center text-xs font-bold tabular-nums text-white" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={!canInc}
          onClick={() => onChange(clamp(value + step))}
          className={btn}
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
