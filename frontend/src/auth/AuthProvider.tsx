/**
 * Session state. The last profile is cached so pages render at once while a sleeping server wakes,
 * and the token is only discarded when the server actually rejects it.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, AUTH_EXPIRED, token } from '@/api/client';
import type { Profile } from '@/api/types';
import { AuthContext } from './useAuth';

const CACHE_KEY = 'greenroute_profile';

function cachedProfile(): Profile | undefined {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '') as Profile;
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signedIn, setSignedIn] = useState(() => token.get() !== null);

  const me = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    enabled: signedIn,
    initialData: () => (token.get() ? cachedProfile() : undefined),
    initialDataUpdatedAt: 0,
    retry: (count, error) => count < 4 && (error as ApiError).status !== 401,
  });

  useEffect(() => {
    if (me.data) localStorage.setItem(CACHE_KEY, JSON.stringify(me.data));
  }, [me.data]);

  const signOut = useCallback(() => {
    token.clear();
    localStorage.removeItem(CACHE_KEY);
    setSignedIn(false);
    queryClient.clear(); // never show one account's data to the next
  }, [queryClient]);

  useEffect(() => {
    window.addEventListener(AUTH_EXPIRED, signOut);
    return () => window.removeEventListener(AUTH_EXPIRED, signOut);
  }, [signOut]);

  const signIn = async (accessToken: string) => {
    queryClient.clear();
    localStorage.removeItem(CACHE_KEY);
    token.set(accessToken);
    await queryClient.fetchQuery({ queryKey: ['me'], queryFn: api.me });
    setSignedIn(true);
  };

  return (
    <AuthContext.Provider
      value={{
        profile: signedIn ? me.data : undefined,
        signedIn,
        error: me.error,
        signIn,
        signOut,
        retry: () => void me.refetch(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
