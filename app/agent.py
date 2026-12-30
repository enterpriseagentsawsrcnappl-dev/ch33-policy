"""Tool gateway: the one place that decides and then acts for a tool call.

Plain decide-then-act loop (no LangGraph): there is no multi-step workflow state here.
For each call the gateway builds the policy input, asks the PDP, records the decision with
its policy version, and runs the executor only on allow and only for a real invocation.
A simulation returns the decision and never runs the executor.
"""

from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Protocol

from app.pdp import PolicyDecision, PolicyDecisionPoint, tool_policy_input, unavailable
from app.store import Store

log = logging.getLogger("policy.decisions")

Executor = Callable[[Store, str, dict[str, Any]], dict[str, Any]]


class UnknownTool(LookupError):
    pass


class ToolNotImplemented(RuntimeError):
    pass


class DecisionSink(Protocol):
    def emit(self, entry: dict[str, Any]) -> None: ...


@dataclass(frozen=True)
class Principal:
    tenant_id: str
    user_id: str
    roles: tuple[str, ...]
    permissions: frozenset[str]


@dataclass(frozen=True)
class GatewayResult:
    executed: bool
    decision: PolicyDecision
    result: dict[str, Any] | None

    def as_dict(self) -> dict[str, Any]:
        return {"executed": self.executed, "decision": self.decision.as_dict(), "result": self.result}


class ToolGateway:
    def __init__(
        self,
        store: Store,
        pdp: PolicyDecisionPoint,
        executors: dict[str, Executor],
        sink: DecisionSink | None = None,
    ) -> None:
        self._store = store
        self._pdp = pdp
        self._executors = executors
        self._sink = sink

    def principal(self, tenant_id: str, user_id: str) -> Principal | None:
        rec = self._store.get("principal", f"{tenant_id}:{user_id}")
        if rec is None:
            return None
        return Principal(rec["tenant_id"], rec["user_id"], tuple(rec["roles"]), frozenset(rec["permissions"]))

    def list_tools(self, principal: Principal) -> list[dict[str, Any]]:
        return [
            {**tool, "executable": tool["name"] in self._executors}
            for tool in self._store.list("tool")
            if tool["tenant_id"] == principal.tenant_id
        ]

    def is_executable(self, name: str) -> bool:
        return name in self._executors

    def check(self, principal: Principal, name: str, arguments: dict[str, Any], *, simulate: bool) -> GatewayResult:
        tool = self._store.get("tool", name)
        if tool is None:
            raise UnknownTool(name)
        decision = self._decide(principal, tool, "simulate" if simulate else "invoke")
        if simulate or not decision.allow:
            return GatewayResult(executed=False, decision=decision, result=None)
        executor = self._executors.get(name)
        if executor is None:
            raise ToolNotImplemented(name)
        return GatewayResult(executed=True, decision=decision, result=executor(self._store, principal.tenant_id, arguments))

    def _decide(self, principal: Principal, tool: dict[str, Any], mode: str) -> PolicyDecision:
        policy_input = tool_policy_input(
            action="tool.invoke",
            tenant_id=principal.tenant_id,
            roles=principal.roles,
            permissions=principal.permissions,
            allowed_classifications=(),
            tool=tool,
            approved=False,  # no approval gate is implemented: side-effect tools are denied
        )
        try:
            decision = self._pdp.decide(policy_input)
        except Exception:  # the PDP itself failed: fail closed
            log.warning("policy decision point raised; denying the call")
            decision = unavailable()
        self._record(principal, tool["name"], mode, decision)
        return decision

    def _record(self, principal: Principal, tool_name: str, mode: str, decision: PolicyDecision) -> None:
        """Logs and stores the decision with its policy version. Arguments and user ids are never stored."""
        subject = hashlib.sha256(f"{principal.tenant_id}:{principal.user_id}".encode()).hexdigest()[:16]
        entry = {
            "tenant_id": principal.tenant_id,
            "subject": subject,
            "tool": tool_name,
            "mode": mode,
            "decision": decision.decision,
            "reasons": list(decision.reasons),
            "policy_version": decision.policy_version,
            "source": decision.source,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self._store.put("decision", entry)
        log.info(json.dumps(entry, sort_keys=True))
        if self._sink is not None:
            self._sink.emit(entry)
