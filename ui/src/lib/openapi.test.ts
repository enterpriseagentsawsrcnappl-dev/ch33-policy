import { describe, expect, it } from 'vitest';
import doc from '../test/openapi.json';
import type { OpenApiDocument } from '../api/types';
import { documentedErrors, filterOperations, flattenOperations, groupByTag, requestModel, responseModel } from './openapi';

const typed = doc as unknown as OpenApiDocument;

describe('OpenAPI helpers on the API fixture', () => {
  it('flattens every operation of the real route list', () => {
    const ops = flattenOperations(typed).map((o) => `${o.method} ${o.path}`).sort();
    expect(ops).toEqual([
      'GET /health/live',
      'GET /health/ready',
      'GET /v1/decisions',
      'GET /v1/tools',
      'POST /v1/tools/{name}/invoke',
      'POST /v1/tools/{name}/simulate',
    ]);
  });

  it('groups operations by tag in document order', () => {
    const groups = groupByTag(flattenOperations(typed));
    expect(groups.map(([tag]) => tag)).toEqual(['health', 'tools', 'decisions']);
    expect(groups[1][1]).toHaveLength(3);
  });

  it('reads request and response model names', () => {
    const ops = flattenOperations(typed);
    const simulate = ops.find((o) => o.path === '/v1/tools/{name}/simulate')!;
    expect(requestModel(simulate.op)).toBe('InvokeIn');
    expect(responseModel(simulate.op)).toBe('SimulateOut');
    const live = ops.find((o) => o.path === '/health/live')!;
    expect(requestModel(live.op)).toBeNull();
  });

  it('lists documented 4xx and 5xx codes', () => {
    const invoke = flattenOperations(typed).find((o) => o.path.endsWith('/invoke'))!;
    expect(documentedErrors(invoke.op)).toEqual(expect.arrayContaining(['403', '404', '422']));
  });

  it('filters by method, path and summary text', () => {
    const ops = flattenOperations(typed);
    expect(filterOperations(ops, 'simulate')).toHaveLength(1);
    expect(filterOperations(ops, '')).toHaveLength(ops.length);
    expect(filterOperations(ops, 'post /v1')).toHaveLength(2);
  });
});
