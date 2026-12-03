/** Device position and place search. */
import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import type { Place } from '../api/types';

async function describe(longitude: number, latitude: number): Promise<string> {
  try {
    const [found] = await Location.reverseGeocodeAsync({ longitude, latitude });
    const parts = [found?.district || found?.name || found?.street, found?.city || found?.subregion].filter(Boolean);
    return [...new Set(parts)].join(', ') || 'Your current location';
  } catch {
    return 'Your current location';
  }
}

export function useCurrentLocation() {
  const [point, setPoint] = useState<Place | null>(null);
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);

  const refresh = useCallback(async (): Promise<{ point?: Place; problem?: string }> => {
    setLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setDenied(status !== 'granted');
      if (status !== 'granted') {
        return { problem: 'Location access is off. Turn it on in Settings, or pick a starting point manually.' };
      }
      // A recent fix is instant; fall back to a fresh one.
      const fix =
        (await Location.getLastKnownPositionAsync({ maxAge: 120_000 })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const { longitude: lon, latitude: lat } = fix.coords;
      const next = { lon, lat, label: await describe(lon, lat) };
      setPoint(next);
      return { point: next };
    } catch {
      return { problem: 'Could not get your location.' };
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { point, loading, denied, refresh };
}

export function usePlaceSearch(query: string) {
  const [results, setResults] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = query.trim();

  useEffect(() => {
    setResults([]);
    setError(null);
    if (text.length < 3) return setLoading(false);
    setLoading(true);
    const controller = new AbortController(); // a newer query cancels the older request
    let current = true;
    const timer = setTimeout(async () => {
      const deadline = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=8&q=${encodeURIComponent(text)}`,
          { signal: controller.signal, headers: { 'Accept-Language': 'en', 'User-Agent': 'GreenRouteMobile/1.0' } },
        );
        if (!response.ok) throw new Error();
        const data: { display_name: string; lon: string; lat: string }[] = await response.json();
        if (current) setResults(data.map((d) => ({ label: d.display_name, lon: Number(d.lon), lat: Number(d.lat) })));
      } catch {
        if (current) setError('Location search failed. Check your connection and try again.');
      } finally {
        clearTimeout(deadline);
        if (current) setLoading(false);
      }
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  return { results, loading, error };
}
