import { PageHeader } from '../../components/ui';
import { TOOLS, type ToolEntry } from '../../content/tools';

const GROUP_ORDER: ToolEntry['group'][] = ['Backend', 'Policy', 'Data', 'Frontend', 'Testing', 'Packaging'];

export function ToolsPage() {
  return (
    <>
      <PageHeader
        title="Tools & Frameworks"
        subtitle={`${TOOLS.length} tools, libraries and services used by this project, with the version pinned in the repository.`}
      />
      {GROUP_ORDER.map((group) => {
        const items = TOOLS.filter((t) => t.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} className="tool-group" aria-labelledby={`grp-${group}`} style={{ marginBottom: 18 }}>
            <h2 id={`grp-${group}`} className="api-tag">{group}</h2>
            <div className="grid-3">
              {items.map((t, i) => (
                <article key={t.name} className="card tool-card" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="card-head">
                    <h3>{t.name}</h3>
                    <span className="chip">{t.version}</span>
                  </div>
                  <p>{t.role}</p>
                  <p className="small muted">Source: {t.source}</p>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
