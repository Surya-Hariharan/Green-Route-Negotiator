import { z, type ZodType } from 'zod';
import * as T from './types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '');
const TOKEN_KEY = 'greenroute_access_token';
export const AUTH_EXPIRED = 'greenroute:auth-expired';

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (value: string) => localStorage.setItem(TOKEN_KEY, value),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/** Domain errors carry `message`; auth errors carry `detail`; validation errors carry a `detail` list. */
async function errorFrom(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  const detail = Array.isArray(body?.detail)
    ? body.detail.map((d: { loc?: string[]; msg?: string }) => `${d.loc?.at(-1) ?? 'input'}: ${d.msg}`).join('; ')
    : body?.detail;
  const fallback = response.status >= 500 ? 'The GreenRoute server is unavailable. Please retry.' : 'Request failed.';
  return new ApiError(body?.message ?? detail ?? fallback, response.status);
}

async function send(path: string, method = 'GET', body?: unknown, timeoutMs = 60_000): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const bearer = token.get();
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  let response: Response;
  try {
    response = await fetch(BASE_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
    throw new ApiError(timedOut ? 'The request took too long.' : 'Could not reach the GreenRoute server.');
  }
  if (!response.ok) {
    if (response.status === 401 && bearer) window.dispatchEvent(new Event(AUTH_EXPIRED));
    throw await errorFrom(response);
  }
  return response;
}

async function request<S extends ZodType>(schema: S, path: string, method = 'GET', body?: unknown): Promise<z.output<S>> {
  const json = await (await send(path, method, body)).json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.error('API contract mismatch', path, parsed.error.issues);
    throw new ApiError('The server sent an unexpected response.');
  }
  return parsed.data;
}

const trip = (id: string, action: string) => `/trips/${encodeURIComponent(id)}/${action}`;

/** Social sign-in is a page visit, not a request: the server redirects to the provider and back. */
export const socialSignInUrl = (provider: string) => `${BASE_URL}/auth/oauth/${provider}`;

export const api = {
  /** Fire-and-forget: starts waking a sleeping server as soon as the app loads. */
  warmUp: () => void send('/health').catch(() => undefined),
  signup: (body: {
    identifier: string;
    password: string;
    name?: string;
    first_name?: string;
    last_name?: string;
    phone_code?: string;
    phone_number?: string;
  }) => request(T.TokenSchema, '/auth/signup', 'POST', body),
  login: (body: { identifier: string; password: string }) => request(T.TokenSchema, '/auth/login', 'POST', body),
  socialSession: () => request(T.TokenSchema, '/auth/oauth/session', 'POST'),
  meta: () => request(T.MetaSchema, '/meta'),
  searchPlaces: (query: string) => request(z.array(T.PlaceSchema), `/places/search?q=${encodeURIComponent(query)}`),
  me: () => request(T.ProfileSchema, '/users/me'),
  deleteMe: async () => void (await send('/users/me', 'DELETE')),
  updateMe: (body: T.ProfileUpdate) => request(T.ProfileSchema, '/users/me', 'PUT', body),
  history: () => request(z.array(T.JourneySchema), '/users/me/history'),
  impact: () => request(T.ImpactSchema, '/users/me/impact'),
  baseline: (body: T.BaselineRequest) => request(T.BaselineSchema, '/trips/baseline', 'POST', body),
  stored: (id: string) => request(T.StoredTripSchema, `/trips/${encodeURIComponent(id)}`),
  surge: (id: string) => request(T.SurgeSchema, trip(id, 'condition-change'), 'POST'),
  select: (id: string, body: T.SelectionRequest) => request(T.SelectionSchema, trip(id, 'selection'), 'POST', body),
  negotiation: (id: string) => request(T.NegotiationSchema, trip(id, 'negotiation'), 'POST'),
  cooperation: (id: string) => request(T.CooperationSchema, trip(id, 'cooperation'), 'POST'),
  requestRide: (body: { offer_id: string; trip_id: string }) => request(T.RequestStateSchema, '/rides/requests', 'POST', body),
  myRequests: () => request(z.array(T.OutgoingRequestSchema), '/rides/requests/mine'),
  withdrawRequest: async (id: string) => void (await send(`/rides/requests/${encodeURIComponent(id)}`, 'DELETE')),
  decideRequest: async (id: string, accept: boolean) =>
    void (await send(`/rides/requests/${encodeURIComponent(id)}/decision`, 'POST', { accept })),
  publishRide: (body: T.RideOfferRequest) => request(T.OfferSchema, '/rides/offers', 'POST', body),
  myOffers: () => request(z.array(T.OfferSchema), '/rides/offers/mine'),
  cancelOffer: async (id: string) => void (await send(`/rides/offers/${encodeURIComponent(id)}`, 'DELETE')),
  explanation: (id: string, objection?: T.Objection) =>
    request(T.ExplanationSchema, trip(id, 'explanation'), 'POST', { objection_category: objection }),
  speechStatus: () => request(T.SpeechStatusSchema, '/speech/status'),
  async speech(text: string): Promise<Blob> {
    const blob = await (await send('/speech/narrate', 'POST', { text }, 25_000)).blob();
    if (!blob.type.startsWith('audio/')) throw new ApiError('The server did not return audio.');
    return blob;
  },
};
