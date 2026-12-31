import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { NAV_GROUPS, LEARN_ITEM } from './components/AppShell';
import { fixtureOpenApi, json, mockFetch, TOOLS_ACME } from './test/mockFetch';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function routes() {
  return mockFetch({
    'GET /health/live': () => json({ status: 'ok' }),
    'GET /health/ready': () => json({ status: 'ready', policy_decision_point: 'up' }),
    'GET /v1/tools': () => json(TOOLS_ACME),
    'GET /v1/decisions': () => json([]),
    'GET /openapi.json': () => fixtureOpenApi(),
  });
}

const EXPECTED_HEADING: Record<string, RegExp> = {
  '/': /Tool Policy Gateway/,
  '/reference': /API reference/,
  '/kb/glossary': /Term glossary/,
  '/kb/about': /About this Project/,
  '/kb/tools': /Tools & Frameworks/,
  '/kb/code': /Code explainer/,
  '/learn': /Check My Understanding/,
};

describe('routing', () => {
  it('renders the page for every left-menu item', async () => {
    routes();
    const items = [...NAV_GROUPS.flatMap((g) => g.items), LEARN_ITEM];
    for (const item of items) {
      const { unmount } = renderAt(item.to);
      const heading = EXPECTED_HEADING[item.to];
      expect(heading, `no expectation for ${item.to}`).toBeDefined();
      await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument());
      unmount();
    }
  });

  it('keeps Check My Understanding at the bottom of the menu, after the groups', () => {
    routes();
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const footer = document.querySelector('.nav-footer')!;
    expect(nav.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(footer as HTMLElement).getByRole('link', { name: /check my understanding/i })).toBeInTheDocument();
  });

  it('lists the Knowledge Base items in order', () => {
    routes();
    renderAt('/');
    const kb = document.querySelector('[aria-labelledby="nav-knowledge"]') as HTMLElement;
    const labels = within(kb).getAllByRole('link').map((a) => a.textContent);
    expect(labels).toEqual(['Term glossary', 'About this Project', 'Tools & Frameworks', 'Code explainer']);
  });

  it('navigates from the menu when a link is clicked', async () => {
    routes();
    renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: 'Term glossary' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Term glossary/ })).toBeInTheDocument();
  });

  it('shows the not-found page for an unknown route', () => {
    routes();
    renderAt('/nope');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('switches Code explainer tabs', () => {
    routes();
    renderAt('/kb/code');
    fireEvent.click(screen.getByRole('tab', { name: 'Request flow' }));
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'panel-flow');
    expect(screen.getByText(/Identify the caller/)).toBeInTheDocument();
  });
});
