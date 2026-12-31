import { useState } from 'react';
import { Icon } from '../../components/icons';
import { PageHeader } from '../../components/ui';
import { LAYOUT, REQUEST_FLOW, TEST_MAP } from '../../content/codeExplainer';

type TabId = 'layout' | 'flow' | 'tests';

const TABS: { id: TabId; label: string }[] = [
  { id: 'layout', label: 'File by file' },
  { id: 'flow', label: 'Request flow' },
  { id: 'tests', label: 'Tests' },
];

export function CodeExplainerPage() {
  const [tab, setTab] = useState<TabId>('layout');

  return (
    <>
      <PageHeader title="Code explainer" subtitle="How the code is laid out, and what one simulate request does. Excerpts are copied from the repository." />

      <div className="tabbar" role="tablist" aria-label="Code explainer sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={`tab ${tab === t.id ? 'tab-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'layout' && (
        <section role="tabpanel" id="panel-layout" aria-labelledby="tab-layout" className="grid-2">
          {LAYOUT.map((f) => (
            <article key={f.path} className="card file-card">
              <h3><Icon name="code" size={16} /> <code>{f.path}</code></h3>
              <p>{f.role}</p>
              {f.excerpt && (
                <>
                  <p className="excerpt-label">Excerpt from {f.excerpt.file}</p>
                  <pre className="code-block"><code>{f.excerpt.lines.join('\n')}</code></pre>
                </>
              )}
            </article>
          ))}
        </section>
      )}

      {tab === 'flow' && (
        <section role="tabpanel" id="panel-flow" aria-labelledby="tab-flow" className="card">
          <h2>POST /v1/tools/{'{name}'}/simulate</h2>
          <p className="muted">The invoke route follows steps 1 to 6 and then runs the executor on allow (step 7 is where simulate stops).</p>
          <ol className="flow-steps" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 14, marginTop: 14 }}>
            {REQUEST_FLOW.map((s, i) => (
              <li key={s.step} className="step-card" style={{ animationDelay: `${i * 80}ms` }}>
                <span className="step-num" aria-hidden="true">{s.step}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.detail}</p>
                  <p className="small muted"><code>{s.where}</code></p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {tab === 'tests' && (
        <section role="tabpanel" id="panel-tests" aria-labelledby="tab-tests" className="grid-2">
          {TEST_MAP.map((t) => (
            <article key={t.file} className="card">
              <h3><code>{t.file}</code></h3>
              <p>{t.covers}</p>
            </article>
          ))}
          <p className="small muted">Run with <code>pytest -q tests/unit</code>. The Rego suite runs when opa is on PATH.</p>
        </section>
      )}
    </>
  );
}
