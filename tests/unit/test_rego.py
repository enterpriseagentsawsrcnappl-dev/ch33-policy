"""Rego suite and a live OPA check. Both skip cleanly when the `opa` CLI is not installed.

The Python suite above never needs OPA. When `opa` is on PATH, the Rego tests run here too,
and the live test checks that the PDP client gets the same answers from a real OPA server.
"""

import shutil
import socket
import subprocess
import time
from pathlib import Path

import httpx
import pytest

from app.pdp import OpaPolicyDecisionPoint, tool_policy_input
from app.seed import PRINCIPALS, TOOLS

ROOT = Path(__file__).resolve().parents[2]
OPA = shutil.which("opa")
needs_opa = pytest.mark.skipif(OPA is None, reason="opa CLI not installed; Rego suite runs in CI where opa is installed")


@needs_opa
def test_ac_rego_suite_passes_in_ci():
    result = subprocess.run([OPA, "test", str(ROOT / "policies")], cwd=ROOT, capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS" in result.stdout


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _wait_ready(url: str, timeout_s: float = 15.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            if httpx.get(f"{url}/health", timeout=0.5).status_code == 200:
                return
        except httpx.HTTPError:
            time.sleep(0.2)
    raise RuntimeError("opa server did not start")


@needs_opa
def test_live_opa_decisions_through_pdp_client_and_fail_closed_after_stop():
    port = _free_port()
    url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [OPA, "run", "--server", "--addr", f"127.0.0.1:{port}", str(ROOT / "policies/platform/authz.rego")],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        _wait_ready(url)
        pdp = OpaPolicyDecisionPoint(url, timeout_s=2.0, retries=1)
        tools = {t["name"]: t for t in TOOLS}
        ana = next(p for p in PRINCIPALS if p["user_id"] == "u-demo-ana")
        lee = next(p for p in PRINCIPALS if p["user_id"] == "u-demo-lee")

        def decide(principal, tool_name):
            return pdp.decide(tool_policy_input(
                action="tool.invoke", tenant_id=principal["tenant_id"], roles=principal["roles"],
                permissions=principal["permissions"], allowed_classifications=(), tool=tools[tool_name]))

        allowed = decide(ana, "knowledge.search")
        assert allowed.allow is True and allowed.source == "opa"
        assert allowed.policy_version == "2026.12.1"

        cross_tenant = decide(lee, "knowledge.search")
        assert cross_tenant.allow is False and "tenant_mismatch" in cross_tenant.reasons

        write = decide(ana, "ticket.create")
        assert write.allow is False and "approval_required" in write.reasons

        disabled = decide(ana, "legacy.export")
        assert "tool_disabled" in disabled.reasons
    finally:
        proc.terminate()
        proc.wait(timeout=10)

    after_stop = OpaPolicyDecisionPoint(url, timeout_s=0.5, retries=0).decide({"action": "tool.invoke"})
    assert after_stop.allow is False
    assert after_stop.reasons == ("policy_unavailable",)
