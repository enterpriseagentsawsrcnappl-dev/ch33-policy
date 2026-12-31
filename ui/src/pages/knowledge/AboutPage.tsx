import { Icon } from '../../components/icons';
import { Kpi, PageHeader, Pill } from '../../components/ui';
import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PRD_PATH, PURPOSE } from '../../content/about';

export function AboutPage() {
  const met = ACCEPTANCE.filter((c) => c.status.startsWith('Met')).length;
  return (
    <>
      <PageHeader title="About this Project" subtitle="Chapter 33: Tool Security, MCP Security and Runtime Enforcement" />

      <div className="grid-3">
        <Kpi label="Acceptance criteria met" value={`${met} of ${ACCEPTANCE.length}`} tone="good" hint="by a named test or check" />
        <Kpi label="Implemented items" value={IMPLEMENTED.length} tone="info" hint="see the list below" />
        <Kpi label="Not exercised" value={NOT_EXERCISED.length} tone="warn" hint="listed from the README" />
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Purpose</h2>
        <p>{PURPOSE}</p>
        <p className="small muted">
          <Icon name="about" size={14} /> PRD: <code>{PRD_PATH}</code> (PRD-CH33-POLICY, status Proposed)
        </p>
      </section>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="card">
          <div className="card-head">
            <h2>What is implemented</h2>
            <Pill tone="good">{IMPLEMENTED.length} items</Pill>
          </div>
          <ul className="check-list">
            {IMPLEMENTED.map((item) => (
              <li key={item}>
                <Icon name="check" size={14} /> {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>What is not exercised</h2>
            <Pill tone="warn">from README</Pill>
          </div>
          <ul className="check-list warn-list">
            {NOT_EXERCISED.map((item) => (
              <li key={item}>
                <Icon name="x" size={14} /> {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }} aria-labelledby="ac-heading">
        <h2 id="ac-heading">Acceptance criteria (PRD section 8)</h2>
        <div className="table-wrap">
          <table className="criteria-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Criterion</th>
                <th scope="col">Status</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {ACCEPTANCE.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.text}</td>
                  <td>
                    <Pill tone={c.status.startsWith('Met') ? 'good' : 'warn'}>{c.status}</Pill>
                  </td>
                  <td className="small">{c.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
