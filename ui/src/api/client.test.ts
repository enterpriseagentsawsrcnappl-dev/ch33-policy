import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch } from './client';
import { json, mockFetch } from '../test/mockFetch';

afterEach(() => vi.unstubAllGlobals());

describe('apiFetch', () => {
  it('sends the caller identity as headers, not in the body', async () => {
    const { calls } = mockFetch({ 'POST /v1/tools/x/simulate': () => json({ ok: true }) });
    await apiFetch('/v1/tools/x/simulate', {
      method: 'POST',
      principal: { tenant_id: 't-acme', user_id: 'u-demo-ana' },
      body: { arguments: {} },
    });
    expect(calls[0].url).toBe('/api/v1/tools/x/simulate');
    expect(calls[0].headers['X-Tenant-Id']).toBe('t-acme');
    expect(calls[0].headers['X-User-Id']).toBe('u-demo-ana');
    expect(calls[0].body).toEqual({ arguments: {} });
  });

  it('turns the {code, message} envelope into an ApiError', async () => {
    mockFetch({ 'GET /v1/tools': () => json({ code: 'unauthenticated', message: 'unknown principal' }, 401) });
    await expect(apiFetch('/v1/tools')).rejects.toMatchObject({ status: 401, code: 'unauthenticated' });
    await expect(apiFetch('/v1/tools')).rejects.toBeInstanceOf(ApiError);
  });

  it('falls back to HTTP status when the body is not the envelope', async () => {
    mockFetch({ 'GET /health/ready': () => new Response('down', { status: 503 }) });
    await expect(apiFetch('/health/ready')).rejects.toMatchObject({ status: 503, code: 'error' });
  });

  it('returns null for an empty successful body', async () => {
    mockFetch({ 'GET /health/live': () => new Response('', { status: 200 }) });
    await expect(apiFetch('/health/live')).resolves.toBeNull();
  });
});
