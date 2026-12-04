import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { api } from '@/api/client';
import { cn } from '@/lib/modes';
import { splitLabel, type LocationPoint } from '@/lib/places';

interface Props {
  value: LocationPoint | null;
  onChange: (place: LocationPoint | null) => void;
  placeholder: string;
  disabled?: boolean;
}

/** Searches on Enter rather than on every keystroke: the fallback geocoder does not allow autocomplete. */
export function LocationInput({ value, onChange, placeholder, disabled }: Props) {
  const [draft, setDraft] = useState<string | null>(null); // null: showing the chosen value
  const [highlight, setHighlight] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const search = useMutation({ mutationFn: api.searchPlaces });
  const query = (draft ?? '').trim();
  // Results are shown only for the text that produced them.
  const results = search.variables === query ? (search.data ?? []) : [];
  const answered = search.variables === query && !search.isPending;

  const close = () => setDraft(null);
  const choose = (place: LocationPoint) => {
    onChange(place);
    close();
  };
  const find = () => {
    if (query.length >= 2) {
      setHighlight(0);
      search.mutate(query);
    }
  };

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setDraft(null); // nothing is picked on the user's behalf
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowDown') setHighlight((h) => Math.min(h + 1, results.length - 1));
    if (event.key === 'ArrowUp') setHighlight((h) => Math.max(h - 1, 0));
    if (event.key === 'Enter') {
      if (results[highlight]) choose(results[highlight]);
      else find();
    }
    if (['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) event.preventDefault();
  }

  const text = draft ?? value?.label ?? '';
  return (
    <div ref={wrapper} className="relative w-full min-w-0">
      <input
        type="text"
        aria-label={placeholder}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setDraft(e.target.value);
          setHighlight(0);
          if (value) onChange(null); // edited text no longer matches the chosen place
        }}
        className="w-full truncate bg-transparent pr-6 text-sm font-semibold text-white outline-none disabled:opacity-50"
      />
      {text && !disabled && (
        <button type="button" title="Clear" onClick={() => { onChange(null); setDraft(''); }} className="absolute right-0 top-0 p-0.5 text-white/40 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {query.length >= 2 && !disabled && (
        <ul className="absolute left-0 right-0 top-full z-[140] mt-2 max-h-64 overflow-y-auto rounded-[16px] border border-white/18 bg-[#0b140d]/95 p-1.5 shadow-2xl backdrop-blur-2xl">
          {results.map((place, index) => {
            const [title, rest] = splitLabel(place.label);
            return (
              <li key={`${place.label}-${place.lat}-${place.lon}`}>
                <button
                  type="button"
                  onClick={() => choose(place)}
                  onMouseEnter={() => setHighlight(index)}
                  className={cn(
                    'flex w-full cursor-pointer items-start gap-2.5 rounded-[10px] px-3 py-2 text-left transition-colors',
                    highlight === index ? 'bg-[#4D7C3E]/55 text-white' : 'text-white/85 hover:bg-white/10',
                  )}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8EE074]" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-bold text-white">{title}</span>
                    <span className="truncate text-[11px] text-white/60">{rest}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!results.length && (
            <li>
              <button type="button" onClick={find} disabled={search.isPending} className="flex w-full cursor-pointer items-center justify-center gap-2 px-4 py-3 text-xs text-white/70">
                {search.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8EE074]" /> : <Search className="h-3.5 w-3.5 text-[#8EE074]" />}
                {search.isPending ? 'Searching…' : search.error && answered ? search.error.message : answered ? 'No places found. Try another name.' : 'Press Enter to search'}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
