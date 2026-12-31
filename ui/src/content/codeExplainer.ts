export interface Excerpt {
  file: string;
  lines: string[];
}

export interface FileNote {
  path: string;
  role: string;
  excerpt?: Excerpt;
}

/** Each excerpt line is copied from the named file (checked against the repository). */
export const LAYOUT: FileNote[] = [
  {
    path: 'app/config.py',
    role: 'Settings from POLICY_* environment variables: database URL, OPA URL, timeout, retries and the optional CloudWatch group.',
    excerpt: {
      file: 'app/config.py',
      lines: ['model_config = SettingsConfigDict(env_prefix="POLICY_", extra="ignore")', 'opa_timeout_s: float = 1.0  # bounded per attempt', 'opa_retries: int = 1  # retries on transport errors only; bad answers are never retried'],
    },
  },
  {
    path: 'app/store.py',
    role: 'Store protocol with MemoryStore (tests and demo) and PostgresStore (compose). One JSONB table, records(kind, id, data).',
    excerpt: {
      file: 'app/store.py',
      lines: ['def build_store(database_url: str | None) -> Store:', 'return PostgresStore(database_url) if database_url else MemoryStore()'],
    },
  },
  {
    path: 'app/pdp.py',
    role: 'The policy decision point client. Calls OPA, retries transport errors only, and turns every failure into a deny.',
    excerpt: {
      file: 'app/pdp.py',
      lines: ['for attempt in range(self.retries + 1):', 'response = self._http().post(self.path, json={"input": policy_input})', 'return unavailable()'],
    },
  },
  {
    path: 'app/tools.py',
    role: 'Plain-Python executors and masking. The only place a tool side effect happens; the registry holds only the read tool.',
    excerpt: {
      file: 'app/tools.py',
      lines: ['EXECUTORS = {"knowledge.search": knowledge_search}'],
    },
  },
  {
    path: 'app/seed.py',
    role: 'Synthetic catalog, principals and articles. Idempotent: existing records are kept.',
    excerpt: {
      file: 'app/seed.py',
      lines: ['{"name": "refund.issue", "tenant_id": "t-acme", "risk": "financial",'],
    },
  },
  {
    path: 'app/agent.py',
    role: 'ToolGateway: builds the policy input, asks the PDP, records the decision and runs the executor only on allow and only for a real call.',
    excerpt: {
      file: 'app/agent.py',
      lines: ['if simulate or not decision.allow:', 'return GatewayResult(executed=False, decision=decision, result=None)', 'approved=False,  # no approval gate is implemented: side-effect tools are denied'],
    },
  },
  {
    path: 'app/aws.py',
    role: 'CloudWatch Logs decision sink. Used only when POLICY_CLOUDWATCH_LOG_GROUP is set; tests inject a stub client.',
    excerpt: {
      file: 'app/aws.py',
      lines: ['self._client.put_log_events('],
    },
  },
  {
    path: 'app/mcp_server.py',
    role: 'FastMCP server with the same gateway behind three tools. Run over stdio with python -m app.mcp_server.',
    excerpt: {
      file: 'app/mcp_server.py',
      lines: ['mcp = FastMCP("tool-policy")', '@mcp.tool(name="policy.simulate")'],
    },
  },
  {
    path: 'app/main.py',
    role: 'FastAPI routes with summaries, tags and response models. Maps gateway results to HTTP status codes and the error envelope.',
    excerpt: {
      file: 'app/main.py',
      lines: ['@router.post("/v1/tools/{name}/simulate", response_model=SimulateOut, tags=["tools"],', 'would_execute=result.decision.allow and gateway.is_executable(name),'],
    },
  },
  {
    path: 'policies/platform/authz.rego',
    role: 'The Rego bundle (platform.authz). Deny is the default; allow needs an empty set of deny reasons.',
    excerpt: {
      file: 'policies/platform/authz.rego',
      lines: ['default allow := false', 'policy_version := "2026.12.1"', 'count(deny_reasons) == 0'],
    },
  },
  {
    path: 'docker-compose.yml',
    role: 'Starts postgres (pgvector image), opa (loads only authz.rego), api and the ui. Ports 25033, 19033 and 18033.',
    excerpt: {
      file: 'docker-compose.yml',
      lines: ['image: openpolicyagent/opa:0.70.0-static', 'POLICY_OPA_TIMEOUT_S: "1.0"'],
    },
  },
];

export interface FlowStep {
  step: number;
  title: string;
  where: string;
  detail: string;
}

/** Request flow for POST /v1/tools/{name}/simulate. The invoke route follows the same path, then runs the executor. */
export const REQUEST_FLOW: FlowStep[] = [
  { step: 1, title: 'Identify the caller', where: 'app/main.py: get_principal()', detail: 'Reads X-Tenant-Id and X-User-Id. Missing or unknown principals get 401 with the error envelope.' },
  { step: 2, title: 'Load the tool', where: 'app/agent.py: ToolGateway.check()', detail: 'Looks up the catalog record. An unknown name raises UnknownTool, which becomes 404.' },
  { step: 3, title: 'Build the policy input', where: 'app/pdp.py: tool_policy_input()', detail: 'Subject (tenant, roles, permissions), resource (the tool) and context (approved is always false).' },
  { step: 4, title: 'Ask the decision point', where: 'app/pdp.py: OpaPolicyDecisionPoint.decide()', detail: 'POSTs to OPA with a timeout. Transport errors are retried once; bad answers are not.' },
  { step: 5, title: 'Fail closed on any error', where: 'app/agent.py: ToolGateway._decide()', detail: 'An exception from the PDP becomes unavailable(): deny with policy_unavailable and policy_version unknown.' },
  { step: 6, title: 'Record the decision', where: 'app/agent.py: ToolGateway._record()', detail: 'Stores the decision with a hashed subject and policy_version. Arguments and user ids are not stored.' },
  { step: 7, title: 'Stop before execution', where: 'app/agent.py: ToolGateway.check()', detail: 'With simulate=True the method returns executed=false before any executor lookup.' },
  { step: 8, title: 'Return the answer', where: 'app/main.py: simulate_tool()', detail: 'Returns would_execute (allow and an executor exists) and the decision. The tool is never run.' },
];

export const TEST_MAP: { file: string; covers: string }[] = [
  { file: 'tests/unit/test_gateway.py', covers: 'Outage denies every call; simulation never invokes the tool; decision log has no user id or arguments.' },
  { file: 'tests/unit/test_pdp.py', covers: 'Fail-closed on timeout, HTTP 500, connection error and bad shape; bounded retry.' },
  { file: 'tests/unit/test_api.py', covers: 'Status codes, error envelope, OpenAPI shape, and simulate routes.' },
  { file: 'tests/unit/test_rego.py', covers: 'Runs the Rego suite when opa is on PATH; live OPA decisions when available.' },
  { file: 'tests/unit/test_mcp.py', covers: 'MCP tool list, policy.simulate never runs a tool, tool.invoke denial.' },
];
