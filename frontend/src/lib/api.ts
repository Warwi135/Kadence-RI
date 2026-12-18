import type { ApiErrorPayload } from './types';

const configuredApiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
const localApiBase = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? `http://${window.location.hostname}:4000/api`
  : null;
export const apiBase = localApiBase ?? configuredApiBase;
let csrfToken: string | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string;

  constructor(status: number, payload: Partial<ApiErrorPayload>) {
    super(payload.message ?? 'Permintaan tidak dapat diproses.');
    this.status = status;
    this.code = payload.errorCode ?? 'REQUEST_FAILED';
    this.requestId = payload.requestId ?? '';
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!csrfToken) {
      const tokenResponse = await fetch(`${apiBase}/auth/csrf`, { credentials: 'include', cache: 'no-store' });
      const tokenBody = await tokenResponse.json() as { csrfToken?: string };
      csrfToken = tokenBody.csrfToken ?? null;
    }
    if (csrfToken) headers.set('x-csrf-token', csrfToken);
  }
  const response = await fetch(`${apiBase}${path}`, { ...init, method, headers, credentials: 'include', cache: 'no-store' });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as Partial<ApiErrorPayload>;
    throw new ApiError(response.status, payload);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const jsonBody = (value: unknown): string => JSON.stringify(value);

export const formatDate = (value: string | Date, locale = 'id-ID'): string => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
