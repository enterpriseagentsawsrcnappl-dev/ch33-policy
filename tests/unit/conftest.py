"""Shared fixtures. No network, no OPA, no AWS, no Docker: the PDP is a fake or an HTTP stub."""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.agent import ToolGateway
from app.config import Settings
from app.main import create_app
from app.pdp import OpaPolicyDecisionPoint, PolicyDecision
from app.store import MemoryStore
from app.seed import seed

VERSION = "2026.12.1"
ANA = {"X-Tenant-Id": "t-acme", "X-User-Id": "u-demo-ana"}
RAJ = {"X-Tenant-Id": "t-acme", "X-User-Id": "u-demo-raj"}
LEE = {"X-Tenant-Id": "t-globex", "X-User-Id": "u-demo-lee"}


def allow_decision() -> PolicyDecision:
    return PolicyDecision(True, (), VERSION)


def deny_decision(*reasons: str) -> PolicyDecision:
    return PolicyDecision(False, reasons or ("missing_permissions",), VERSION)


class FakePDP:
    """Decision point double: returns a fixed decision, or raises, and records every input it was given."""

    def __init__(self, decision: PolicyDecision | None = None, raises: Exception | None = None, healthy: bool = True):
        self.decision = decision or allow_decision()
        self.raises = raises
        self.healthy = healthy
        self.inputs: list[dict[str, Any]] = []

    def decide(self, policy_input: dict[str, Any]) -> PolicyDecision:
        self.inputs.append(policy_input)
        if self.raises is not None:
            raise self.raises
        return self.decision

    def health(self) -> bool:
        return self.healthy


def opa_stub(handler) -> OpaPolicyDecisionPoint:
    """A real OPA client whose HTTP transport is an in-process handler. Never touches the network."""
    pdp = OpaPolicyDecisionPoint("http://opa.test", timeout_s=0.5, retries=1)
    pdp._client = httpx.Client(base_url="http://opa.test", transport=httpx.MockTransport(handler))
    return pdp


def json_handler(payload: Any, status: int = 200) -> Any:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status, json=payload)

    return handler


class SpyExecutor:
    """Counts invocations so tests can prove a tool did or did not run."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def __call__(self, store, tenant_id: str, arguments: dict[str, Any]) -> dict[str, Any]:
        self.calls.append((tenant_id, dict(arguments)))
        return {"ran": True}


class CaptureSink:
    def __init__(self) -> None:
        self.entries: list[dict[str, Any]] = []

    def emit(self, entry: dict[str, Any]) -> None:
        self.entries.append(entry)


@pytest.fixture
def store() -> MemoryStore:
    s = MemoryStore()
    seed(s)
    return s


@pytest.fixture
def spy() -> SpyExecutor:
    return SpyExecutor()


@pytest.fixture
def gateway(store, spy) -> ToolGateway:
    return ToolGateway(store, FakePDP(), {"knowledge.search": spy})


@pytest.fixture
def client(store, spy):
    """API client with a fake PDP (allow by default) and a spy executor. Tests change app.state.pdp to alter the decision."""
    app = create_app(settings=Settings(), store=store, pdp=FakePDP(), executors={"knowledge.search": spy})
    with TestClient(app) as c:
        c.app.state.spy = spy
        yield c


@pytest.fixture
def real_client(store):
    """API client wired to the real executors (for masking and argument-validation checks)."""
    app = create_app(settings=Settings(), store=store, pdp=FakePDP())
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_client(store, spy):
    def build(pdp, sink=None):
        app = create_app(settings=Settings(), store=store, pdp=pdp, executors={"knowledge.search": spy}, sink=sink)
        return TestClient(app)

    return build
