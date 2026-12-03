/** The session context and the hooks that read it. */
import { createContext, useContext } from 'react';
import type { Profile } from '@/api/types';

export interface Auth {
  profile: Profile | undefined;
  signedIn: boolean;
  error: Error | null;
  signIn: (accessToken: string) => Promise<void>;
  signOut: () => void;
  retry: () => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

/** For pages behind the auth guard, where the profile is guaranteed. */
export function useProfile(): Profile {
  const { profile } = useAuth();
  if (!profile) throw new Error('useProfile used outside a protected page');
  return profile;
}
