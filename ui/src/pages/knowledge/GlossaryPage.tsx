import { useMemo, useState } from 'react';
import { Icon } from '../../components/icons';
import { PageHeader } from '../../components/ui';
import { GLOSSARY } from '../../content/glossary';

export function GlossaryPage() {
  const [query, setQuery] = useState('');
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((g) => `${g.term} ${g.definition} ${g.location}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <>
      <PageHeader title="Term glossary" subtitle={`${GLOSSARY.length} terms from this project, each with the file where it appears.`} />
      <div className="search-box" style={{ marginBottom: 16 }}>
        <Icon name="search" size={16} />
        <input type="search" aria-label="Search terms" placeholder="Search terms" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {items.length === 0 && <p className="empty-state">No term matches.</p>}
      <div className="grid-2">
        {items.map((g, i) => (
          <article key={g.term} className="card glossary-card" style={{ animationDelay: `${i * 30}ms` }}>
            <h2 className="glossary-term">{g.term}</h2>
            <p>{g.definition}</p>
            <p className="small muted">
              <Icon name="code" size={14} /> <code className="file-path">{g.location}</code>
            </p>
          </article>
        ))}
      </div>
    </>
  );
}
