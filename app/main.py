"""HTTP API for the tool policy gateway. Swagger UI at /docs, OpenAPI at /openapi.json.

Caller identity comes from headers the gateway sets (X-Tenant-Id, X-User-Id), never from the body.
Every call to /invoke or /simulate is decided by OPA before anything runs; if OPA does not
answer, the call is denied (fail closed).
"""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import mcp_server
from app.agent import Principal, ToolGateway, ToolNotImplemented, UnknownTool
from app.config import Settings, get_settings
from app.pdp import OpaPolicyDecisionPoint, PolicyDecisionPoint
from app.seed import seed
from app.store import Store, build_store
from app.tools import EXECUTORS, ToolArgumentError


class ErrorOut(BaseModel):
    code: str
    message: str


class ToolOut(BaseModel):
    name: str
    tenant_id: str
    risk: str
    required_permissions: list[str]
    enabled: bool
    trust_level: str
    executable: bool = Field(description="True when the gateway has an executor for this tool.")


class DecisionOut(BaseModel):
    decision: Literal["allow", "deny"]
    reasons: list[str]
    policy_version: str = Field(description="Version of the Rego bundle that decided; 'unknown' when OPA did not answer.")
    source: Literal["opa", "unavailable"]


class InvokeIn(BaseModel):
    arguments: dict[str, Any] = Field(default_factory=dict, description="Tool arguments; validated by the tool.")


class InvokeOut(BaseModel):
    executed: bool
    decision: DecisionOut
    result: dict[str, Any] | None = None


class SimulateOut(BaseModel):
    executed: Literal[False] = Field(default=False, description="Always false: a simulation never runs the tool.")
    would_execute: bool = Field(description="True when the decision is allow and the tool has an executor.")
    decision: DecisionOut


class DecisionLogOut(BaseModel):
    tenant_id: str
    subject: str = Field(description="Hashed subject; no user id is stored.")
    tool: str
    mode: Literal["invoke", "simulate"]
    decision: Literal["allow", "deny"]
    reasons: list[str]
    policy_version: str
    source: Literal["opa", "unavailable"]
    created_at: str


class ReadyOut(BaseModel):
    status: Literal["ready"]
    policy_decision_point: Literal["up"]


router = APIRouter()


def get_gateway(request: Request) -> ToolGateway:
    return request.app.state.gateway


def get_store(request: Request) -> Store:
    return request.app.state.store


def get_principal(request: Request, gateway: ToolGateway = Depends(get_gateway)) -> Principal:
    tenant_id = request.headers.get("X-Tenant-Id")
    user_id = request.headers.get("X-User-Id")
    if not tenant_id or not user_id:
        raise HTTPException(status_code=401, detail={"code": "unauthenticated", "message": "X-Tenant-Id and X-User-Id headers are required"})
    principal = gateway.principal(tenant_id, user_id)
    if principal is None:
        raise HTTPException(status_code=401, detail={"code": "unauthenticated", "message": "unknown principal"})
    return principal


def _decision_out(decision: Any) -> DecisionOut:
    return DecisionOut(**decision.as_dict())


@router.get("/health/live", tags=["health"], summary="Liveness probe")
def live() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/health/ready", tags=["health"], summary="Readiness probe; 503 when the decision point is down",
            response_model=ReadyOut, responses={503: {"model": ErrorOut}})
def ready(request: Request) -> ReadyOut:
    pdp: PolicyDecisionPoint = request.app.state.pdp
    if not pdp.health():
        raise HTTPException(status_code=503, detail={"code": "policy_unavailable", "message": "OPA decision point is not answering"})
    return ReadyOut(status="ready", policy_decision_point="up")


@router.get("/v1/tools", response_model=list[ToolOut], tags=["tools"], summary="Catalog tools for the caller's tenant",
            responses={401: {"model": ErrorOut}})
def list_tools(principal: Principal = Depends(get_principal), gateway: ToolGateway = Depends(get_gateway)) -> list[ToolOut]:
    return [ToolOut(**t) for t in gateway.list_tools(principal)]


@router.post("/v1/tools/{name}/invoke", response_model=InvokeOut, tags=["tools"],
             summary="Invoke a tool if the policy decision allows it",
             responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 404: {"model": ErrorOut},
                        422: {"model": ErrorOut}, 501: {"model": ErrorOut}})
