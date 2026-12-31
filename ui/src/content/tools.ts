export interface ToolEntry {
  name: string;
  version: string;
  role: string;
  source: string;
  group: 'Backend' | 'Policy' | 'Data' | 'Frontend' | 'Testing' | 'Packaging';
}

/** Versions are the pins in pyproject.toml and the ranges in ui/package.json. No Azure entries. */
export const TOOLS: ToolEntry[] = [
  { name: 'Python', version: '3.12 (>=3.12)', role: 'Runtime for the API, gateway and MCP server', source: 'pyproject.toml requires-python; ui/Dockerfile is node:22', group: 'Backend' },
  { name: 'FastAPI', version: '0.169.0', role: 'HTTP routes, OpenAPI document and Swagger UI at /docs', source: 'pyproject.toml; app/main.py', group: 'Backend' },
  { name: 'Uvicorn', version: '0.38.0', role: 'ASGI server that runs app.main:app', source: 'pyproject.toml; Dockerfile CMD', group: 'Backend' },
  { name: 'Pydantic', version: '2.14.4', role: 'Request and response models in app/main.py', source: 'pyproject.toml; app/main.py', group: 'Backend' },
  { name: 'pydantic-settings', version: '2.10.1', role: 'Settings read from POLICY_* environment variables', source: 'pyproject.toml; app/config.py', group: 'Backend' },
  { name: 'MCP Python SDK (FastMCP)', version: '1.30.0', role: 'MCP server exposing tool.list, policy.simulate and tool.invoke', source: 'pyproject.toml; app/mcp_server.py', group: 'Backend' },
  { name: 'boto3', version: '1.40.0', role: 'CloudWatch Logs client, imported only when the log group is set', source: 'pyproject.toml; app/aws.py', group: 'Backend' },
  { name: 'httpx', version: '0.29.0', role: 'HTTP client that calls OPA with a timeout and bounded retry', source: 'pyproject.toml; app/pdp.py', group: 'Backend' },
  { name: 'Open Policy Agent (OPA)', version: '0.70.0 (image openpolicyagent/opa:0.70.0-static)', role: 'Evaluates the Rego bundle and answers allow or deny', source: 'docker-compose.yml; Dockerfile.opa', group: 'Policy' },
  { name: 'Rego', version: 'rego.v1 syntax', role: 'Policy language for platform.authz', source: 'policies/platform/authz.rego', group: 'Policy' },
  { name: 'PostgreSQL 16 (pgvector image)', version: 'pgvector/pgvector:pg16', role: 'Stores the catalog, principals and decision log as JSONB. No vector column is used.', source: 'docker-compose.yml; app/store.py', group: 'Data' },
  { name: 'psycopg', version: '3.3.11 (binary)', role: 'PostgreSQL driver for PostgresStore', source: 'pyproject.toml; app/store.py', group: 'Data' },
  { name: 'Node.js', version: '22 (node:22-alpine image)', role: 'Builds the UI with npm ci and npm run build', source: 'ui/Dockerfile', group: 'Frontend' },
  { name: 'React', version: '^18.3.1', role: 'UI components and state', source: 'ui/package.json', group: 'Frontend' },
  { name: 'React Router', version: '^7.18.8', role: 'Client-side routes for the left menu', source: 'ui/package.json; ui/src/App.tsx', group: 'Frontend' },
  { name: 'Vite', version: '^7.3.8', role: 'Dev server, preview server and the /api proxy', source: 'ui/package.json; ui/vite.config.ts', group: 'Frontend' },
  { name: 'TypeScript', version: '^5.6.3', role: 'Type checking in npm run build', source: 'ui/package.json; ui/tsconfig.json', group: 'Frontend' },
  { name: 'pytest', version: '8.4.1', role: 'Unit tests in tests/unit', source: 'pyproject.toml [test] extra', group: 'Testing' },
  { name: 'pytest-cov', version: '6.2.1', role: 'Line coverage of app/', source: 'pyproject.toml [test] extra', group: 'Testing' },
  { name: 'Vitest', version: '^3.2.7', role: 'UI unit tests (offline, no backend)', source: 'ui/package.json; ui/vite.config.ts', group: 'Testing' },
  { name: 'Testing Library (React)', version: '^16.1.0', role: 'Renders components in tests', source: 'ui/package.json', group: 'Testing' },
  { name: 'Docker Compose', version: 'v2 file (no version key)', role: 'Starts postgres, opa, api and ui together', source: 'docker-compose.yml', group: 'Packaging' },
];
