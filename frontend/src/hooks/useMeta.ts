import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

/** What this deployment offers: its cities, and whether demo mode is on. */
export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: Infinity });
