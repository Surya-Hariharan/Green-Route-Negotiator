/** What this deployment offers: its cities, and whether demo mode is on. Fetched once, retried if it failed. */
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Meta } from '../api/types';

let pending: Promise<Meta> | null = null;

export function loadMeta(): Promise<Meta> {
  pending ??= api.meta().catch((failure) => {
    pending = null;
    throw failure;
  });
  return pending;
}

/** undefined while loading, null if the server could not be asked. */
export function useMeta(): Meta | null | undefined {
  const [meta, setMeta] = useState<Meta | null>();
  useEffect(() => {
    let live = true;
    loadMeta().then(
      (found) => live && setMeta(found),
      () => live && setMeta(null),
    );
    return () => {
      live = false;
    };
  }, []);
  return meta;
}