def invoke_tool(name: str, body: InvokeIn, principal: Principal = Depends(get_principal),
                gateway: ToolGateway = Depends(get_gateway)) -> InvokeOut:
    try:
        result = gateway.check(principal, name, body.arguments, simulate=False)
    except UnknownTool:
        raise HTTPException(status_code=404, detail={"code": "not_found", "message": f"tool {name} is not in the catalog"})
    except ToolNotImplemented:
        raise HTTPException(status_code=501, detail={"code": "not_implemented", "message": f"tool {name} has no executor"})
    except ToolArgumentError as exc:
        raise HTTPException(status_code=422, detail={"code": "validation_error", "message": str(exc)})
    if not result.executed:
        code = "policy_unavailable" if result.decision.source == "unavailable" else "policy_denied"
        reasons = ", ".join(result.decision.reasons) or "no reason given"
        raise HTTPException(status_code=403, detail={"code": code, "message": f"call denied by policy: {reasons}"})
    return InvokeOut(executed=True, decision=_decision_out(result.decision), result=result.result)


@router.post("/v1/tools/{name}/simulate", response_model=SimulateOut, tags=["tools"],
             summary="Return the policy decision for a call without running the tool",
             responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def simulate_tool(name: str, body: InvokeIn, principal: Principal = Depends(get_principal),
                  gateway: ToolGateway = Depends(get_gateway)) -> SimulateOut:
    try:
        result = gateway.check(principal, name, body.arguments, simulate=True)
    except UnknownTool:
        raise HTTPException(status_code=404, detail={"code": "not_found", "message": f"tool {name} is not in the catalog"})
    return SimulateOut(
        would_execute=result.decision.allow and gateway.is_executable(name),
        decision=_decision_out(result.decision),
    )


@router.get("/v1/decisions", response_model=list[DecisionLogOut], tags=["decisions"],
            summary="Recent policy decisions for the caller's tenant, newest first",
            responses={401: {"model": ErrorOut}})
def list_decisions(principal: Principal = Depends(get_principal), store: Store = Depends(get_store),
                   limit: int = Query(default=50, ge=1, le=200)) -> list[DecisionLogOut]:
    rows = [r for r in store.list("decision") if r["tenant_id"] == principal.tenant_id]
    rows.sort(key=lambda r: r["created_at"], reverse=True)
    return [DecisionLogOut(**{k: v for k, v in r.items() if k != "id"}) for r in rows[:limit]]


def create_app(settings: Settings | None = None, store: Store | None = None,
               pdp: PolicyDecisionPoint | None = None, executors: dict | None = None,
               sink: Any = None) -> FastAPI:
    """Build the app. Tests inject a store, a fake PDP and spy executors; the default is OPA over HTTP."""
    settings = settings or get_settings()
    store = store or build_store(settings.database_url)
    seed(store)
    if pdp is None:
        pdp = OpaPolicyDecisionPoint(settings.opa_url, timeout_s=settings.opa_timeout_s,
                                     path=settings.opa_decision_path, retries=settings.opa_retries)
    if sink is None and settings.cloudwatch_log_group:
        from app.aws import CloudWatchDecisionSink

        sink = CloudWatchDecisionSink(settings.cloudwatch_log_group, settings.cloudwatch_log_stream, settings.aws_region)

    gateway = ToolGateway(store, pdp, EXECUTORS if executors is None else executors, sink)
    mcp_server.bind_gateway(gateway)

    app = FastAPI(
        title="Tool Policy Enforcement Gateway (ch33)",
        version="0.1.0",
        description="Checks every tool call against an Open Policy Agent decision point before it runs. "
                    "Denies when the decision point is unavailable. A simulation route returns decisions and never runs a tool.",
    )
    app.state.store = store
    app.state.gateway = gateway
    app.state.pdp = pdp

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, dict) else {"code": "error", "message": str(exc.detail)}
        return JSONResponse(status_code=exc.status_code, content=detail)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        message = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors())
        return JSONResponse(status_code=422, content={"code": "validation_error", "message": message})

    app.include_router(router)
    return app


app = create_app()
