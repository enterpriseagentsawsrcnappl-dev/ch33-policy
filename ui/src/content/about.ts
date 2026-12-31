export const PRD_PATH = 'PRDs/PRD-CH33-POLICY.md';

export const PURPOSE =
  'Check every tool call against a policy decision point before it runs, and fail closed when that decision point is unavailable. A simulation route returns decisions and never runs a tool.';

export const IMPLEMENTED = [
  'Catalog of six synthetic tools for tenant t-acme and a decision for every call (app/seed.py).',
  'OPA over HTTP with a bounded timeout and one retry on transport errors only (app/pdp.py).',
  'Fail-closed decisions for timeouts, connection errors, HTTP errors and bad answers (app/pdp.py, app/agent.py).',
  'Invoke route that runs the executor only on allow, and a simulate route that never runs it (app/main.py).',
  'Decision log with policy_version, hashed subject and no arguments (app/agent.py).',
  'Rego policy platform.authz with nine tests in policies/platform/authz_test.rego.',
  'MCP server with tool.list, policy.simulate and tool.invoke (app/mcp_server.py).',
  'Optional CloudWatch Logs sink, used only when POLICY_CLOUDWATCH_LOG_GROUP is set (app/aws.py).',
];

/** Quoted from README.md, section "Not exercised". Keep in step with the README. */
export const NOT_EXERCISED = [
  'AWS: CloudWatch Logs is tested only with a stub client. S3 bundle distribution and the ECS deployment of OPA are infrastructure steps and are not implemented here.',
  'Docker: `docker compose config` validates the file, but `docker compose up` was not run (Docker is not running on the build machine). The PostgresStore path and the compose-wired OPA have not run.',
  'Approval gate: not implemented. Side-effect tools are denied with `approval_required` and cannot be approved.',
  'Dashboards and the runbook from PRD week 3 are not built.',
  'Production readiness is not claimed from local tests.',
  'No model or LangGraph workflow: the PRD describes a decide-then-act step, so `agent.py` is a plain gateway.',
];

export type CriterionStatus = 'Met (test)' | 'Met (test, skipped without opa)' | 'Partly met';

export interface Criterion {
  id: number;
  text: string;
  status: CriterionStatus;
  evidence: string;
}

/** PRD section 8, with the test that covers each criterion (README "Acceptance criteria as tests"). */
export const ACCEPTANCE: Criterion[] = [
  {
    id: 1,
    text: 'A decision-point outage denies 100% of calls in tests.',
    status: 'Met (test)',
    evidence: 'tests/unit/test_gateway.py: test_ac_decision_point_outage_denies_every_call',
  },
  {
    id: 2,
    text: 'The simulation route never invokes a tool (tested).',
    status: 'Met (test)',
    evidence: 'tests/unit/test_gateway.py: test_ac_simulation_never_invokes_tool',
  },
  {
    id: 3,
    text: 'The Rego test suite passes in CI.',
    status: 'Partly met',
    evidence: 'tests/unit/test_rego.py runs `opa test` when opa is on PATH. No CI pipeline is in this repository.',
  },
  {
    id: 4,
    text: 'Every logged decision records the policy version.',
    status: 'Met (test)',
    evidence: 'tests/unit/test_gateway.py: test_every_logged_decision_records_policy_version',
  },
];
