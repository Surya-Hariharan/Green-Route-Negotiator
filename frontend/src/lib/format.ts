import type { Journey } from '@/api/types';

export const journeyTime = (j: Journey) =>
  j.created_at ? new Date(j.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
