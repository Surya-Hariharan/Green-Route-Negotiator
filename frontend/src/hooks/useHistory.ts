import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

export const useHistory = () => useQuery({ queryKey: ['history'], queryFn: api.history });
