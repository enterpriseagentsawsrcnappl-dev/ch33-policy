# MCP and agent invocations

The MCP server (`app/mcp_server.py`, FastMCP, `mcp==1.30.0`) exposes three tools. They call the same
`ToolGateway` as the REST routes, so both paths share one policy check and one decision log.

| MCP tool | Gateway call | Runs the executor |
|---|---|---|
| `tool.list` | `list_tools` for the verified principal | No |
| `policy.simulate` | `check(simulate=True)` | Never |
| `tool.invoke` | `check(simulate=False)` | Only on allow |

The host verifies the tenant and user and passes them in. A denied `tool.invoke` returns
`executed: false` with the decision; it does not raise.

```mermaid
sequenceDiagram
  participant Agent as Agent graph node
  participant MCP as MCP tool.invoke
  participant GW as ToolGateway
  participant PDP as OpaPolicyDecisionPoint
  Agent->>MCP: tool.invoke with tenant_id, user_id, tool_name, arguments
  MCP->>GW: check(principal, tool_name, arguments, simulate=false)
  GW->>PDP: decide(input with approved false)
  PDP-->>GW: deny with approval_required for a side-effect tool
  GW-->>MCP: executed false, decision deny
  MCP-->>Agent: executed false, nothing ran
```

Side-effect tools (`ticket.create`, `refund.issue`, `records.purge`) are denied in this project
because no approval gate is implemented. The gateway always sends `approved: false`.
