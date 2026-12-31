import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ApiReferencePage } from './ApiReferencePage';
import { fixtureOpenApi, mockFetch } from '../../test/mockFetch';
import openapi from '../../test/openapi.json';

describe('API reference page', () => {
  it('renders every operation in the OpenAPI document', async () => {
    mockFetch({ 'GET /openapi.json': () => fixtureOpenApi() });
    render(<ApiReferencePage />);
    await screen.findByText('6 operations');
    for (const [path, methods] of Object.entries(openapi.paths)) {
      const row = screen.getByText(path).closest('details') as HTMLElement;
      for (const method of Object.keys(methods)) {
        expect(within(row).getByText(method.toUpperCase())).toBeInTheDocument();
      }
    }
  });

  it('links to Swagger UI and shows the operation count', async () => {
    mockFetch({ 'GET /openapi.json': () => fixtureOpenApi() });
    render(<ApiReferencePage />);
    const link = await screen.findByRole('link', { name: /swagger/i });
    expect(link).toHaveAttribute('href', '/docs');
    expect(await screen.findByText('6 operations')).toBeInTheDocument();
  });

  it('shows request and response model names for the simulate route', async () => {
    mockFetch({ 'GET /openapi.json': () => fixtureOpenApi() });
    render(<ApiReferencePage />);
    const row = (await screen.findByText('/v1/tools/{name}/simulate')).closest('details') as HTMLElement;
    expect(within(row).getByText('InvokeIn')).toBeInTheDocument();
    expect(within(row).getByText('SimulateOut')).toBeInTheDocument();
  });

  it('filters operations', async () => {
    mockFetch({ 'GET /openapi.json': () => fixtureOpenApi() });
    render(<ApiReferencePage />);
    await screen.findByText('6 operations');
    fireEvent.change(screen.getByLabelText('Filter operations'), { target: { value: 'decisions' } });
    await waitFor(() => expect(screen.getByText('showing 1')).toBeInTheDocument());
  });

  it('shows an error when the document cannot be loaded', async () => {
    mockFetch({ 'GET /openapi.json': () => new Response('no', { status: 500 }) });
    render(<ApiReferencePage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500');
  });
});
