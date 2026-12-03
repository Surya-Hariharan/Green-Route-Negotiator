import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { ProfileUpdate } from '@/api/types';

export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: ProfileUpdate) => api.updateMe(changes),
    onSuccess: (profile) => queryClient.setQueryData(['me'], profile),
  });
}
