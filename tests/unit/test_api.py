from app.pdp import PolicyDecision
from tests.unit.conftest import ANA, LEE, RAJ, FakePDP, allow_decision, deny_decision, opa_stub
import httpx


def _outage_pdp():
    def refuse(request):
        raise httpx.ConnectError("refused", request=request)

    return opa_stub(refuse)


# ---- health ----------------------------------------------------------------------

def test_liveness_ok(client):
    r = client.get("/health/live")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_readiness_ok_when_opa_answers(make_client):
    c = make_client(FakePDP(healthy=True))
    r = c.get("/health/ready")
    assert r.status_code == 200
    assert r.json() == {"status": "ready", "policy_decision_point": "up"}


def test_readiness_503_when_opa_down_uses_error_envelope(make_client):
    r = make_client(FakePDP(healthy=False)).get("/health/ready")
    assert r.status_code == 503
    assert r.json()["code"] == "policy_unavailable"


# ---- catalog ---------------------------------------------------------------------

def test_list_tools_for_caller_tenant(client):
    r = client.get("/v1/tools", headers=ANA)
    assert r.status_code == 200
    tools = {t["name"]: t for t in r.json()}
    assert len(tools) == 6
    assert tools["knowledge.search"]["executable"] is True
    assert tools["ticket.create"]["executable"] is False


def test_list_tools_other_tenant_sees_none(client):
    assert client.get("/v1/tools", headers=LEE).json() == []


def test_missing_identity_headers_are_401_envelope(client):
    r = client.get("/v1/tools")
    assert r.status_code == 401
    assert r.json()["code"] == "unauthenticated"


def test_unknown_principal_is_401(client):
    r = client.get("/v1/tools", headers={"X-Tenant-Id": "t-acme", "X-User-Id": "u-nobody"})
    assert r.status_code == 401


# ---- invoke ----------------------------------------------------------------------

def test_invoke_allowed_runs_tool_and_masks_excerpt(real_client):
    r = real_client.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": "refund"}})
    assert r.status_code == 200
    body = r.json()
    assert body["executed"] is True
    assert body["decision"]["decision"] == "allow"
    assert body["decision"]["policy_version"] == "2026.12.1"
    excerpt = body["result"]["hits"][0]["excerpt"]
    assert "[masked-email]" in excerpt and "support@example.test" not in excerpt


def test_invoke_passes_arguments_and_tenant_to_executor(client):
    client.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": "refund"}})
    assert client.app.state.spy.calls == [("t-acme", {"query": "refund"})]


def test_invoke_denied_is_403_and_does_not_run(make_client, spy):
    c = make_client(FakePDP(deny_decision("missing_permissions")))
    r = c.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": "refund"}})
    assert r.status_code == 403
    assert r.json()["code"] == "policy_denied"
    assert "missing_permissions" in r.json()["message"]
    assert spy.calls == []


def test_ac_invoke_during_opa_outage_is_denied_and_does_not_run(make_client, spy):
    c = make_client(_outage_pdp())
    for _ in range(10):
        r = c.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": "refund"}})
        assert r.status_code == 403
        assert r.json()["code"] == "policy_unavailable"
    assert spy.calls == []


def test_invoke_unknown_tool_is_404(client):
    r = client.post("/v1/tools/no.such/invoke", headers=ANA, json={})
    assert r.status_code == 404
    assert r.json()["code"] == "not_found"


def test_invoke_allowed_tool_without_executor_is_501(make_client, spy):
    c = make_client(FakePDP(allow_decision()))
    r = c.post("/v1/tools/ticket.create/invoke", headers=ANA, json={"arguments": {}})
    assert r.status_code == 501
    assert r.json()["code"] == "not_implemented"


def test_invoke_empty_query_is_422_from_tool(real_client):
    r = real_client.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": " "}})
    assert r.status_code == 422
    assert r.json() == {"code": "validation_error", "message": "query is required"}


def test_invoke_bad_body_is_422_envelope(client):
    r = client.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": "not-an-object"})
    assert r.status_code == 422
    assert r.json()["code"] == "validation_error"
    assert "arguments" in r.json()["message"]


