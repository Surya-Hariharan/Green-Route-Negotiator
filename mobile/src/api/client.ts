import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type * as T from './types';

const CONFIGURED_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 25_000;

let manualUrl: string | null = null; // development only
let token: string | null = null;
let onExpired: () => void = () => undefined;

export function setManualBaseUrl(url: string) {
  manualUrl = url;
}

/** EXPO_PUBLIC_API_URL in builds; in development, the machine running Metro. */
export function getBaseUrl(): string {
  if (manualUrl) return manualUrl;
  if (CONFIGURED_URL) return CONFIGURED_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') return `http://${host}:8000`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';
}

const ANON_TOKEN_KEY = 'greenroute.anonymous.token';
let anonymous: Promise<string> | null = null;

/** Signed-out devices act under a token the server issued to them, kept for as long as it is accepted. */
function anonymousToken(): Promise<string> {
  anonymous ??= (async () => {
    const stored = await SecureStore.getItemAsync(ANON_TOKEN_KEY).catch(() => null);
    if (stored) return stored;
    const { access_token } = await send<{ access_token: string }>('/auth/anonymous', undefined, 'POST', DEFAULT_TIMEOUT_MS, null);
    await SecureStore.setItemAsync(ANON_TOKEN_KEY, access_token).catch(() => undefined);
    return access_token;
  })().catch((failure) => {
    anonymous = null;
    throw failure;
  });
  return anonymous;
}

async function forgetAnonymousToken() {
  anonymous = null;
  await SecureStore.deleteItemAsync(ANON_TOKEN_KEY).catch(() => undefined);
}

const isPublic = (path: string) => path === '/health' || path === '/meta' || path.startsWith('/auth/');
const needsAccount = (path: string) => path.startsWith('/users/') || path.startsWith('/rides/');

export function setSession(next: string | null, expired?: () => void) {
  token = next;
  if (expired) onExpired = expired;
}

export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

async function request<R>(path: string, body?: object | FormData, method = body ? 'POST' : 'GET', timeoutMs = DEFAULT_TIMEOUT_MS): Promise<R> {
  if (isPublic(path)) return send<R>(path, body, method, timeoutMs, null);
  // Account routes must not fall back: their 401 would throw away the device's anonymous identity.
  if (needsAccount(path)) return send<R>(path, body, method, timeoutMs, token);
  if (token) return send<R>(path, body, method, timeoutMs, token);
  try {
    return await send<R>(path, body, method, timeoutMs, await anonymousToken());
  } catch (failure) {
    if (!(failure instanceof ApiError) || failure.status !== 401) throw failure;
    await forgetAnonymousToken(); // the server no longer accepts it; ask for a new one, once
    return send<R>(path, body, method, timeoutMs, await anonymousToken());
  }
}

async function send<R>(path: string, body: object | FormData | undefined, method: string, timeoutMs: number, bearer: string | null): Promise<R> {
  const base = getBaseUrl();
  const multipart = body instanceof FormData; // the runtime must set the multipart boundary itself
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${base}/api/v1${path}`, {
      method,
      headers,
      signal: controller.signal,
      body: multipart ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      controller.signal.aborted
        ? 'The server is taking too long. It may be waking up; please try again.'
        : `Could not reach the server at ${base}. Check that it is running and reachable from this device.`,
    );
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && bearer && bearer === token) onExpired();
    const detail = Array.isArray(data?.detail) ? data.detail[0]?.msg : data?.detail;
    throw new ApiError(data?.message ?? detail ?? `Request failed (HTTP ${response.status}).`, response.status);
  }
  return data as R;
}

const trip = (id: string, action: string) => `/trips/${encodeURIComponent(id)}/${action}`;

export const api = {
  health: () => request<{ status: string }>('/health'),
  warmUp: () => void request('/health').catch(() => undefined),

  signup: (body: { identifier: string; password: string; name: string }) => request<T.Token>('/auth/signup', body),
  login: (body: { identifier: string; password: string }) => request<T.Token>('/auth/login', body),
  meta: () => request<T.Meta>('/meta'),
  searchPlaces: (query: string) => request<T.Place[]>(`/places/search?q=${encodeURIComponent(query)}`),
  me: () => request<{ user: T.User }>('/users/me'),
  deleteMe: () => request<null>('/users/me', undefined, 'DELETE'),
  preference: () => request<T.LearnedPreference>('/users/me/preference'),

  baseline: (body: T.BaselineRequest) => request<T.Baseline>('/trips/baseline', body),
  select: (id: string, selected_mode: T.TravelMode) => request<T.Selection>(trip(id, 'selection'), { selected_mode }),
  surge: (id: string) => request<T.Surge>(trip(id, 'condition-change'), undefined, 'POST'),
  negotiation: (id: string) => request<T.Negotiation>(trip(id, 'negotiation'), undefined, 'POST'),
  explanation: (id: string, objection_category?: T.Objection) =>
    request<T.Explanation>(trip(id, 'explanation'), { objection_category }),

  cooperation: (id: string) => request<T.Cooperation>(trip(id, 'cooperation'), undefined, 'POST'),
  requestRide: (body: { offer_id: string; trip_id: string }) => request<T.RequestState>('/rides/requests', body),
  myRequests: () => request<T.OutgoingRequest[]>('/rides/requests/mine'),
  withdrawRequest: (id: string) => request<null>(`/rides/requests/${encodeURIComponent(id)}`, undefined, 'DELETE'),
  decideRequest: (id: string, accept: boolean) => request<null>(`/rides/requests/${encodeURIComponent(id)}/decision`, { accept }),
  publishRide: (body: T.RideOfferRequest) => request<T.OfferView>('/rides/offers', body),
  myOffers: () => request<T.OfferView[]>('/rides/offers/mine'),
  cancelOffer: (id: string) => request<null>(`/rides/offers/${encodeURIComponent(id)}`, undefined, 'DELETE'),

  transcribe(uri: string) {
    const form = new FormData();
    // React Native streams {uri, name, type} from disk.
    form.append('file', { uri, name: 'utterance.m4a', type: 'audio/m4a' } as unknown as Blob);
    return request<{ transcript: string }>('/voice/transcribe', form, 'POST', 45_000);
  },
  interpret: (body: { transcript: string; device_lon?: number; device_lat?: number }) =>
    request<T.Interpretation>('/voice/interpret', body),
  narrate: (body: { trip_id: string; destination_label?: string; spoken_priority?: T.Priority }) =>
    request<T.Narration>('/voice/narrate', body),
};
