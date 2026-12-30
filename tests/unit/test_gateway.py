import re

import pytest

from app.agent import Principal, ToolGateway, ToolNotImplemented, UnknownTool
from app.pdp import OpaPolicyDecisionPoint
from tests.unit.conftest import CaptureSink, FakePDP, SpyExecutor, VERSION, allow_decision, deny_decision, opa_stub

ANA = Principal("t-acme", "u-demo-ana", ("business_user",), frozenset({"runs:read", "runs:create", "knowledge:read"}))
LEE = Principal("t-globex", "u-demo-lee", ("business_user",), frozenset({"runs:read"}))


def _refusing_stub(kind):
    """Outage doubles, each a different way for OPA to fail to give an allow."""
    import httpx

    def connect(request):
        raise httpx.ConnectError("refused", request=request)

    def timeout(request):
        raise httpx.ReadTimeout("slow", request=request)

    def server_error(request):
        return httpx.Response(500, json={"error": "boom"})

    def not_json(request):
        return httpx.Response(200, content=b"<html>")

    def bad_shape(request):
        return httpx.Response(200, json={"result": {"allow": "maybe"}})

    handlers = {"connect": connect, "timeout": timeout, "server_error": server_error, "not_json": not_json, "bad_shape": bad_shape}
    return opa_stub(handlers[kind])


OUTAGES = ["connect", "timeout", "server_error", "not_json", "bad_shape", "pdp_raises"]


def _outage_pdp(kind):
    if kind == "pdp_raises":
        return FakePDP(raises=RuntimeError("client bug"))
    return _refusing_stub(kind)


# ---- acceptance: outage denies 100% of calls ------------------------------------

@pytest.mark.parametrize("kind", OUTAGES)
def test_ac_decision_point_outage_denies_every_call(store, spy, kind):
    gateway = ToolGateway(store, _outage_pdp(kind), {"knowledge.search": spy})
    results = [gateway.check(ANA, "knowledge.search", {"query": "refund"}, simulate=False) for _ in range(25)]
    assert all(r.executed is False for r in results)
    assert all(r.decision.allow is False for r in results)
    assert all(r.decision.reasons == ("policy_unavailable",) for r in results)
    assert all(r.decision.source == "unavailable" for r in results)
    assert spy.calls == []  # the tool never ran


# ---- simulation and deny never run the tool -------------------------------------

def test_ac_simulation_never_invokes_tool(store, spy):
    gateway = ToolGateway(store, FakePDP(allow_decision()), {"knowledge.search": spy})
    result = gateway.check(ANA, "knowledge.search", {"query": "refund"}, simulate=True)
    assert result.executed is False
    assert result.decision.allow is True
    assert result.result is None
    assert spy.calls == []


def test_deny_never_invokes_tool(store, spy):
    gateway = ToolGateway(store, FakePDP(deny_decision("missing_permissions")), {"knowledge.search": spy})
    result = gateway.check(ANA, "knowledge.search", {"query": "refund"}, simulate=False)
    assert result.executed is False and result.result is None
    assert result.decision.reasons == ("missing_permissions",)
    assert spy.calls == []


def test_allow_invokes_executor_once_with_tenant_and_arguments(store, spy):
    gateway = ToolGateway(store, FakePDP(allow_decision()), {"knowledge.search": spy})
    result = gateway.check(ANA, "knowledge.search", {"query": "refund"}, simulate=False)
    assert result.executed is True
    assert result.result == {"ran": True}
    assert spy.calls == [("t-acme", {"query": "refund"})]


def test_unknown_tool_raises_and_runs_nothing(store, spy):
    gateway = ToolGateway(store, FakePDP(), {"knowledge.search": spy})
    with pytest.raises(UnknownTool):
        gateway.check(ANA, "no.such.tool", {}, simulate=False)
    assert spy.calls == []


def test_allowed_tool_without_executor_raises_not_implemented(store, spy):
    gateway = ToolGateway(store, FakePDP(allow_decision()), {"knowledge.search": spy})
    with pytest.raises(ToolNotImplemented):
        gateway.check(ANA, "ticket.create", {}, simulate=False)
    assert spy.calls == []


# ---- policy input and logging ---------------------------------------------------

def test_policy_input_carries_verified_subject_and_tool(store, spy):
    pdp = FakePDP()
    gateway = ToolGateway(store, pdp, {"knowledge.search": spy})
    gateway.check(LEE, "knowledge.search", {"query": "x"}, simulate=True)
    policy_input = pdp.inputs[0]
    assert policy_input["subject"]["tenant_id"] == "t-globex"
    assert policy_input["resource"]["tenant_id"] == "t-acme"
    assert policy_input["resource"]["id"] == "knowledge.search"
    assert policy_input["context"]["approved"] is False


def test_every_logged_decision_records_policy_version(store, spy):
    pdp = FakePDP()
    gateway = ToolGateway(store, pdp, {"knowledge.search": spy})
    gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=False)
    pdp.decision = deny_decision("tool_disabled")
    gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=True)
    gateway._pdp = _refusing_stub("connect")
    gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=False)
    decisions = store.list("decision")
    assert len(decisions) == 3
    assert [d["policy_version"] for d in decisions] == [VERSION, VERSION, "unknown"]
    assert all(d["policy_version"] for d in decisions)


def test_decision_log_holds_no_user_id_or_arguments(store, spy):
    gateway = ToolGateway(store, FakePDP(), {"knowledge.search": spy})
    gateway.check(ANA, "knowledge.search", {"query": "secret phrase 555 0100 2233"}, simulate=False)
    entry = store.list("decision")[0]
    assert "u-demo-ana" not in str(entry)
    assert "secret phrase" not in str(entry)
    assert re.fullmatch(r"[0-9a-f]{16}", entry["subject"])
    assert entry["mode"] == "invoke" and entry["tool"] == "knowledge.search"


def test_sink_receives_each_decision(store, spy):
    sink = CaptureSink()
    gateway = ToolGateway(store, FakePDP(), {"knowledge.search": spy}, sink=sink)
    gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=True)
    gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=False)
    assert [e["mode"] for e in sink.entries] == ["simulate", "invoke"]
    assert all(e["policy_version"] == VERSION for e in sink.entries)


# ---- principals and catalog visibility ------------------------------------------

def test_principal_lookup_known_and_unknown(gateway):
    p = gateway.principal("t-acme", "u-demo-ana")
    assert p is not None and "runs:read" in p.permissions
    assert gateway.principal("t-acme", "u-nobody") is None
    assert gateway.principal("t-globex", "u-demo-ana") is None


def test_list_tools_is_tenant_scoped_and_marks_executable(gateway):
    tools = gateway.list_tools(ANA)
    assert len(tools) == 6
    executable = {t["name"] for t in tools if t["executable"]}
    assert executable == {"knowledge.search"}
    assert gateway.list_tools(LEE) == []


def test_is_executable(gateway):
    assert gateway.is_executable("knowledge.search") is True
    assert gateway.is_executable("refund.issue") is False


def test_pdp_outage_with_real_client_type_is_used(store, spy):
    gateway = ToolGateway(store, OpaPolicyDecisionPoint("http://127.0.0.1:9", timeout_s=0.2, retries=0), {"knowledge.search": spy})
    result = gateway.check(ANA, "knowledge.search", {"query": "a"}, simulate=False)
    assert result.executed is False and spy.calls == []
