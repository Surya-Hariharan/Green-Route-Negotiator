import { useCallback, useEffect, useRef, useState } from 'react';
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { Key, Layers, Map as MapIcon, Maximize2, Minus, Plus, Satellite } from 'lucide-react';
import type { ModeMetrics } from '@/api/types';
import { Loading } from '@/components/Primitives';
import { useMeta } from '@/hooks/useMeta';
import { cn, fmt, modeInfo } from '@/lib/modes';

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const BLUE = '#2563eb';
const TRAFFIC: Record<string, string> = { mild: '#facc15', heavy: '#ef4444' };
const LEGEND = [['Clear', '#3b82f6'], ['Mild', '#facc15'], ['Heavy', '#ef4444']];
const PIN = 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z';

let loader: Promise<unknown> | undefined;
function loadMaps() {
  if (!loader) {
    setOptions({ key: API_KEY!, v: 'weekly' });
    loader = importLibrary('maps').catch((error) => {
      loader = undefined;
      throw error;
    });
  }
  return loader;
}

const toPath = (coordinates: [number, number][]) => coordinates.map(([lng, lat]) => ({ lat, lng }));
type Overlay = { setMap: (map: google.maps.Map | null) => void };

function dot(map: google.maps.Map, position: google.maps.LatLngLiteral, title: string, fill: string, scale: number, text?: string) {
  return new google.maps.Marker({
    map, position, title, zIndex: 60,
    label: text ? { text, color: fill === '#8EE074' ? '#000' : '#fff', fontSize: '11px', fontWeight: 'bold' } : undefined,
    icon: { path: google.maps.SymbolPath.CIRCLE, scale, fillColor: fill, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5 },
  });
}

function dashed(color: string): google.maps.PolylineOptions {
  return {
    strokeColor: color, strokeOpacity: 0,
    icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 2.5 }, offset: '0', repeat: '15px' }],
  };
}

function drawRoute(map: google.maps.Map, route: ModeMetrics, primary: boolean): Overlay[] {
  const path = toPath(route.route_geometry!.coordinates);
  const line = (options: google.maps.PolylineOptions) => new google.maps.Polyline({ map, geodesic: true, path, ...options });
  const stops = toPath(route.stops ?? []);
  const transit = route.mode === 'bus' || route.mode === 'metro';

  if (!primary) {
    return [
      line({ strokeColor: '#94a3b8', strokeOpacity: 0.8, strokeWeight: 4, zIndex: 12 }),
      ...stops.map((s, i) => dot(map, s, `Stop ${i + 1}`, '#1e293b', 8, String(i + 1))),
    ];
  }
  if (transit && stops.length >= 2) {
    // Transit shows its two boarding hubs; the path between them appears on hover.
    const middle = stops.length > 2 ? stops.slice(1, -1) : stops;
    const hover = line({ ...dashed('#8EE074'), zIndex: 25, visible: false });
    const hubs = [middle[0], middle[middle.length - 1]].map((s, i) => {
      const marker = dot(map, s, i ? 'Destination transit hub' : 'Nearest transit hub', '#8EE074', 13, String(i + 1));
      marker.addListener('mouseover', () => hover.setVisible(true));
      marker.addListener('mouseout', () => hover.setVisible(false));
      return marker;
    });
    return [hover, ...hubs];
  }
  const traffic = (route.traffic_segments ?? [])
    .filter((s) => TRAFFIC[s.level])
    .map((s) => line({ path: path.slice(s.start_idx, s.end_idx + 1), strokeColor: TRAFFIC[s.level], strokeWeight: 6, zIndex: 20 }));
  return [
    line({ strokeColor: '#fff', strokeOpacity: 0.95, strokeWeight: 10, zIndex: 10 }),
    line({ strokeColor: BLUE, strokeWeight: 6, zIndex: 15 }),
    ...traffic,
  ];
}

function endpoints(map: google.maps.Map, route: ModeMetrics): Overlay[] {
  const path = toPath(route.route_geometry!.coordinates);
  const stats = [fmt.km(route.distance_km), fmt.minutes(route.duration_min), fmt.cost(route.estimated_cost_inr), fmt.carbon(route.estimated_carbon_g)];
  const info = new google.maps.InfoWindow({
    position: path[Math.floor(path.length * 0.45)],
    disableAutoPan: true,
    // Built from fixed mode labels and numbers only.
    content: `<div style="color:#1e293b;font-size:11px"><b>${modeInfo(route.mode).label} (Selected)</b><div>${stats.join(' • ')}</div></div>`,
  });
  info.open(map);
  const destination = new google.maps.Marker({
    map, position: path[path.length - 1], title: 'Trip destination', zIndex: 50,
    icon: { path: PIN, fillColor: '#1e293b', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 1.5, scale: 1.5, anchor: new google.maps.Point(12, 22) },
  });
  return [dot(map, path[0], 'Trip origin', BLUE, 7), destination, { setMap: () => info.close() }];
}

