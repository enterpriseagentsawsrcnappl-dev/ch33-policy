"""MCP server exposing the gateway tools (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
The host verifies the tenant and user and passes them in; the tools call the same gateway
as the REST routes in app/main.py, so both paths share one policy check.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from app.agent import ToolGateway

mcp = FastMCP("tool-policy")
_gateway: ToolGateway | None = None


def bind_gateway(gateway: ToolGateway) -> None:
    global _gateway
    _gateway = gateway


def _gw() -> ToolGateway:
    if _gateway is None:
        raise RuntimeError("gateway is not bound; create the app first")
    return _gateway


def _principal(tenant_id: str, user_id: str):
    principal = _gw().principal(tenant_id, user_id)
    if principal is None:
        raise PermissionError("unknown principal")
    return principal


@mcp.tool(name="tool.list")
def tool_list(tenant_id: str, user_id: str) -> list[dict[str, Any]]:
    """Catalog tools for the tenant, with their risk, required permissions and whether they can run."""
    return _gw().list_tools(_principal(tenant_id, user_id))


@mcp.tool(name="policy.simulate")
def policy_simulate(tenant_id: str, user_id: str, tool_name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return the policy decision for a tool call. The tool is never executed."""
    result = _gw().check(_principal(tenant_id, user_id), tool_name, arguments or {}, simulate=True)
    return {**result.as_dict(), "would_execute": result.decision.allow and _gw().is_executable(tool_name)}


@mcp.tool(name="tool.invoke")
def tool_invoke(tenant_id: str, user_id: str, tool_name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
    """Run a tool only if the policy decision point allows it. Denials return executed=false."""
    return _gw().check(_principal(tenant_id, user_id), tool_name, arguments or {}, simulate=False).as_dict()


if __name__ == "__main__":
    mcp.run()
