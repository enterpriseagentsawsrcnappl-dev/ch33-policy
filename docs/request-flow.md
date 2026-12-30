# Request flow

Invoke and simulate share the same decision path. Only invoke, on allow, runs the executor.

```mermaid
sequenceDiagram
  participant C as Caller
  participant API as API route
  participant GW as ToolGateway
  participant PDP as OpaPolicyDecisionPoint
  participant OPA as OPA server
  participant Log as Decision store and log
  C->>API: POST /v1/tools/knowledge.search/invoke with X-Tenant-Id and X-User-Id
  API->>GW: check(principal, name, arguments, simulate=false)
  GW->>GW: load tool from catalog (404 if unknown)
  GW->>PDP: decide(tool_policy_input)
  PDP->>OPA: POST /v1/data/platform/authz/result with input
  alt OPA answers with a boolean allow
    OPA-->>PDP: result allow, reasons, policy_version
    PDP-->>GW: PolicyDecision source opa
  else timeout, connection error, HTTP error, bad answer
    PDP-->>GW: PolicyDecision deny, policy_unavailable, source unavailable
  end
  GW->>Log: record decision with policy_version (no arguments, no user id)
  alt allow
    GW->>GW: run executor
    GW-->>API: executed true, result
    API-->>C: 200
  else deny
    GW-->>API: executed false
    API-->>C: 403 policy_denied or policy_unavailable
  end
```

Simulation (`POST /v1/tools/{name}/simulate`) stops after the record step and returns
`executed: false` with `would_execute`. The executor is never called.
