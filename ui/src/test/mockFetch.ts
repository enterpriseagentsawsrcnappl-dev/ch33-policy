import { vi } from 'vitest';
import openapi from './openapi.json';

export interface MockCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

export const TOOLS_ACME = [
  { name: 'knowledge.search', tenant_id: 't-acme', risk: 'read_only', required_permissions: ['runs:read'], enabled: true, trust_level: 'first_party', executable: true },
  { name: 'partner.lookup', tenant_id: 't-acme', risk: 'read_only', required_permissions: ['runs:read'], enabled: true, trust_level: 'untrusted', executable: false },
  { name: 'ticket.create', tenant_id: 't-acme', risk: 'internal_write', required_permissions: ['runs:create', 'tickets:write'], enabled: true, trust_level: 'first_party', executable: false },
];

export const ALLOW = { executed: false, would_execute: true, decision: { decision: 'allow', reasons: [], policy_version: '2026.12.1', source: 'opa' } };
export const DENY = {
  executed: false,
  would_execute: false,
  decision: { decision: 'deny', reasons: ['untrusted_tool'], policy_version: '2026.12.1', source: 'opa' },
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export function fixtureOpenApi(): Response {
  return json(openapi);
}

/**
 * Replaces global fetch. `routes` maps "METHOD path" (path without the /api prefix) to a handler.
 * Unmatched requests fail the test so a page cannot call an endpoint nobody mocked.
 */
export function mockFetch(routes: Record<string, (call: MockCall) => Response>) {
  const calls: MockCall[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = url.replace(/^\/api/, '').split('?')[0];
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    const call: MockCall = { url, method, headers, body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const key = `${method} ${path}`;
    const handler = routes[key] ?? routes[path];
    if (!handler) throw new Error(`Unmocked request: ${key}`);
    return handler(call);
  });
  vi.stubGlobal('fetch', impl);
  return { calls, impl };
}
