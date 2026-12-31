import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';
import type { DecisionLogOut, ReadyOut, ToolOut } from '../../api/types';
import { Icon } from '../../components/icons';
import { Kpi, PageHeader, Pill } from '../../components/ui';
import { DEMO_PRINCIPALS } from '../../content/principals';
import { PURPOSE } from '../../content/about';
import { ArchitectureFlow } from './ArchitectureFlow';
import { PolicySimulator } from './PolicySimulator';

interface Status {
  live: boolean | null;
  ready: boolean | null;
  tools: number | null;
  executable: number | null;
  decisions: number | null;
}

const EMPTY: Status = { live: null, ready: null, tools: null, executable: null, decisions: null };

/** Reads the four status cards. Each value is null until its call answers, and false when it fails. */
async function loadStatus(): Promise<Status> {
  const caller = DEMO_PRINCIPALS[0];
  const [live, ready, tools, decisions] = await Promise.allSettled([
    apiFetch<{ status: string }>('/health/live'),
    apiFetch<ReadyOut>('/health/ready'),
    apiFetch<ToolOut[]>('/v1/tools', { principal: caller }),
    apiFetch<DecisionLogOut[]>('/v1/decisions?limit=200', { principal: caller }),
  ]);
  const toolList = tools.status === 'fulfilled' ? tools.value : null;
  return {
    live: live.status === 'fulfilled',
    ready: ready.status === 'fulfilled' && ready.value.status === 'ready',
    tools: toolList ? toolList.length : null,
    executable: toolList ? toolList.filter((t) => t.executable).length : null,
    decisions: decisions.status === 'fulfilled' ? decisions.value.length : null,
  };
}

export function OverviewPage() {
  const [status, setStatus] = useState<Status>(EMPTY);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    loadStatus()
      .then(setStatus)
      .catch(() => setStatus({ live: false, ready: false, tools: null, executable: null, decisions: null }))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const label = (v: boolean | null) => (v === null ? '...' : v ? 'Up' : 'Down');
  const tone = (v: boolean | null): 'good' | 'bad' | 'info' => (v === null ? 'info' : v ? 'good' : 'bad');

  return (
    <>
      <PageHeader
        title="Tool Policy Gateway"
        subtitle={PURPOSE}
        actions={
          <button type="button" className="btn btn-ghost" onClick={refresh} disabled={loading}>
            <Icon name="refresh" size={16} /> {loading ? 'Checking...' : 'Refresh status'}
          </button>
        }
      />

      <div className="grid-4">
        <Kpi label="API" value={label(status.live)} tone={tone(status.live)} hint="GET /health/live" />
        <Kpi
          label="Decision point (OPA)"
          value={label(status.ready)}
          tone={tone(status.ready)}
          hint="GET /health/ready; 503 means every call is denied"
        />
        <Kpi label="Catalog tools (t-acme)" value={status.tools ?? '...'} hint={status.executable === null ? '' : `${status.executable} with an executor`} />
        <Kpi label="Decisions logged" value={status.decisions ?? '...'} hint="GET /v1/decisions, tenant-scoped" />
      </div>

      <section className="card flow-card" aria-labelledby="flow-heading" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2 id="flow-heading">How a tool call is decided</h2>
          <Pill tone="info">Fail closed</Pill>
        </div>
        <ArchitectureFlow />
        <div className="flow-legend">
          <span style={{ ['--c' as string]: 'var(--accent)' }}>Gateway and OPA</span>
          <span style={{ ['--c' as string]: 'var(--good)' }}>Allow: runs the executor</span>
          <span style={{ ['--c' as string]: 'var(--bad)' }}>Deny or outage: 403</span>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>
          <Icon name="shield" size={14} /> Routes: <code>POST /api/v1/tools/{'{name}'}/simulate</code> decides only;{' '}
          <code>POST /api/v1/tools/{'{name}'}/invoke</code> runs the executor on allow. The API reference lists every operation.
        </p>
      </section>

      <div style={{ marginTop: 16 }}>
        <PolicySimulator />
      </div>

    </>
  );
}