def test_invoke_side_effect_tool_is_denied_by_real_decision_shape(client):
    # Default FakePDP allows, so use a deny carrying the approval reason the Rego policy would give.
    client.app.state.pdp.decision = PolicyDecision(False, ("approval_required",), "2026.12.1")
    r = client.post("/v1/tools/ticket.create/invoke", headers=RAJ, json={"arguments": {}})
    assert r.status_code == 403
    assert "approval_required" in r.json()["message"]


# ---- simulate --------------------------------------------------------------------

def test_simulate_returns_decision_and_never_runs_tool(client):
    r = client.post("/v1/tools/knowledge.search/simulate", headers=ANA, json={"arguments": {"query": "refund"}})
    assert r.status_code == 200
    body = r.json()
    assert body["executed"] is False
    assert body["would_execute"] is True
    assert body["decision"]["decision"] == "allow"
    assert client.app.state.spy.calls == []


def test_simulate_deny_would_not_execute(make_client, spy):
    c = make_client(FakePDP(deny_decision("tool_disabled")))
    body = c.post("/v1/tools/knowledge.search/simulate", headers=ANA, json={}).json()
    assert body["would_execute"] is False
    assert body["decision"]["reasons"] == ["tool_disabled"]
    assert spy.calls == []


def test_simulate_allowed_without_executor_would_not_execute(make_client, spy):
    body = make_client(FakePDP(allow_decision())).post("/v1/tools/refund.issue/simulate", headers=RAJ, json={}).json()
    assert body["decision"]["decision"] == "allow"
    assert body["would_execute"] is False
    assert spy.calls == []


def test_simulate_during_outage_denies_and_never_runs(make_client, spy):
    body = make_client(_outage_pdp()).post("/v1/tools/knowledge.search/simulate", headers=ANA, json={}).json()
    assert body["decision"]["source"] == "unavailable"
    assert body["would_execute"] is False
    assert spy.calls == []


def test_simulate_unknown_tool_is_404(client):
    assert client.post("/v1/tools/nope/simulate", headers=ANA, json={}).status_code == 404


def test_cross_tenant_caller_is_denied_when_policy_says_so(make_client, spy):
    c = make_client(FakePDP(deny_decision("tenant_mismatch")))
    r = c.post("/v1/tools/knowledge.search/invoke", headers=LEE, json={"arguments": {"query": "x"}})
    assert r.status_code == 403
    assert "tenant_mismatch" in r.json()["message"]
    assert spy.calls == []


# ---- decision log ----------------------------------------------------------------

def test_decisions_list_is_tenant_scoped_and_records_policy_version(client):
    client.post("/v1/tools/knowledge.search/simulate", headers=ANA, json={})
    client.post("/v1/tools/knowledge.search/invoke", headers=ANA, json={"arguments": {"query": "refund"}})
    rows = client.get("/v1/decisions", headers=ANA).json()
    assert len(rows) == 2
    assert {r["mode"] for r in rows} == {"simulate", "invoke"}
    assert all(r["policy_version"] == "2026.12.1" for r in rows)
    assert all("u-demo-ana" not in str(r) for r in rows)
    assert client.get("/v1/decisions", headers=LEE).json() == []


def test_decisions_limit_is_validated(client):
    assert client.get("/v1/decisions?limit=0", headers=ANA).status_code == 422


# ---- documentation ---------------------------------------------------------------

def test_every_route_has_summary_tags_and_typed_responses(client):
    spec = client.get("/openapi.json").json()
    assert spec["info"]["title"].startswith("Tool Policy")
    for path, methods in spec["paths"].items():
        for method, op in methods.items():
            assert op.get("summary"), f"{method} {path} has no summary"
            assert op.get("tags"), f"{method} {path} has no tags"
            assert "200" in op["responses"], f"{method} {path} has no 200 response"


def test_swagger_ui_is_served(client):
    r = client.get("/docs")
    assert r.status_code == 200
    assert "swagger" in r.text.lower()
