import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PolicySimulator, parseArguments } from './PolicySimulator';
import { ALLOW, DENY, TOOLS_ACME, json, mockFetch } from '../../test/mockFetch';

describe('parseArguments', () => {
  it('accepts an object and treats blank text as an empty object', () => {
    expect(parseArguments('{"query":"refund"}')).toEqual({ value: { query: 'refund' } });
    expect(parseArguments('   ')).toEqual({ value: {} });
  });

  it('rejects invalid JSON and non-object JSON', () => {
    expect(parseArguments('{bad')).toEqual({ error: 'Arguments are not valid JSON.' });
    expect('error' in parseArguments('[1,2]')).toBe(true);
    expect('error' in parseArguments('42')).toBe(true);
  });
});

describe('PolicySimulator', () => {
  it('shows the allow decision and never claims execution', async () => {
    const { calls } = mockFetch({
      'GET /v1/tools': () => json(TOOLS_ACME),
      'POST /v1/tools/knowledge.search/simulate': () => json(ALLOW),
    });
    render(<PolicySimulator />);
    await screen.findByRole('option', { name: 'knowledge.search' });
    fireEvent.click(screen.getByRole('button', { name: /simulate this call/i }));
    const result = await screen.findByTestId('sim-result');
    expect(result).toHaveTextContent('ALLOW');
    expect(result).toHaveTextContent('executed: false');
    expect(result).toHaveTextContent('2026.12.1');
    const sim = calls.find((c) => c.url.endsWith('/simulate'))!;
    expect(sim.headers['X-Tenant-Id']).toBe('t-acme');
    expect(sim.body).toEqual({ arguments: { query: 'refund' } });
  });

  it('shows the deny decision with its reasons', async () => {
    mockFetch({
      'GET /v1/tools': () => json(TOOLS_ACME),
      'POST /v1/tools/knowledge.search/simulate': () => json(DENY),
    });
    render(<PolicySimulator />);
    await screen.findByRole('option', { name: 'knowledge.search' });
    fireEvent.click(screen.getByRole('button', { name: /simulate this call/i }));
    const result = await screen.findByTestId('sim-result');
    expect(result).toHaveTextContent('DENY');
    expect(result).toHaveTextContent('untrusted_tool');
  });

  it('does not call the API when the arguments are not valid JSON', async () => {
    const { calls } = mockFetch({ 'GET /v1/tools': () => json(TOOLS_ACME) });
    render(<PolicySimulator />);
    await screen.findByRole('option', { name: 'knowledge.search' });
    fireEvent.change(screen.getByLabelText(/arguments/i), { target: { value: '{oops' } });
    fireEvent.click(screen.getByRole('button', { name: /simulate this call/i }));
    expect(await screen.findByText('Arguments are not valid JSON.')).toBeInTheDocument();
    expect(calls.some((c) => c.url.endsWith('/simulate'))).toBe(false);
  });

  it('simulates every tool and shows one cell per tool', async () => {
    mockFetch({
      'GET /v1/tools': () => json(TOOLS_ACME),
      'POST /v1/tools/knowledge.search/simulate': () => json(ALLOW),
      'POST /v1/tools/partner.lookup/simulate': () => json(DENY),
      'POST /v1/tools/ticket.create/simulate': () => json(DENY),
    });
    render(<PolicySimulator />);
    await screen.findByRole('option', { name: 'knowledge.search' });
    fireEvent.click(screen.getByRole('button', { name: /simulate every tool/i }));
    const matrix = await screen.findByTestId('sim-matrix');
    expect(matrix.querySelectorAll('.matrix-cell')).toHaveLength(3);
    expect(matrix).toHaveTextContent('allow');
    expect(matrix).toHaveTextContent('deny');
  });

  it('shows the API error envelope when a call fails', async () => {
    mockFetch({
      'GET /v1/tools': () => json(TOOLS_ACME),
      'POST /v1/tools/knowledge.search/simulate': () => json({ code: 'not_found', message: 'tool gone' }, 404),
    });
    render(<PolicySimulator />);
    await screen.findByRole('option', { name: 'knowledge.search' });
    fireEvent.click(screen.getByRole('button', { name: /simulate this call/i }));
    expect(await screen.findByText('not_found: tool gone')).toBeInTheDocument();
  });

  it('reports an empty catalog for a caller with no tools', async () => {
    mockFetch({ 'GET /v1/tools': () => json([]) });
    render(<PolicySimulator />);
    fireEvent.change(screen.getByLabelText('Caller'), { target: { value: '2' } });
    expect(await screen.findByText(/sees no tools in its tenant/i)).toBeInTheDocument();
  });

  it('reports when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('network down');
    }));
    render(<PolicySimulator />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/did not answer/i));
  });
});
