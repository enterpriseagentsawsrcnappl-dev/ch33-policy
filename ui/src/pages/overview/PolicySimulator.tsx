import { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../api/client';
import type { DecisionOut, SimulateOut, ToolOut } from '../../api/types';
import { Icon } from '../../components/icons';
import { Banner, Loading, Pill } from '../../components/ui';
import { DEFAULT_ARGUMENTS, DEMO_PRINCIPALS, type DemoPrincipal } from '../../content/principals';

export interface SimulationRow {
  tool: string;
  decision: DecisionOut;
  would_execute: boolean;
}

/** Parses the arguments box. Returns an object, or an error message when the text is not a JSON object. */
export function parseArguments(text: string): { value: Record<string, unknown> } | { error: string } {
  try {
    const parsed: unknown = JSON.parse(text.trim() === '' ? '{}' : text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Arguments must be a JSON object, for example {"query": "refund"}.' };
    }
    return { value: parsed as Record<string, unknown> };
  } catch {
    return { error: 'Arguments are not valid JSON.' };
  }
}

function describe(err: unknown): string {
  if (err instanceof ApiError) return `${err.code}: ${err.message}`;
  return 'The API did not answer. Start the stack with docker compose up in the ch33 folder.';
}

export function PolicySimulator() {
  const [principalIndex, setPrincipalIndex] = useState(0);
  const principal: DemoPrincipal = DEMO_PRINCIPALS[principalIndex];
  const [tools, setTools] = useState<ToolOut[] | null>(null);
  const [toolsError, setToolsError] = useState<string | null>(null);
  const [toolName, setToolName] = useState('knowledge.search');
  const [argsText, setArgsText] = useState(DEFAULT_ARGUMENTS['knowledge.search']);
  const [result, setResult] = useState<SimulateOut | null>(null);
  const [matrix, setMatrix] = useState<SimulationRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTools(null);
    setToolsError(null);
    setResult(null);
    setMatrix(null);
    apiFetch<ToolOut[]>('/v1/tools', { principal })
      .then((list) => {
        if (cancelled) return;
        setTools(list);
        if (list.length > 0 && !list.some((t) => t.name === toolName)) setToolName(list[0].name);
      })
      .catch((err: unknown) => {
        if (!cancelled) setToolsError(describe(err));
      });
    return () => {
      cancelled = true;
    };
    // The tool list reloads when the caller changes; toolName is only a fallback choice.
  }, [principal.tenant_id, principal.user_id]);

  function pickTool(name: string) {
    setToolName(name);
    setArgsText(DEFAULT_ARGUMENTS[name] ?? '{}');
    setResult(null);
    setFormError(null);
    setRunError(null);
  }

  async function simulateOne() {
    const parsed = parseArguments(argsText);
    if ('error' in parsed) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    setRunError(null);
    setBusy(true);
    try {
      const out = await apiFetch<SimulateOut>(`/v1/tools/${encodeURIComponent(toolName)}/simulate`, {
        method: 'POST',
        principal,
        body: { arguments: parsed.value },
      });
      setResult(out);
    } catch (err) {
      setRunError(describe(err));
    } finally {
      setBusy(false);
    }
  }

  async function simulateAll() {
    if (!tools) return;
    setBusy(true);
    setRunError(null);
    try {
      const rows = await Promise.all(
        tools.map(async (t) => {
          const out = await apiFetch<SimulateOut>(`/v1/tools/${encodeURIComponent(t.name)}/simulate`, {
            method: 'POST',
            principal,
            body: { arguments: t.name in DEFAULT_ARGUMENTS ? JSON.parse(DEFAULT_ARGUMENTS[t.name]) : {} },
          });
          return { tool: t.name, decision: out.decision, would_execute: out.would_execute };
        }),
      );
      setMatrix(rows);
    } catch (err) {
      setRunError(describe(err));
    } finally {
      setBusy(false);
    }
  }

  const selected = tools?.find((t) => t.name === toolName);

  return (
    <section className="card simulator" aria-labelledby="sim-title">
      <div className="card-head">
        <h2 id="sim-title">Policy simulation</h2>
        <Pill tone="info">Simulate only: the tool never runs</Pill>
      </div>
      <p className="muted">
        Pick a caller and a tool. The gateway asks OPA for a decision and returns it. Nothing executes, so the
        result shows <code>executed: false</code> whatever the decision.
      </p>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="sim-principal">Caller</label>
          <select id="sim-principal" value={principalIndex} onChange={(e) => setPrincipalIndex(Number(e.target.value))}>
            {DEMO_PRINCIPALS.map((p, i) => (
              <option key={p.user_id} value={i}>{p.label}</option>
            ))}
          </select>
          <small className="hint">{principal.note}</small>
        </div>
        <div className="field">
          <label htmlFor="sim-tool">Tool</label>
          <select id="sim-tool" value={toolName} onChange={(e) => pickTool(e.target.value)} disabled={!tools || tools.length === 0}>
            {(tools ?? []).map((t) => (
              <option key={t.name} value={t.name}>{t.name}</option>
            ))}
          </select>
          {selected && <small className="hint">risk {selected.risk} · trust {selected.trust_level}</small>}
        </div>
        <div className="field span-2">
          <label htmlFor="sim-args">Arguments (JSON object)</label>
          <textarea id="sim-args" rows={3} value={argsText} onChange={(e) => setArgsText(e.target.value)} spellCheck={false} />
          {formError && <div className="field-error" role="alert">{formError}</div>}
        </div>
      </div>

      {toolsError && <Banner tone="bad">{toolsError}</Banner>}
      {tools === null && !toolsError && <Loading label="Loading the tool catalog" />}
      {tools !== null && tools.length === 0 && (
        <p className="muted">This caller sees no tools in its tenant. The gateway returns an empty catalog.</p>
      )}
      {runError && <Banner tone="bad">{runError}</Banner>}

      <div className="page-actions">
        <button type="button" className="btn btn-primary" onClick={simulateOne} disabled={busy || !tools || tools.length === 0}>
          <Icon name="send" size={16} /> {busy ? 'Deciding...' : 'Simulate this call'}
        </button>
        <button type="button" className="btn" onClick={simulateAll} disabled={busy || !tools || tools.length === 0}>
          <Icon name="refresh" size={16} /> Simulate every tool
        </button>
      </div>

      {result && (
        <div className="simulator-result" aria-live="polite" data-testid="sim-result">
          <div className="row">
            <span className={`decision-badge ${result.decision.decision === 'allow' ? 'decision-allow' : 'decision-deny'}`}>
              <Icon name={result.decision.decision === 'allow' ? 'check' : 'x'} />
              {result.decision.decision.toUpperCase()}
            </span>
            <span className="muted">executed: {String(result.executed)} · would execute: {String(result.would_execute)}</span>
          </div>
          <div>
            <span className="small muted">Reasons</span>
            <ul className="reason-list">
              {result.decision.reasons.length === 0 ? <li>no deny reasons</li> : result.decision.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>
          <p className="small muted">
            Policy version <code>{result.decision.policy_version}</code> · source <code>{result.decision.source}</code>
          </p>
        </div>
      )}

      {matrix && (
        <div className="simulator-result" aria-live="polite" data-testid="sim-matrix">
          <h3>Every tool for this caller</h3>
          <div className="matrix">
            {matrix.map((row) => (
              <div key={row.tool} className={`matrix-cell ${row.decision.decision === 'allow' ? 'is-allow' : 'is-deny'}`}>
                <span className="tool-name">{row.tool}</span>
                <Pill tone={row.decision.decision === 'allow' ? 'good' : 'bad'}>{row.decision.decision}</Pill>
                <span className="small muted">{row.decision.reasons.join(', ') || 'no deny reasons'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
