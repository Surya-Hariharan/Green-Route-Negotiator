import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { localInputValue } from '@/lib/format';
import { cn } from '@/lib/modes';

interface DateTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

function parseLocal(value: string): Date {
  if (value) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function formatDisplay(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const pad = (n: number) => String(n).padStart(2, '0');

export function DateTimePicker({
  value,
  onChange,
  placeholder = 'Select date & time',
  allowClear = false,
  disabled = false,
  ariaLabel = 'Date and time',
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [today] = useState(() => new Date());
  const wrapperRef = useRef<HTMLDivElement>(null);

  const parsed = useMemo(() => parseLocal(value), [value]);
  const [viewYear, setViewYear] = useState(() => parsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsed.getMonth());

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const base = parseLocal(value);
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
    }
    setOpen((prev) => !prev);
  };

  const commitDate = (next: Date) => {
    onChange(localInputValue(next));
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const days = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const grid: { date: Date; inMonth: boolean }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      grid.push({ date: new Date(viewYear, viewMonth - 1, prevMonthDays - i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({ date: new Date(viewYear, viewMonth, d), inMonth: true });
    }
    while (grid.length < 42) {
      const nextDay = grid.length - (firstDay + daysInMonth) + 1;
      grid.push({ date: new Date(viewYear, viewMonth + 1, nextDay), inMonth: false });
    }
    return grid;
  }, [viewYear, viewMonth]);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const hours24 = parsed.getHours();
  const isPm = hours24 >= 12;
  const hour12 = hours24 % 12 || 12;
  const minute = parsed.getMinutes();
  const snappedMinute = Math.round(minute / 5) * 5 === 60 ? 55 : Math.round(minute / 5) * 5;

  const setTime = (nextHour12: number, nextMin: number, nextPm: boolean) => {
    const d = new Date(parsed);
    const h24 = nextPm ? (nextHour12 === 12 ? 12 : nextHour12 + 12) : nextHour12 === 12 ? 0 : nextHour12;
    d.setHours(h24, nextMin, 0, 0);
    commitDate(d);
  };

  const pickDay = (day: Date) => {
    const d = new Date(day);
    d.setHours(parsed.getHours(), parsed.getMinutes(), 0, 0);
    commitDate(d);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <div ref={wrapperRef} className="relative w-full min-w-0">
      <div className="flex w-full items-center gap-2">
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          disabled={disabled}
          onClick={toggleOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left text-xs font-semibold outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={cn('truncate', value ? 'text-white' : 'text-white/45')}>
            {value ? formatDisplay(value) : placeholder}
          </span>
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8EE074]" />
        </button>
        {allowClear && value && !disabled && (
          <button
            type="button"
            title="Reset to now"
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className="cursor-pointer p-0.5 text-white/45 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Choose date and time"
          className="absolute left-0 top-full z-[140] mt-2 w-[min(300px,calc(100vw-2.5rem))] rounded-[18px] border border-white/18 bg-[#0b140d]/95 p-3.5 text-white shadow-2xl backdrop-blur-2xl"
        >
          {/* Month Header */}
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-white">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/10 bg-white/5 text-white/80 hover:bg-white/15"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-white/10 bg-white/5 text-white/80 hover:bg-white/15"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div>
            <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold uppercase text-white/45">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1">
                  {w}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {days.map(({ date, inMonth }) => {
                const selectedDay = Boolean(value) && isSameDay(date, parsed);
                const isToday = isSameDay(date, today);
                return (
                  <button
                    key={date.toISOString()}
                    type="button"
                    onClick={() => pickDay(date)}
                    className={cn(
                      'flex h-7 w-full cursor-pointer items-center justify-center rounded-[8px] text-[11px] font-semibold tabular-nums transition-colors',
                      selectedDay
                        ? 'bg-[#8EE074] font-bold text-[#0F1F0C]'
                        : inMonth
                          ? 'text-white hover:bg-white/12'
                          : 'text-white/30 hover:bg-white/8',
                      !selectedDay && isToday && 'ring-1 ring-[#8EE074]/60 text-[#8EE074]',
                    )}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Spacious Time Section */}
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/55">
                <Clock className="h-3.5 w-3.5 text-[#8EE074]" /> Time
              </span>
              <span className="text-xs font-bold tabular-nums text-[#8EE074]">
                {pad(hour12)}:{pad(snappedMinute)} {isPm ? 'PM' : 'AM'}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_1fr_76px] gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-center text-[10px] font-semibold uppercase text-white/40">Hr</span>
                <div className="flex h-24 flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-white/10 bg-white/[0.04] p-1">
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setTime(h, snappedMinute, isPm)}
                      className={cn(
                        'cursor-pointer rounded-[6px] py-1 text-center text-xs font-semibold tabular-nums transition-colors',
                        hour12 === h ? 'bg-[#8EE074] font-bold text-[#0F1F0C]' : 'text-white/75 hover:bg-white/10',
                      )}
                    >
                      {pad(h)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-center text-[10px] font-semibold uppercase text-white/40">Min</span>
                <div className="flex h-24 flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-white/10 bg-white/[0.04] p-1">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTime(hour12, m, isPm)}
                      className={cn(
                        'cursor-pointer rounded-[6px] py-1 text-center text-xs font-semibold tabular-nums transition-colors',
                        snappedMinute === m ? 'bg-[#8EE074] font-bold text-[#0F1F0C]' : 'text-white/75 hover:bg-white/10',
                      )}
                    >
                      {pad(m)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-center text-[10px] font-semibold uppercase text-white/40">Period</span>
                <div className="grid h-24 grid-rows-2 gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.04] p-1">
                  {(['AM', 'PM'] as const).map((period) => {
                    const active = (period === 'PM') === isPm;
                    return (
                      <button
                        key={period}
                        type="button"
                        onClick={() => setTime(hour12, snappedMinute, period === 'PM')}
                        className={cn(
                          'cursor-pointer rounded-[6px] text-xs font-bold transition-colors',
                          active ? 'bg-[#4D7C3E] text-white' : 'text-white/65 hover:bg-white/10',
                        )}
                      >
                        {period}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  commitDate(now);
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                }}
                className="cursor-pointer text-xs font-semibold text-[#8EE074] hover:underline"
              >
                Now
              </button>
              {allowClear && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="cursor-pointer text-xs font-medium text-white/60 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded-[8px] bg-[#8EE074] px-3.5 py-1.5 text-xs font-bold text-[#0F1F0C] hover:bg-[#7ED064]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