function fit(map: google.maps.Map, routes: ModeMetrics[]) {
  const bounds = new google.maps.LatLngBounds();
  routes.forEach((r) => toPath(r.route_geometry?.coordinates ?? []).forEach((p) => bounds.extend(p)));
  if (!bounds.isEmpty()) map.fitBounds(bounds, 50);
}

export function MapView({ routes, selected }: { routes: ModeMetrics[]; selected: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map>(); // state, so routes draw once the map is ready
  const [failure, setFailure] = useState<string>();
  const [satellite, setSatellite] = useState(false);
  // Before a route is drawn the map rests on the default city.
  const meta = useMeta().data;
  const [lon, lat] = meta?.cities.find((c) => c.id === meta.default_city)?.center ?? [];

  useEffect(() => {
    if (!API_KEY || lat === undefined || lon === undefined) return;
    let live = true;
    loadMaps()
      .then(() => {
        if (!live || !container.current) return;
        setMap(new google.maps.Map(container.current, {
          center: { lat, lng: lon }, zoom: 13, disableDefaultUI: true,
          styles: [{ featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] }],
        }));
      })
      .catch((error: Error) => live && setFailure(error.message));
    return () => {
      live = false;
    };
  }, [lat, lon]);

  const recenter = useCallback(() => {
    if (map) fit(map, routes);
  }, [map, routes]);

  useEffect(() => {
    if (!map) return;
    const drawable = routes.filter((r) => r.route_geometry?.coordinates.length);
    const main = drawable.find((r) => r.mode === selected) ?? drawable[0];
    const overlays = drawable.flatMap((r) => drawRoute(map, r, r === main));
    if (main) overlays.push(...endpoints(map, main));
    recenter();
    return () => overlays.forEach((o) => o.setMap(null));
  }, [map, routes, selected, recenter]);

  useEffect(() => {
    map?.setMapTypeId(satellite ? 'hybrid' : 'roadmap');
  }, [map, satellite]);

  if (!API_KEY || failure) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-900/90 p-6 text-center text-xs text-white/70">
        <Key className="h-6 w-6 text-amber-400" />
        <h3 className="text-sm font-bold text-white">{failure ? 'Google Maps failed to load' : 'Google Maps API Key Required'}</h3>
        <p>{failure ?? 'Add VITE_GOOGLE_MAPS_API_KEY to frontend/.env.local to show the live map.'}</p>
      </div>
    );
  }
  const control = 'flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-white/10';
  const panel = 'absolute z-10 rounded-2xl border border-white/20 bg-black/80 p-1.5 text-white shadow-2xl backdrop-blur-xl';
  const zoom = (by: number) => map?.setZoom((map.getZoom() ?? 14) + by);
  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl">
      <div ref={container} className="h-full w-full" />
      {!map && <Loading label="Loading Google Maps…" className="absolute inset-0 bg-black/60" />}
      <div className={cn(panel, 'left-4 top-4 flex items-center gap-1')}>
        <Layers className="mx-1 h-4 w-4 text-[#8EE074]" />
        {[{ on: false, label: 'Map', Icon: MapIcon }, { on: true, label: 'Satellite', Icon: Satellite }].map(({ on, label, Icon }) => (
          <button
            key={label}
            type="button"
            title={label}
            onClick={() => setSatellite(on)}
            className={cn('flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold', satellite === on ? 'bg-white/20' : 'text-white/70 hover:bg-white/10')}
          >
            <Icon className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
      <div className={cn(panel, 'right-4 top-4 flex flex-col gap-1')}>
        <button type="button" title="Zoom in" onClick={() => zoom(1)} className={control}><Plus className="h-4 w-4" /></button>
        <button type="button" title="Zoom out" onClick={() => zoom(-1)} className={control}><Minus className="h-4 w-4" /></button>
        <button type="button" title="Fit routes" onClick={recenter} className={control}><Maximize2 className="h-3.5 w-3.5" /></button>
      </div>
      <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-4 rounded-full border border-white/10 bg-black/60 px-5 py-2.5 text-[11px] font-semibold text-white backdrop-blur-xl" title="Traffic colouring is illustrative">
        {LEGEND.map(([label, color]) => (
          <span key={label} className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ background: color }} /> {label}
          </span>
        ))}
      </div>
    </div>
  );
}
