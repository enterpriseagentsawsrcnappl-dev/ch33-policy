// Response shapes mirror app/main.py (Pydantic models). Keep these in step with the API.

export interface ErrorEnvelope {
  code: string;
  message: string;
}

export interface Principal {
  tenant_id: string;
  user_id: string;
}

export interface ToolOut {
  name: string;
  tenant_id: string;
  risk: string;
  required_permissions: string[];
  enabled: boolean;
  trust_level: string;
  executable: boolean;
}

export interface DecisionOut {
  decision: 'allow' | 'deny';
  reasons: string[];
  policy_version: string;
  source: 'opa' | 'unavailable';
}

export interface SimulateOut {
  executed: false;
  would_execute: boolean;
  decision: DecisionOut;
}

export interface ReadyOut {
  status: 'ready';
  policy_decision_point: 'up';
}

export interface DecisionLogOut {
  tenant_id: string;
  subject: string;
  tool: string;
  mode: 'invoke' | 'simulate';
  decision: 'allow' | 'deny';
  reasons: string[];
  policy_version: string;
  source: 'opa' | 'unavailable';
  created_at: string;
}

export interface OpenApiSchema {
  $ref?: string;
  type?: string;
  items?: OpenApiSchema;
  anyOf?: OpenApiSchema[];
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: { content?: Record<string, { schema?: OpenApiSchema }> };
  responses?: Record<string, { description?: string; content?: Record<string, { schema?: OpenApiSchema }> }>;
}

export interface OpenApiDocument {
  info?: { title?: string; version?: string; description?: string };
  paths?: Record<string, Partial<Record<'get' | 'post' | 'put' | 'patch' | 'delete', OpenApiOperation>>>;
  components?: { schemas?: Record<string, unknown> };
}
