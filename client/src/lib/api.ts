import type { ApiFailureResponse, ApiSuccessResponse } from '@quizpulse/shared';
import { useAuthStore } from '@/store/auth.store';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ path?: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const json = (await res.json()) as ApiSuccessResponse<T> | ApiFailureResponse;
  if (!res.ok || !json.success) {
    const err = (json as ApiFailureResponse).error;
    throw new ApiClientError(
      res.status,
      err?.code ?? 'INTERNAL_ERROR',
      err?.message ?? 'Request failed',
      err?.details,
    );
  }
  return json.data;
}

async function fetchWithAuthRetry(path: string, init: RequestInit = {}): Promise<Response> {
  const { accessToken } = useAuthStore.getState();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && path !== '/auth/refresh' && path !== '/auth/login') {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      credentials: 'include',
    });

    if (refreshRes.ok) {
      const refreshed = (await refreshRes.json()) as ApiSuccessResponse<{
        accessToken: string;
        user: NonNullable<ReturnType<typeof useAuthStore.getState>['user']>;
      }>;
      if (refreshed.success) {
        useAuthStore.getState().setSession(refreshed.data.accessToken, refreshed.data.user);
        headers.set('Authorization', `Bearer ${refreshed.data.accessToken}`);
        return fetch(`${API_BASE}${path}`, {
          ...init,
          headers,
          credentials: 'include',
        });
      }
    } else {
      useAuthStore.getState().clearSession();
    }
  }

  return res;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithAuthRetry(path, init);
  return parseResponse<T>(res);
}

export async function apiFetchText(path: string, init: RequestInit = {}): Promise<string> {
  const res = await fetchWithAuthRetry(path, init);
  if (!res.ok) {
    throw new ApiClientError(res.status, 'EXPORT_FAILED', `Export failed (${res.status})`);
  }
  return res.text();
}
