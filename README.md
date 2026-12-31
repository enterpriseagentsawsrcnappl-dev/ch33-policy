# ch33-policy: Tool Policy Enforcement with Open Policy Agent

**Book chapter 33: Tool Security, MCP Security and Runtime Enforcement.** A gateway checks every tool call
against an Open Policy Agent (OPA) decision point before the tool runs. If OPA does not answer, the call is
denied. A simulation route returns decisions and never runs a tool.

- PRD: [`PRD-CH33-POLICY.md`](../../../PRDs/PRD-CH33-POLICY.md)
- Synthetic data only. Tenants, users and articles are obviously fake.
- Ports: API `19033`, Postgres (pgvector) `25033`.
- No Azure. The PRD names AWS (ECS or Lambda sidecar for OPA, S3 for bundles, CloudWatch for logs). OPA runs as a
  container here; the AWS parts sit behind small adapters (see "Not exercised").

## How it works

1. A caller sends `X-Tenant-Id` and `X-User-Id` (set by the gateway in front) and a tool name.
2. The gateway loads the tool from the catalog (404 if unknown) and builds the policy input (subject, tool
   resource, context). `approved` is always `false`: no approval gate is implemented.
3. OPA evaluates `platform.authz` and returns `allow` with `reasons` and `policy_version`.
4. The gateway records the decision (tenant, hashed subject, tool, mode, decision, reasons, policy version). It
   never stores arguments or user ids.
5. Only an allow on `POST .../invoke` runs the executor. Denials return 403. A decision-point failure returns
   403 with `policy_unavailable`.

Diagrams: [architecture](docs/architecture.md), [request flow](docs/request-flow.md),
[decision states](docs/agentic-flow.md), [MCP and agent invocations](docs/mcp-agent-invocations.md).
Mermaid is not rendered in this repo; the syntax was checked by reading it.

## Run

### Unit tests (no Docker, no AWS, no network)

```bash
python -m venv .venv && . .venv/bin/activate
pip install -e ".[test]"
pytest -q tests/unit --cov=app --cov-report=term
```

The Python tests use a fake decision point and an in-process HTTP stub (`httpx.MockTransport`). They never call
OPA. The Rego suite (`opa test policies`) runs in the same `pytest` step when the `opa` CLI is on PATH; without
it, those two tests skip with a reason.

### Full stack with Docker Compose

```bash
docker compose up --build
open http://localhost:19033/docs
```

Compose starts the API, `pgvector/pgvector:pg16` (decision records) and `openpolicyagent/opa:0.70.0-static`
with only `authz.rego` mounted. Demo credentials are local-only.

Example calls:

```bash
ANA=(-H 'X-Tenant-Id: t-acme' -H 'X-User-Id: u-demo-ana' -H 'Content-Type: application/json')
curl -s "${ANA[@]}" localhost:19033/v1/tools
curl -s "${ANA[@]}" -X POST localhost:19033/v1/tools/knowledge.search/simulate -d '{"arguments":{"query":"refund"}}'
curl -s "${ANA[@]}" -X POST localhost:19033/v1/tools/knowledge.search/invoke -d '{"arguments":{"query":"refund"}}'
curl -s "${ANA[@]}" -X POST localhost:19033/v1/tools/ticket.create/invoke -d '{"arguments":{}}'   # 403 approval_required
curl -s "${ANA[@]}" localhost:19033/v1/decisions
```

## UI

A React console in `ui/` (Vite, React 18, TypeScript, Vitest), built on the ch30 shell. It runs on **port 18033**
and proxies `/api/*` to the API (port 19033 on the host), plus `/openapi.json` and `/docs`.

```bash
docker compose up --build          # api, postgres, opa and ui
open http://localhost:18033        # the UI
```

Or run the UI alone against a running API: `cd ui && npm ci && API_PROXY_TARGET=http://localhost:19033 npm run dev`
(`npm test`, `npm run build` for the checks).

Left menu, in order:

- **Overview**: the decision flow (animated SVG, static when reduced motion is set), status cards for the API,
  OPA, the catalog and the decision log, and a **policy simulation** panel. Pick a caller and a tool and see the
  allow or deny decision with its reasons and policy version. `executed` is always false. "Simulate every tool" runs
  the same route for each tool.
- **API reference**: every operation from `/openapi.json` with its tags, models, documented errors and a filter,
  plus a link to Swagger UI at `/docs`.
