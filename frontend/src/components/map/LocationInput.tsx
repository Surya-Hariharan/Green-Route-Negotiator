import { useEffect, useRef, useState } from 'react';
import { Building2, Bus, GraduationCap, Landmark, Loader2, MapPin, Plane, TrainFront, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/modes';
import { PLACES, type LocationPoint, type PlaceCategory } from '@/lib/places';

const CATEGORY: Record<PlaceCategory, { Icon: LucideIcon; color: string; badge?: string }> = {
  college: { Icon: GraduationCap, color: 'text-emerald-400', badge: 'Campus' },
  metro: { Icon: TrainFront, color: 'text-purple-400', badge: 'Metro' },
  transit: { Icon: Bus, color: 'text-amber-400', badge: 'Bus Hub' },
  airport: { Icon: Plane, color: 'text-sky-400', badge: 'Airport' },
  tech_park: { Icon: Building2, color: 'text-blue-400', badge: 'Tech Park' },
  landmark: { Icon: Landmark, color: 'text-pink-400' },
  locality: { Icon: MapPin, color: 'text-[#8EE074]' },
};

const localMatches = (query: string) =>
  PLACES.filter((p) => `${p.title} ${p.subtitle} ${p.label}`.toLowerCase().includes(query)).slice(0, 5);

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; district?: string; city?: string; state?: string; countrycode?: string };
}

/** OpenStreetMap search via Photon, restricted to India's bounding box. */
async function searchOnline(query: string, signal: AbortSignal): Promise<LocationPoint[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6&lat=13.08&lon=80.27&bbox=68,6,98,36`;
  const response = await fetch(url, { signal });
  if (!response.ok) return [];
  const { features } = (await response.json()) as { features: PhotonFeature[] };
  return features
    .filter((f) => f.properties.countrycode === 'IN')
    .map(({ geometry, properties: p }) => {
      const title = p.name ?? query;
      const subtitle = [p.district, p.city, p.state].filter(Boolean).join(', ') || 'India';
      return { title, subtitle, label: `${title}, ${subtitle}`, lon: geometry.coordinates[0], lat: geometry.coordinates[1], category: 'locality' };
    });
}

interface Props {
  value: LocationPoint | null;
  onChange: (place: LocationPoint | null) => void;
  placeholder: string;
  disabled?: boolean;
}

export function LocationInput({ value, onChange, placeholder, disabled }: Props) {
  const [draft, setDraft] = useState<string | null>(null); // null: showing the chosen value
  const [found, setFound] = useState<{ query: string; places: LocationPoint[] }>({ query: '', places: [] });
  const [searching, setSearching] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const query = (draft ?? '').trim().toLowerCase();

  useEffect(() => {
    if (query.length < 3) return;
    const controller = new AbortController(); // stale responses must not overwrite newer ones
    const timer = setTimeout(() => {
      setSearching(true);
      searchOnline(query, controller.signal)
        .then((places) => setFound({ query, places }))
        .catch(() => undefined)
        .finally(() => !controller.signal.aborted && setSearching(false));
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
      setSearching(false);
    };
  }, [query]);

  const online = found.query === query ? found.places : [];
  const results = query ? [...localMatches(query), ...online].slice(0, 6) : [];

  const close = () => setDraft(null);
  const choose = (place: LocationPoint) => {
    onChange(place);
    close();
  };

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) close(); // nothing is picked on the user's behalf
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowDown') setHighlight((h) => Math.min(h + 1, results.length - 1));
    if (event.key === 'ArrowUp') setHighlight((h) => Math.max(h - 1, 0));
    if (event.key === 'Enter' && results[highlight]) choose(results[highlight]);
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
      {query && !disabled && (
        <ul className="absolute left-0 right-0 top-full z-[120] mt-2 max-h-72 overflow-y-auto rounded-2xl border border-white/20 bg-[#0e170e]/95 py-1 shadow-2xl backdrop-blur-2xl">
          {results.map((place, index) => {
            const { Icon, color, badge } = CATEGORY[place.category];
            return (
              <li key={`${place.label}-${place.lat}-${place.lon}`}>
                <button
                  type="button"
                  onClick={() => choose(place)}
                  onMouseEnter={() => setHighlight(index)}
                  className={cn('flex w-full cursor-pointer items-start gap-3 border-l-4 px-3.5 py-2.5 text-left', highlight === index ? 'border-[#8EE074] bg-[#8EE074]/20' : 'border-transparent')}
                >
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', color)} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex justify-between gap-2 text-xs font-bold text-white">
                      <span className="truncate">{place.title}</span>
                      {badge && <span className="rounded bg-white/10 px-1.5 text-[9px]">{badge}</span>}
                    </span>
                    <span className="truncate text-[10px] text-white/55">{place.subtitle}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!results.length && (
            <li className="flex items-center justify-center gap-2 px-4 py-3 text-xs text-white/60">
              {searching && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8EE074]" />}
              {searching ? 'Searching…' : 'No matching places yet.'}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
