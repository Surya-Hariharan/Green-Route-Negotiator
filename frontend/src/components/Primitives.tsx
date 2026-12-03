/** Shared presentational building blocks. */
import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/modes';

export function Loading({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" className={cn('flex min-h-32 w-full items-center justify-center gap-2 text-xs text-white/70', className)}>
      <RefreshCw className="h-4 w-4 animate-spin text-[#8EE074]" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">
      <span>{error.message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="w-fit cursor-pointer font-bold text-white underline">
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
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">{title}</span>
        <div className="flex items-center gap-2 text-[9px] text-white/50">{aside}</div>
      </div>
      {children}
    </section>
  );
}

export function Bar({ percent, className = 'bg-[#8EE074]' }: { percent: number; className?: string }) {
  return (
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div className={cn('h-full rounded-full transition-all', className)} style={{ width: `${percent}%` }} />
    </div>
  );
}
