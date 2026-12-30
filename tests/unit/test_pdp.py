import httpx
import pytest

from app.pdp import OpaPolicyDecisionPoint, PolicyDecision, tool_policy_input
from app.seed import TOOLS
from tests.unit.conftest import json_handler, opa_stub

TOOL = next(t for t in TOOLS if t["name"] == "ticket.create")


class _Recorder:
    def __init__(self, handler):
        self.handler = handler
        self.calls = 0
        self.url = None
        self.body = None

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        self.url = str(request.url)
        self.body = request.read()
        return self.handler(request)


# ---- decision value object ---------------------------------------------------

def test_decision_as_dict_for_allow():
    d = PolicyDecision(True, ("ok",), "v3")
    assert d.decision == "allow"
    assert d.as_dict() == {"decision": "allow", "policy_version": "v3", "reasons": ["ok"], "source": "opa"}


def test_decision_as_dict_for_unavailable_is_deny():
    d = PolicyDecision(False, ("policy_unavailable",), "unknown", source="unavailable")
    assert d.decision == "deny"
    assert d.as_dict()["source"] == "unavailable"


# ---- decide() against OPA answers --------------------------------------------

def test_decide_posts_input_and_returns_allow():
    rec = _Recorder(json_handler({"result": {"allow": True, "reasons": [], "policy_version": "2026.12.1"}}))
    decision = opa_stub(rec).decide({"action": "tool.invoke"})
    assert rec.url == "http://opa.test/v1/data/platform/authz/result"
    assert b'"input"' in rec.body and b"tool.invoke" in rec.body
    assert decision.allow is True and decision.policy_version == "2026.12.1" and decision.source == "opa"


def test_decide_returns_deny_from_opa_with_reasons():
    decision = opa_stub(_Recorder(json_handler({"result": {"allow": False, "reasons": ["tool_disabled"]}}))).decide({})
    assert decision.allow is False
    assert decision.reasons == ("tool_disabled",)
    assert decision.policy_version == "unknown"
    assert decision.source == "opa"


def test_decide_uses_custom_path():
    rec = _Recorder(json_handler({"result": {"allow": True}}))
    pdp = opa_stub(rec)
    pdp.path = "/v1/data/custom/allow"
    pdp.decide({})
    assert rec.url.endswith("/v1/data/custom/allow")


@pytest.mark.parametrize(
    "payload",
    [{}, {"result": None}, {"result": "allow"}, {"result": {"reasons": []}}, {"result": {"allow": "yes"}}, ["not", "an", "object"]],
)
def test_decide_fails_closed_on_unexpected_shape(payload):
    decision = opa_stub(json_handler(payload)).decide({})
    assert decision.allow is False
    assert decision.reasons == ("policy_unavailable",)
    assert decision.source == "unavailable"


def test_decide_fails_closed_on_http_500_after_retry():
    rec = _Recorder(json_handler({"error": "boom"}, status=500))
    decision = opa_stub(rec).decide({})
    assert decision.allow is False and decision.source == "unavailable"
    assert rec.calls == 2  # one attempt plus one retry, both bounded


def test_decide_fails_closed_on_timeout_after_retry():
    def slow(request):
        raise httpx.ReadTimeout("slow OPA", request=request)

    rec = _Recorder(slow)
    decision = opa_stub(rec).decide({})
    assert decision.allow is False
    assert decision.reasons == ("policy_unavailable",)
    assert rec.calls == 2


def test_decide_fails_closed_on_connection_error():
    def handler(request):
        raise httpx.ConnectError("refused", request=request)

    assert opa_stub(handler).decide({}).allow is False


def test_decide_fails_closed_on_non_json_body_without_retry():
    rec = _Recorder(lambda request: httpx.Response(200, content=b"<html>not json</html>"))
    decision = opa_stub(rec).decide({})
    assert decision.allow is False and decision.source == "unavailable"
    assert rec.calls == 1  # a bad answer is not retried


def test_decide_recovers_when_retry_succeeds():
    state = {"n": 0}

    def handler(request):
        state["n"] += 1
        if state["n"] == 1:
            raise httpx.ConnectError("blip", request=request)
        return httpx.Response(200, json={"result": {"allow": True, "reasons": [], "policy_version": "v1"}})

    decision = opa_stub(handler).decide({})
    assert decision.allow is True and decision.source == "opa"
    assert state["n"] == 2


def test_no_retries_means_one_attempt():
    rec = _Recorder(json_handler({"error": "boom"}, status=503))
    pdp = opa_stub(rec)
    pdp.retries = 0
    assert pdp.decide({}).allow is False
    assert rec.calls == 1


def test_unreachable_real_socket_fails_closed():
    pdp = OpaPolicyDecisionPoint("http://127.0.0.1:9", timeout_s=0.2, retries=0)
    decision = pdp.decide({"action": "tool.invoke"})
    assert decision.allow is False
    assert decision.reasons == ("policy_unavailable",)


# ---- health() ----------------------------------------------------------------

def test_health_true_on_200():
    assert opa_stub(lambda r: httpx.Response(200, json={})).health() is True


def test_health_false_on_non_200():
    assert opa_stub(lambda r: httpx.Response(503)).health() is False


def test_health_false_when_unreachable():
    def handler(request):
        raise httpx.ConnectError("down", request=request)

    assert opa_stub(handler).health() is False


# ---- client lifecycle ----------------------------------------------------------

def test_http_client_created_lazily_and_reused():
    pdp = OpaPolicyDecisionPoint("http://opa.example", timeout_s=2.0)
    assert pdp._client is None
    first = pdp._http()
    assert pdp._http() is first
    assert first.timeout.read == 2.0
    first.close()


def test_pdp_repr_hides_client():
    assert "_client" not in repr(OpaPolicyDecisionPoint("http://opa.example"))


# ---- tool_policy_input() -------------------------------------------------------

def test_tool_input_describes_subject_and_tool():
    inp = tool_policy_input(
        action="tool.invoke", tenant_id="t-acme", roles=("business_user",),
        permissions={"tickets:write", "runs:create"}, allowed_classifications=["internal"], tool=TOOL, approved=True,
    )
    assert inp["action"] == "tool.invoke"
    assert inp["subject"] == {"tenant_id": "t-acme", "roles": ["business_user"], "permissions": ["runs:create", "tickets:write"]}
    assert inp["resource"] == {
        "type": "tool", "id": "ticket.create", "tenant_id": "t-acme", "risk": "internal_write",
        "required_permissions": ["runs:create", "tickets:write"], "enabled": True, "trust_level": "first_party",
    }
    assert inp["context"] == {"approved": True, "allowed_classifications": ["internal"]}


def test_tool_input_approval_defaults_to_false():
    inp = tool_policy_input(action="tool.invoke", tenant_id="t-acme", roles=[], permissions=frozenset(),
                            allowed_classifications=(), tool=TOOL)
    assert inp["context"]["approved"] is False
