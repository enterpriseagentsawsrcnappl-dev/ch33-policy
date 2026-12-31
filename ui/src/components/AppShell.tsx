import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left menu. Order is the order users see. Check My Understanding sits at the bottom, outside the groups. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Gateway',
    items: [
      { to: '/', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/reference', label: 'API reference', icon: 'api' },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    items: [
      { to: '/kb/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/kb/about', label: 'About this Project', icon: 'about' },
      { to: '/kb/tools', label: 'Tools & Frameworks', icon: 'tools' },
      { to: '/kb/code', label: 'Code explainer', icon: 'code' },
    ],
  },
];

export const LEARN_ITEM: NavItem = { to: '/learn', label: 'Check My Understanding', icon: 'learn' };

function linkClass({ isActive }: { isActive: boolean }) {
  return `nav-link ${isActive ? 'nav-link-active' : ''}`;
}

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();
  const close = () => setNavOpen(false);

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="shield" size={20} />
          </span>
          <div>
            <strong>Tool Policy</strong>
            <span className="brand-sub">OPA-checked tool calls (ch33)</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to} end={item.end} className={linkClass} onClick={close}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink to={LEARN_ITEM.to} className={linkClass} onClick={close}>
            <Icon name={LEARN_ITEM.icon} />
            <span>{LEARN_ITEM.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            aria-expanded={navOpen}
            aria-controls="primary-nav"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip" title="Service">
              <span className="chip-label">Service</span> Tool Policy Gateway
            </span>
            <span className="chip chip-muted">API <code>/api</code> · Swagger <code>/docs</code></span>
          </div>
        </header>
        <main id="main" className="content" key={location.pathname} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
