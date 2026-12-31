import type { ErrorEnvelope, Principal } from './types';

/** Base path of the API through the UI proxy (vite.config.ts strips the /api prefix). */
export const API_BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  principal?: Principal;
  body?: unknown;
}

/** Parses a JSON body. A body that is not JSON (for example a proxy error page) becomes null. */
function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * Calls the API. Identity travels in the X-Tenant-Id and X-User-Id headers, the same
 * headers the gateway sets in front of the real service. Errors use the {code, message} envelope.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.principal) {
    headers['X-Tenant-Id'] = options.principal.tenant_id;
    headers['X-User-Id'] = options.principal.user_id;
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  const data = parseBody(text);
  if (!response.ok) {
    const envelope = (data ?? {}) as Partial<ErrorEnvelope>;
    throw new ApiError(response.status, envelope.code ?? 'error', envelope.message ?? `HTTP ${response.status}`);
  }
  return data as T;
}
