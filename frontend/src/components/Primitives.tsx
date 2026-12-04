/** Shared presentational building blocks. */
import type { ReactNode } from 'react';
import LatticeLoader from '@/components/LatticeLoader';
import { cn } from '@/lib/modes';

export function Loading({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn('flex h-full min-h-24 w-full flex-1 items-center justify-center text-white', className)}>
      <LatticeLoader
        label={label}
        status="working"
        pattern="orbit"
        grid={3}
        shape="round"
        color="#ffffff"
        doneColor="#ffffff"
        glowColor="#ffffff"
        cellSize={6}
        gap={2}
        fontSize={13}
        step={90}
        idleOpacity={0.22}
        glow
        showTimer
      />
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-1.5 rounded-[14px] border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
      <span>{error.message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="w-fit cursor-pointer font-semibold text-white underline">
          Retry
        </button>
      )}
    </div>
  );
}

/** A titled block in the trip panel. */
export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex shrink-0 flex-col gap-2.5 border-t border-white/10 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">{title}</span>
        <div className="flex items-center gap-2 text-[11px] text-white/60">{aside}</div>
      </div>
      {children}
    </section>
  );
}

export function Bar({ percent, className = 'bg-[#8EE074]' }: { percent: number; className?: string }) {
  return (
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12">
      <div className={cn('h-full rounded-full transition-all', className)} style={{ width: `${percent}%` }} />
    </div>
  );
}
