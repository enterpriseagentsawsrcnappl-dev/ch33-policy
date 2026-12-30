# Architecture

The gateway sits between an agent (or an MCP client) and the tools. Every call is checked by an
Open Policy Agent (OPA) decision point before the tool runs. If OPA does not answer, the call is denied.

```mermaid
flowchart LR
  Caller["Agent or MCP client"] --> API["FastAPI gateway app/main.py"]
  Caller --> MCP["FastMCP server app/mcp_server.py"]
  API --> GW["ToolGateway app/agent.py"]
  MCP --> GW
  GW --> Input["tool_policy_input app/pdp.py"]
  Input --> PDP["OpaPolicyDecisionPoint over HTTP"]
  PDP --> OPA["OPA server, authz.rego bundle"]
  GW --> Store[("Store: tool, principal, decision records")]
  GW --> Exec["Executors app/tools.py, read tools only"]
  GW --> Sink["CloudWatch sink app/aws.py, optional"]
  OPA -.-> S3["S3 versioned bundles, infrastructure step"]
```

Components:

| Module | Role |
|---|---|
| `app/pdp.py` | Builds the policy input and calls OPA. Fails closed: timeouts, HTTP errors, bad answers and unexpected exceptions become `policy_unavailable`. |
| `app/agent.py` | Tool gateway. Decides, records the decision with its policy version, and runs an executor only on allow and only for a real invocation. |
| `app/tools.py` | Executors. The only place with side effects. Read-only `knowledge.search` in this project. |
| `app/store.py` | Records: tools, principals, articles and decisions. MemoryStore for tests, PostgresStore for compose. |
| `app/aws.py` | CloudWatch Logs adapter for decision logs. Optional. |
| `policies/platform/authz.rego` | Policy bundle. `authz_test.rego` runs with `opa test`. |
