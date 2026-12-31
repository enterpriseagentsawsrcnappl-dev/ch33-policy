import type { Principal } from '../api/types';

export interface DemoPrincipal extends Principal {
  label: string;
  note: string;
}

/** Synthetic callers from app/seed.py. The UI sends them as X-Tenant-Id and X-User-Id. */
export const DEMO_PRINCIPALS: DemoPrincipal[] = [
  { label: 'Ana (business user)', tenant_id: 't-acme', user_id: 'u-demo-ana', note: 'Permissions: runs:read, runs:create, knowledge:read' },
  { label: 'Raj (platform admin)', tenant_id: 't-acme', user_id: 'u-demo-raj', note: 'Adds tickets:write, payments:write, records:purge, policies:read' },
  { label: 'Lee (tenant t-globex)', tenant_id: 't-globex', user_id: 'u-demo-lee', note: 'Other tenant: sees none of the t-acme tools' },
];

export const DEFAULT_ARGUMENTS: Record<string, string> = {
  'knowledge.search': '{"query": "refund"}',
};