- **Knowledge Base**: **Term glossary** (17 terms with file locations), **About this Project** (purpose, PRD, what is
  implemented, the README's "Not exercised" list, acceptance criteria with status), **Tools & Frameworks** (versions
  from `pyproject.toml` and `ui/package.json`), and **Code explainer** (file by file, the request flow, and the tests).
- **Check My Understanding** (bottom of the menu): 8 multiple-choice questions with explanations.

Screenshots of these pages are in [Screenshots](#screenshots).

## Endpoints

All routes have a summary, tags and typed models in `/docs` and `/openapi.json`. Errors use `{"code", "message"}`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live` | Liveness |
| GET | `/health/ready` | Readiness; 503 when OPA does not answer |
| GET | `/v1/tools` | Catalog for the caller's tenant, with `executable` |
| POST | `/v1/tools/{name}/invoke` | Decide, then run on allow. 403 on deny |
| POST | `/v1/tools/{name}/simulate` | Decide only. `executed` is always false |
| GET | `/v1/decisions?limit=` | Decision log for the caller's tenant, newest first |

Headers: `X-Tenant-Id`, `X-User-Id` (required; unknown principals get 401).

## MCP tools

Served by `app/mcp_server.py` (FastMCP). Run with `python -m app.mcp_server` (stdio).

| Tool | Arguments | Runs the tool |
|---|---|---|
| `tool.list` | `tenant_id`, `user_id` | No |
| `policy.simulate` | `tenant_id`, `user_id`, `tool_name`, `arguments` | Never |
| `tool.invoke` | `tenant_id`, `user_id`, `tool_name`, `arguments` | Only on allow |

## Policy

`policies/platform/authz.rego` (package `platform.authz`, `policy_version` `2026.12.1`). Rules: tenant match,
tool enabled, trust level, required permissions, approval for side-effect risks, platform admin and approval
for financial and destructive risks, and classification for document reads. `authz_test.rego` has 9 tests.
Run them with `opa test policies`.

`Dockerfile.opa` builds the OPA sidecar image for an ECS task. It bakes in `authz.rego` only.

## Tools in the demo catalog

| Tool | Risk | Executable | Expected decision for `t-acme` / `u-demo-ana` |
|---|---|---|---|
| `knowledge.search` | read_only | yes | allow |
| `partner.lookup` | read_only, untrusted | no | deny `untrusted_tool` |
| `legacy.export` | read_only, disabled | no | deny `tool_disabled` |
| `ticket.create` | internal_write | no | deny `approval_required` |
| `refund.issue` | financial | no | deny (admin and approval) |
| `records.purge` | destructive | no | deny (admin and approval, missing permission) |

`u-demo-lee` (`t-globex`) is denied on `t-acme` tools with `tenant_mismatch`.

## Tests

92 tests in `tests/unit/` (90 Python, 2 Rego and live OPA). Measured with `opa` installed:

```
pytest -q tests/unit --cov=app --cov-report=term
92 passed in 1.48s    TOTAL app/ coverage 98%
```

Without `opa` on PATH: 90 passed, 2 skipped. Coverage excludes only `PostgresStore` (marked `pragma: no cover`, exercised only by the
compose stack, as the conventions allow). `app/aws.py` is counted, at 86%.

UI (offline, no backend; run from `ui/`):

```
npm ci
npm test        # 7 files, 42 tests: glossary, quiz, OpenAPI fixture, simulator, routing
npm run build   # typecheck, then vite build
```

### Acceptance criteria as tests

| PRD criterion | Test |
|---|---|
| A decision-point outage denies 100% of calls | `test_ac_decision_point_outage_denies_every_call` (6 outage kinds, 25 calls each); `test_ac_invoke_during_opa_outage_is_denied_and_does_not_run` |
| The simulation route never invokes a tool | `test_ac_simulation_never_invokes_tool`; `test_simulate_*` in `test_api.py`; `policy.simulate` in `test_mcp.py` |
| The Rego test suite passes in CI | `test_ac_rego_suite_passes_in_ci` (ran here: `PASS: 9/9`) |
| Every logged decision records the policy version | `test_every_logged_decision_records_policy_version`; `test_decisions_list_is_tenant_scoped_and_records_policy_version` |

Functional requirement 2 (deny on timeout or failure) also has tests for connection error, timeout, HTTP 500,
bad JSON, bad shape, and a client exception. Retries are bounded: one retry on transport errors only.

### Not exercised

- AWS: CloudWatch Logs is tested only with a stub client. S3 bundle distribution and the ECS deployment of OPA
  are infrastructure steps and are not implemented here.
- Docker: `docker compose config` validates the file, but `docker compose up` was not run (Docker is not running
  on the build machine). The PostgresStore path and the compose-wired OPA have not run.
- Approval gate: not implemented. Side-effect tools are denied with `approval_required` and cannot be approved.
- Dashboards and the runbook from PRD week 3 are not built.
- Production readiness is not claimed from local tests.
- No model or LangGraph workflow: the PRD describes a decide-then-act step, so `agent.py` is a plain gateway.

## Check My Understanding

1. **Why does the gateway deny when OPA times out, instead of allowing a read-only tool?**
   Because the platform requires deny when the decision is deny or unavailable. A timeout is not an allow, and
   the code never treats an unanswered decision as permission. Read-only tools get no exemption.

2. **What exactly does `OpaPolicyDecisionPoint.decide` do when OPA returns HTTP 200 with `{"result": {"allow": "yes"}}`?**
   It rejects the answer as an unexpected shape, returns `PolicyDecision(allow=False, reasons=("policy_unavailable",), source="unavailable")`,
   and does not retry. A bad answer is not a transient error.

3. **Why does the retry logic retry transport errors but not bad answers?**
   A transport error can be a blip, so one bounded retry may succeed. A malformed answer is a deterministic
   problem with OPA or the bundle, so repeating the call would only repeat the failure. Either way the final
   outcome is deny.

4. **Why is `approved` always `false` in the gateway?**
   The PRD has no approval flow, and a caller must not be able to approve its own call through the request
   body. Until a recorded human-approval gate exists, the Rego `approval_required` rule denies side-effect tools.

5. **How does the simulation route guarantee that no tool runs?**
   `ToolGateway.check(..., simulate=True)` returns before the executor lookup. The route returns
   `executed: false` by type (`Literal[False]`), and tests spy on the executor to confirm zero calls.

6. **Why does each decision record `policy_version` even when OPA is down?**
   The audit trail must show which bundle version was in force. When OPA does not answer, no version is known,
   so the record stores `unknown`, and the field is never empty.

7. **What stays out of the decision log, and why?**
   Tool arguments and the user id. The log keeps a 16-character hash of tenant and user, the tool name, the
   reasons and the version. Arguments can hold personal data, and the PRD asks for logs without personal data.

8. **Where would you add a new tool, and what must change with it?**
   Add the catalog entry in `app/seed.py` (risk, required permissions, trust level), add an executor to
   `EXECUTORS` in `app/tools.py` only if it is read-only or has an approval path, and add a test for each
   decision it can receive. The Rego rules need no change for tools that use the existing risk levels.

## Shared package

None. An earlier version imported `agentic-core`. This project has no such dependency: the decision client,
the gateway and the store are inside `app/`.

## Layout

```
app/        config, store, pdp, tools, seed, agent (gateway), aws (CloudWatch), mcp_server, main (API)
policies/   platform/authz.rego and authz_test.rego
tests/unit/ pytest suite; PDP stub and OPA live check (skipped without opa)
ui/         React UI on port 18033: pages/, content/ (glossary, about, tools, code, quiz), api/, src/test/openapi.json
docs/       architecture, request flow, decision states, MCP invocations, screenshots
```

## Screenshots

**Compose verification (31 Dec 2026):** `docker compose up --build` started the API and PostgreSQL containers, and `GET http://localhost:19033/health/live` returned HTTP 200. Statements elsewhere in this README that say the stack was not run describe the original build pass; this check ran afterwards.

![Swagger UI](docs/screenshots/swagger.png)

Swagger UI (`/docs`), captured from the running docker compose stack.

### UI screenshots

Taken with Chrome headless from the running compose stack (`http://localhost:18033`).

| Page | Screenshot |
|---|---|
| Overview (status cards, decision flow, policy simulation) | ![Overview](docs/screenshots/overview.png) |
| API reference (every operation from `/openapi.json`) | ![API reference](docs/screenshots/api-reference.png) |
| Knowledge Base: Term glossary | ![Term glossary](docs/screenshots/kb-glossary.png) |
| Knowledge Base: About this Project | ![About this Project](docs/screenshots/kb-about.png) |
| Knowledge Base: Tools & Frameworks | ![Tools and frameworks](docs/screenshots/kb-tools.png) |
| Knowledge Base: Code explainer | ![Code explainer](docs/screenshots/kb-code.png) |
| Check My Understanding | ![Check My Understanding](docs/screenshots/check-my-understanding.png) |

