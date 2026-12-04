/** Device position and place search. */
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { api, messageOf } from '../api/client';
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

/** Searches when asked rather than on every keystroke: the server's fallback geocoder does not allow autocomplete. */
export function usePlaceSearch() {
  const [results, setResults] = useState<Place[] | null>(null); // null: nothing searched yet
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reset = useCallback(() => {
    latest.current += 1;
    setResults(null);
    setError(null);
    setLoading(false);
  }, []);

  const search = useCallback(async (query: string) => {
    const text = query.trim();
    if (text.length < 2) return;
    const ticket = ++latest.current; // an older answer must not replace a newer one
    setLoading(true);
    setError(null);
    try {
      const found = await api.searchPlaces(text);
      if (ticket === latest.current) setResults(found);
    } catch (failure) {
      if (ticket === latest.current) setError(messageOf(failure));
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, []);

  return { results, loading, error, search, reset };
}
