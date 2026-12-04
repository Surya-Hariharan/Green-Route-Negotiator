/** Sign-in state and the one app setting. Signed-out identity is handled by the API client. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { api, messageOf, setSession } from '../api/client';
import type { Token, User } from '../api/types';

const TOKEN_KEY = 'greenroute.auth.token';
const USER_KEY = 'greenroute.auth.user';
const SETTINGS_KEY = 'greenroute.settings.v1';

interface Session {
  user: User | null;
  /** False until any stored sign-in has been restored, so a trip is never planned as the wrong person. */
  ready: boolean;
  busy: boolean;
  error: string | null;
  login: (identifier: string, password: string) => Promise<boolean>;
  register: (name: string, identifier: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
  speakAloud: boolean;
  setSpeakAloud: (on: boolean) => void;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakAloud, setSpeak] = useState(true);

  const logout = useCallback(async () => {
    setSession(null);
    setUser(null);
    setError(null);
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), AsyncStorage.removeItem(USER_KEY)]).catch(() => undefined);
  }, []);

  useEffect(() => {
    api.warmUp();
    void AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => raw && setSpeak(JSON.parse(raw).spokenRecommendations !== false))
      .catch(() => undefined);
    void (async () => {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!token) return;
        setSession(token, () => void logout()); // only a rejected token signs the user out
        const cached = await AsyncStorage.getItem(USER_KEY);
        if (cached) setUser(JSON.parse(cached));
        // Refresh in the background; a sleeping server must not end the session.
        api
          .me()
          .then(({ user: fresh }) => {
            setUser(fresh);
            void AsyncStorage.setItem(USER_KEY, JSON.stringify(fresh));
          })
          .catch(() => undefined);
      } finally {
        setReady(true);
      }
    })();
  }, [logout]);

  async function authenticate(call: () => Promise<Token>) {
    setBusy(true);
    setError(null);
    try {
      const result = await call();
      await SecureStore.setItemAsync(TOKEN_KEY, result.access_token);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(result.user));
      setSession(result.access_token, () => void logout());
      setUser(result.user);
      return true;
    } catch (failure) {
      setError(messageOf(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const value: Session = {
    user,
    ready,
    busy,
    error,
    login: (identifier, password) => authenticate(() => api.login({ identifier, password })),
    register: (name, identifier, password) => authenticate(() => api.signup({ name, identifier, password })),
    logout,
    clearError: useCallback(() => setError(null), []),
    speakAloud,
    setSpeakAloud: (on) => {
      setSpeak(on);
      void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ spokenRecommendations: on }));
    },
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within SessionProvider');
  return context;
}
