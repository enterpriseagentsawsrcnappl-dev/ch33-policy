"""Policy decision point (PDP): OPA over HTTP, fail closed.

If OPA cannot answer within the timeout (after the bounded retries), or answers with an
unexpected shape, or anything else goes wrong, the decision is DENY with reason
`policy_unavailable`. Nothing in this module treats a failure as an allow.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

log = logging.getLogger("policy.pdp")

UNAVAILABLE_REASON = "policy_unavailable"


@dataclass(frozen=True)
class PolicyDecision:
    allow: bool
    reasons: tuple[str, ...]
    policy_version: str
    source: str = "opa"  # opa | unavailable

    @property
    def decision(self) -> str:
        return "allow" if self.allow else "deny"

    def as_dict(self) -> dict[str, Any]:
        return {
            "decision": self.decision,
            "policy_version": self.policy_version,
            "reasons": list(self.reasons),
            "source": self.source,
        }


def unavailable() -> PolicyDecision:
    return PolicyDecision(False, (UNAVAILABLE_REASON,), "unknown", source="unavailable")


class PolicyDecisionPoint(Protocol):
    def decide(self, policy_input: dict[str, Any]) -> PolicyDecision: ...

    def health(self) -> bool: ...


@dataclass
class OpaPolicyDecisionPoint:
    base_url: str
    timeout_s: float = 1.0
    path: str = "/v1/data/platform/authz/result"
    retries: int = 1
    _client: httpx.Client | None = field(default=None, repr=False)

    def _http(self) -> httpx.Client:
        if self._client is None:
            self._client = httpx.Client(base_url=self.base_url, timeout=self.timeout_s)
        return self._client

    def decide(self, policy_input: dict[str, Any]) -> PolicyDecision:
        for attempt in range(self.retries + 1):
            try:
                response = self._http().post(self.path, json={"input": policy_input})
                response.raise_for_status()
                return _parse_result(response.json())
            except httpx.HTTPError as exc:  # timeout, connection error, HTTP status: retry
                log.warning("policy decision point attempt %d failed: %s", attempt + 1, type(exc).__name__)
            except Exception as exc:  # bad JSON or bad shape, or anything unexpected: no retry
                log.warning("policy decision point answer rejected: %s", type(exc).__name__)
                return unavailable()
        return unavailable()

    def health(self) -> bool:
        try:
            return self._http().get("/health").status_code == 200
        except httpx.HTTPError:
            return False


def _parse_result(body: Any) -> PolicyDecision:
    result = body.get("result") if isinstance(body, dict) else None
    if not isinstance(result, dict) or not isinstance(result.get("allow"), bool):
        raise ValueError("unexpected OPA response shape")
    return PolicyDecision(
        allow=result["allow"],
        reasons=tuple(str(r) for r in result.get("reasons", [])),
        policy_version=str(result.get("policy_version", "unknown")),
    )


def tool_policy_input(
    *,
    action: str,
    tenant_id: str,
    roles: tuple[str, ...] | list[str],
    permissions: frozenset[str] | set[str],
    allowed_classifications: list[str] | tuple[str, ...],
    tool: dict[str, Any],
    approved: bool = False,
) -> dict[str, Any]:
    """Input document for platform.authz. Built from the verified subject and the catalog tool."""
    return {
        "action": action,
        "subject": {
            "tenant_id": tenant_id,
            "roles": list(roles),
            "permissions": sorted(permissions),
        },
        "resource": {
            "type": "tool",
            "id": tool["name"],
            "tenant_id": tool["tenant_id"],
            "risk": tool["risk"],
            "required_permissions": list(tool["required_permissions"]),
            "enabled": tool["enabled"],
            "trust_level": tool["trust_level"],
        },
        "context": {"approved": approved, "allowed_classifications": list(allowed_classifications)},
    }
