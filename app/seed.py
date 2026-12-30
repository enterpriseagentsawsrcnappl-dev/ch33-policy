"""Synthetic demo data only. Tenant, user and article identifiers are obviously fake."""

from __future__ import annotations

from app.store import Store

TOOLS = [
    {"name": "knowledge.search", "tenant_id": "t-acme", "risk": "read_only",
     "required_permissions": ["runs:read"], "enabled": True, "trust_level": "first_party"},
    {"name": "partner.lookup", "tenant_id": "t-acme", "risk": "read_only",
     "required_permissions": ["runs:read"], "enabled": True, "trust_level": "untrusted"},
    {"name": "legacy.export", "tenant_id": "t-acme", "risk": "read_only",
     "required_permissions": ["runs:read"], "enabled": False, "trust_level": "first_party"},
    {"name": "ticket.create", "tenant_id": "t-acme", "risk": "internal_write",
     "required_permissions": ["runs:create", "tickets:write"], "enabled": True, "trust_level": "first_party"},
    {"name": "refund.issue", "tenant_id": "t-acme", "risk": "financial",
     "required_permissions": ["payments:write"], "enabled": True, "trust_level": "first_party"},
    {"name": "records.purge", "tenant_id": "t-acme", "risk": "destructive",
     "required_permissions": ["records:purge"], "enabled": True, "trust_level": "first_party"},
]

PRINCIPALS = [
    {"tenant_id": "t-acme", "user_id": "u-demo-ana", "roles": ["business_user"],
     "permissions": ["runs:read", "runs:create", "knowledge:read"]},
    {"tenant_id": "t-acme", "user_id": "u-demo-raj", "roles": ["platform_admin"],
     "permissions": ["runs:read", "runs:create", "tickets:write", "payments:write", "records:purge", "policies:read"]},
    {"tenant_id": "t-globex", "user_id": "u-demo-lee", "roles": ["business_user"],
     "permissions": ["runs:read"]},
]

ARTICLES = [
    {"id": "kb-101", "tenant_id": "t-acme", "title": "Refund policy overview",
     "body": "Refunds for synthetic orders go to the card on file. Questions: support@example.test or 555 0100 2233."},
    {"id": "kb-102", "tenant_id": "t-acme", "title": "Shipping times",
     "body": "Synthetic shipping guide. Standard delivery takes three to five days."},
    {"id": "kb-201", "tenant_id": "t-globex", "title": "Globex sample article",
     "body": "Synthetic article for another tenant, used to test tenant isolation."},
]


def seed(store: Store) -> None:
    """Idempotent: records that already exist are left as they are."""
    for tool in TOOLS:
        if store.get("tool", tool["name"]) is None:
            store.put("tool", {**tool, "id": tool["name"]})
    for p in PRINCIPALS:
        key = f"{p['tenant_id']}:{p['user_id']}"
        if store.get("principal", key) is None:
            store.put("principal", {**p, "id": key})
    for article in ARTICLES:
        if store.get("article", article["id"]) is None:
            store.put("article", dict(article))
