export interface Question {
  id: string;
  question: string;
  options: [string, string, string, string];
  /** Index into options of the one correct answer. */
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

/** Answerable from this project's code, README and tests. Each has four options and one correct answer. */
export const QUESTIONS: Question[] = [
  {
    id: 'q1-opa-error',
    question: 'OPA answers HTTP 500 to an invoke call for knowledge.search. What happens?',
    options: [
      'The read-only tool runs, because read-only tools are exempt.',
      'The call is denied with policy_unavailable after one bounded retry.',
      'The gateway retries until OPA answers.',
      'The executor runs with approved set to false.',
    ],
    answer: 1,
    explanation: 'app/pdp.py retries httpx errors up to the configured count, then returns unavailable(). ToolGateway._decide() passes that deny on, and no executor runs.',
  },
  {
    id: 'q2-simulate',
    question: 'Which field of a simulate response is always false?',
    options: ['would_execute', 'executed', 'source', 'allow'],
    answer: 1,
    explanation: 'SimulateOut declares executed as Literal[False], so the response type cannot say true. The route never calls the executor.',
  },
  {
    id: 'q3-identity',
    question: 'Where does the gateway get the caller identity from?',
    options: [
      'A user_id field in the JSON body.',
      'The X-Tenant-Id and X-User-Id headers, resolved through get_principal().',
      'The model output of the agent.',
      'A query parameter named principal.',
    ],
    answer: 1,
    explanation: 'app/main.py get_principal() reads the two headers and returns 401 when either is missing or unknown. The body never carries identity.',
  },
  {
    id: 'q4-ticket',
    question: 'The caller is u-demo-raj (platform_admin, with tickets:write). Why is ticket.create denied?',
    options: [
      'The tool is disabled in the catalog.',
      'The tenant does not match.',
      'approval_required: the risk is internal_write and approved is not true.',
      'The trust level is untrusted.',
    ],
    answer: 2,
    explanation: 'seed.py marks ticket.create as internal_write, enabled and first_party. authz.rego adds approval_required because the gateway always sends approved=false (app/agent.py).',
  },
  {
    id: 'q5-input',
    question: 'Which four top-level keys make up the policy input built by tool_policy_input()?',
    options: [
      'user, tool, arguments, result',
      'action, subject, resource, context',
      'tenant, roles, executor, decision',
      'request, response, log, policy_version',
    ],
    answer: 1,
    explanation: 'app/pdp.py returns a dict with action, subject, resource and context. The Rego header in authz.rego documents the same contract.',
  },
  {
    id: 'q6-log',
    question: 'Which item is NOT stored in a decision record?',
    options: [
      'The policy_version of the bundle that decided.',
      'The decision and its reasons.',
      'The tool arguments.',
      'A hashed subject.',
    ],
    answer: 2,
    explanation: 'ToolGateway._record() stores tenant, a 16-character subject hash, tool, mode, decision, reasons, policy_version, source and created_at. Arguments are never stored (test_decision_log_holds_no_user_id_or_arguments).',
  },
  {
    id: 'q7-version',
    question: 'What policy_version does a decision carry when OPA did not answer?',
    options: ['2026.12.1', 'The last known version', 'unknown', 'An empty string'],
    answer: 2,
    explanation: 'app/pdp.py unavailable() returns policy_version "unknown" with source "unavailable". The version is taken from the bundle only when OPA answers.',
  },
  {
    id: 'q8-mask',
    question: 'What keeps an email address out of a knowledge.search excerpt?',
    options: [
      'The Rego policy rule tenant_mismatch.',
      'The OPA container, which strips text.',
      'The mask() function in app/tools.py, applied to the excerpt.',
      'The React UI, which hides excerpts.',
    ],
    answer: 2,
    explanation: 'knowledge_search() calls mask() on the article body before it returns the excerpt. tests/unit/test_tools.py covers email and phone masking.',
  },
];
