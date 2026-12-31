export interface GlossaryTerm {
  term: string;
  definition: string;
  location: string;
}

/** Terms from this project's domain. Each location is a real file (and symbol) in the repository. */
export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Policy decision point (PDP)',
    definition: 'The component that answers allow or deny for a policy input. Here it is OPA reached over HTTP.',
    location: 'app/pdp.py: PolicyDecisionPoint (protocol), OpaPolicyDecisionPoint (class)',
  },
  {
    term: 'Open Policy Agent (OPA)',
    definition: 'Open-source policy engine that evaluates Rego rules. Runs as the compose service "opa" in this stack.',
    location: 'docker-compose.yml: service opa; Dockerfile.opa (ECS sidecar image)',
  },
  {
    term: 'Rego',
    definition: 'The declarative language OPA uses to write policy. The platform rules live in one package, platform.authz.',
    location: 'policies/platform/authz.rego (package platform.authz)',
  },
  {
    term: 'Policy input',
    definition: 'The JSON document sent to OPA: action, subject, resource and context. It is built from the verified caller and the catalog tool.',
    location: 'app/pdp.py: tool_policy_input()',
  },
  {
    term: 'Decision (allow or deny)',
    definition: 'The answer for one call. Deny is the default; allow needs zero deny reasons from the policy.',
    location: 'app/pdp.py: PolicyDecision; policies/platform/authz.rego: default allow := false',
  },
  {
    term: 'Fail closed',
    definition: 'When the decision point errors, times out or returns a bad shape, the result is deny with reason policy_unavailable.',
    location: 'app/pdp.py: decide(), unavailable(); app/agent.py: ToolGateway._decide()',
  },
  {
    term: 'policy_version',
    definition: 'The version string of the Rego bundle that made the decision. Stored with every decision record; "unknown" when OPA did not answer.',
    location: 'policies/platform/authz.rego: policy_version := "2026.12.1"; app/agent.py: ToolGateway._record()',
  },
  {
    term: 'Tool gateway',
    definition: 'The one place that builds the policy input, asks the decision point, records the decision and runs the executor only on allow.',
    location: 'app/agent.py: ToolGateway (class), check() method',
  },
  {
    term: 'Simulation',
    definition: 'A decision without execution. The gateway returns before the executor lookup, so the tool never runs.',
    location: 'app/agent.py: ToolGateway.check(simulate=True); app/main.py: simulate_tool()',
  },
  {
    term: 'Executor',
    definition: 'The plain-Python function that performs a tool side effect. Only the read-only knowledge.search has one in this project.',
    location: 'app/tools.py: knowledge_search(), EXECUTORS registry',
  },
  {
    term: 'Principal',
    definition: 'The caller identity (tenant, user, roles, permissions) resolved from the X-Tenant-Id and X-User-Id headers.',
    location: 'app/agent.py: Principal (dataclass); app/main.py: get_principal()',
  },
  {
    term: 'Tenant isolation',
    definition: 'A caller may use only tools and records of its own tenant. Mismatches are denied with tenant_mismatch.',
    location: 'policies/platform/authz.rego: deny_reasons "tenant_mismatch"; app/main.py: list_decisions() filter',
  },
  {
    term: 'Risk level',
    definition: 'The class of a tool: read_only, internal_write, external_write, destructive or financial. It sets which rules apply.',
    location: 'app/seed.py: TOOLS (risk field); policies/platform/authz.rego: side_effect_risks, high_impact_risks',
  },
  {
    term: 'Trust level',
    definition: 'How far a tool is trusted: first_party, approved_third_party or untrusted. An untrusted tool is always denied.',
    location: 'app/seed.py: partner.lookup (trust_level untrusted); policies/platform/authz.rego: untrusted_tool',
  },
  {
    term: 'Approval gate',
    definition: 'A recorded human approval that would allow a side-effect call. Not implemented: the gateway always sends approved=false.',
    location: 'app/agent.py: _decide() (approved=False); policies/platform/authz.rego: approval_required',
  },
  {
    term: 'Decision log',
    definition: 'The stored record of each decision: tenant, hashed subject, tool, mode, reasons and policy version. No arguments and no user id.',
    location: 'app/agent.py: ToolGateway._record(); app/main.py: DecisionLogOut',
  },
  {
    term: 'Masking',
    definition: 'Replacing card-like numbers, emails and phone numbers with placeholders before text leaves a tool or is stored.',
    location: 'app/tools.py: mask(), _CARD, _EMAIL, _PHONE',
  },
];
