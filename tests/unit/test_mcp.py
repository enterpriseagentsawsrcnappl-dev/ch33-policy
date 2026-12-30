import asyncio

import pytest

from app import mcp_server
from tests.unit.conftest import ANA, FakePDP, deny_decision


def _call(name, args):
    """FastMCP returns (content blocks, structured result). A list result is wrapped under 'result'."""
    _, structured = asyncio.run(mcp_server.mcp.call_tool(name, args))
    return structured["result"] if set(structured) == {"result"} else structured


@pytest.fixture
def bound(make_client):
    make_client(FakePDP())  # binds the gateway to the MCP server
    return mcp_server


def test_mcp_tool_list_names(bound):
    names = {t.name for t in asyncio.run(bound.mcp.list_tools())}
    assert names == {"tool.list", "policy.simulate", "tool.invoke"}


def test_mcp_tool_invoke_runs_allowed_tool(bound):
    out = _call("tool.invoke", {"tenant_id": "t-acme", "user_id": "u-demo-ana", "tool_name": "knowledge.search",
                                "arguments": {"query": "refund"}})
    assert out["executed"] is True
    assert out["decision"]["decision"] == "allow"


def test_mcp_policy_simulate_never_runs_tool(bound, spy):
    out = _call("policy.simulate", {"tenant_id": "t-acme", "user_id": "u-demo-ana", "tool_name": "knowledge.search",
                                    "arguments": {"query": "refund"}})
    assert out["executed"] is False
    assert out["would_execute"] is True


def test_mcp_tool_invoke_denied_returns_not_executed(make_client):
    make_client(FakePDP(deny_decision("missing_permissions")))
    out = _call("tool.invoke", {"tenant_id": "t-acme", "user_id": "u-demo-ana", "tool_name": "knowledge.search",
                                "arguments": {"query": "refund"}})
    assert out["executed"] is False
    assert out["decision"]["reasons"] == ["missing_permissions"]


def test_mcp_tool_list_for_known_principal(bound):
    tools = _call("tool.list", {"tenant_id": "t-acme", "user_id": "u-demo-ana"})
    assert len(tools) == 6
    assert ANA["X-User-Id"] == "u-demo-ana"


def test_mcp_unknown_principal_raises(bound):
    with pytest.raises(Exception):
        _call("tool.list", {"tenant_id": "t-acme", "user_id": "u-nobody"})
