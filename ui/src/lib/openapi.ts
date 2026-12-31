import type { OpenApiDocument, OpenApiOperation, OpenApiSchema } from '../api/types';

export const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export interface FlatOperation {
  method: string;
  path: string;
  tag: string;
  tags: string[];
  op: OpenApiOperation;
}

/** Flattens paths x methods into one list. Each operation keeps all of its tags. */
export function flattenOperations(doc: OpenApiDocument): FlatOperation[] {
  const out: FlatOperation[] = [];
  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = methods[method];
      if (!op) continue;
      out.push({ method: method.toUpperCase(), path, tag: op.tags?.[0] ?? 'Other', tags: op.tags ?? [], op });
    }
  }
  return out;
}

/** Groups operations by first tag, keeping the document order of first appearance. */
export function groupByTag(items: FlatOperation[]): [string, FlatOperation[]][] {
  const map = new Map<string, FlatOperation[]>();
  for (const item of items) map.set(item.tag, [...(map.get(item.tag) ?? []), item]);
  return [...map.entries()];
}

/** Case-insensitive search across method, path, summary, description and tags. */
export function filterOperations(items: FlatOperation[], query: string): FlatOperation[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    `${i.method} ${i.path} ${i.op.summary ?? ''} ${i.op.description ?? ''} ${i.tags.join(' ')}`.toLowerCase().includes(q),
  );
}

/** Name of a referenced schema ("#/components/schemas/X" -> "X"), or the primitive type. */
export function schemaName(schema: OpenApiSchema | undefined): string | null {
  if (!schema) return null;
  if (schema.$ref) return schema.$ref.split('/').pop() ?? null;
  if (schema.type === 'array' && schema.items) return `${schemaName(schema.items) ?? 'item'}[]`;
  return schema.type ?? null;
}

/** Request model name for JSON bodies, or null when the operation takes no body. */
export function requestModel(op: OpenApiOperation): string | null {
  const content = op.requestBody?.content;
  if (!content) return null;
  return schemaName(content['application/json']?.schema ?? Object.values(content)[0]?.schema);
}

/** Response model name for the 200 (or first 2xx) response, or null. */
export function responseModel(op: OpenApiOperation): string | null {
  const responses = op.responses ?? {};
  const code = Object.keys(responses).find((c) => c.startsWith('2')) ?? Object.keys(responses)[0];
  if (!code) return null;
  const content = responses[code]?.content;
  if (!content) return null;
  return schemaName(content['application/json']?.schema ?? Object.values(content)[0]?.schema);
}

/** Error codes the operation documents (4xx and 5xx), for the reference table. */
export function documentedErrors(op: OpenApiOperation): string[] {
  return Object.keys(op.responses ?? {}).filter((c) => /^[45]/.test(c));
}
