import { useEffect, useMemo, useState } from 'react';
import type { OpenApiDocument } from '../../api/types';
import { Icon } from '../../components/icons';
import { Banner, Loading, PageHeader, Pill } from '../../components/ui';
import {
  documentedErrors,
  filterOperations,
  flattenOperations,
  groupByTag,
  requestModel,
  responseModel,
  type FlatOperation,
} from '../../lib/openapi';

/** Reads the raw OpenAPI document served by FastAPI (proxied at /openapi.json in dev and preview). */
export async function fetchOpenApi(fetchImpl: typeof fetch = fetch): Promise<OpenApiDocument> {
  const response = await fetchImpl('/openapi.json', { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`openapi.json returned HTTP ${response.status}`);
  return (await response.json()) as OpenApiDocument;
}

function OperationCard({ item }: { item: FlatOperation }) {
  const { op, method, path } = item;
  const params = (op.parameters ?? []).filter((p) => p.in === 'path');
  const req = requestModel(op);
  const res = responseModel(op);
  const errors = documentedErrors(op);
  return (
    <details className={`card op-card ${method === 'POST' ? 'op-post' : ''}`}>
      <summary className="op-summary">
        <span className={`method method-${method.toLowerCase()}`}>{method}</span>
        <code className="op-path">{path}</code>
        <span className="op-title">{op.summary}</span>
      </summary>
      <div className="op-body">
        {op.description && <p className="muted">{op.description}</p>}
        <dl className="op-meta">
          <dt>Tags</dt>
          <dd>{(op.tags ?? []).join(', ') || 'none'}</dd>
          <dt>Path parameters</dt>
          <dd>{params.length ? params.map((p) => p.name).join(', ') : 'none'}</dd>
          <dt>Request model</dt>
          <dd>{req ? <span className="model-chip">{req}</span> : 'no body'}</dd>
          <dt>Response model</dt>
          <dd>{res ? <span className="model-chip">{res}</span> : 'none'}</dd>
          <dt>Documented errors</dt>
          <dd>{errors.length ? errors.join(', ') : 'none'}</dd>
        </dl>
      </div>
    </details>
  );
}

export function ApiReferencePage() {
  const [doc, setDoc] = useState<OpenApiDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchOpenApi()
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the OpenAPI document.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const all = useMemo(() => (doc ? flattenOperations(doc) : []), [doc]);
  const shown = useMemo(() => filterOperations(all, query), [all, query]);
  const groups = useMemo(() => groupByTag(shown), [shown]);

  return (
    <>
      <PageHeader
        title="API reference"
        subtitle="Every operation in the FastAPI document, rendered from /openapi.json. Expand a row for its models and errors."
        actions={
          <a className="btn btn-primary" href="/docs" target="_blank" rel="noreferrer">
            <Icon name="api" size={16} /> Open Swagger UI (/docs)
          </a>
        }
      />

      {error && <Banner tone="bad">{error}. Start the API (docker compose up) and reload.</Banner>}
      {!doc && !error && <Loading label="Loading the OpenAPI document" />}

      {doc && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-head">
              <h2>{doc.info?.title ?? 'API'}</h2>
              <div className="chips">
                <span className="chip">version {doc.info?.version ?? '?'}</span>
                <Pill tone="info">{all.length} operations</Pill>
                <Pill tone="neutral">showing {shown.length}</Pill>
              </div>
            </div>
            <p className="muted">{doc.info?.description}</p>
            <div className="search-box">
              <Icon name="search" size={16} />
              <input
                type="search"
                aria-label="Filter operations"
                placeholder="Filter by method, path, summary or tag"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          {groups.length === 0 && <p className="empty-state">No operation matches this filter.</p>}
          {groups.map(([tag, items]) => (
            <section key={tag} className="api-group" aria-labelledby={`tag-${tag}`} style={{ marginBottom: 18 }}>
              <h2 id={`tag-${tag}`} className="api-tag">{tag}</h2>
              {items.map((item) => (
                <OperationCard key={`${item.method} ${item.path}`} item={item} />
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}
