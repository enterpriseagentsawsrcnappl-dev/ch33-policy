"""Plain-Python tool executors. The only place side effects happen.

The gateway (app/agent.py) calls an executor only after an allow decision and never for a
simulation. Catalog entries without an executor (writes, financial and destructive tools)
can be decided on but never run.
"""

from __future__ import annotations

import re
from typing import Any

from app.store import Store


class ToolArgumentError(ValueError):
    pass


_CARD = re.compile(r"\b\d{13,19}\b")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_PHONE = re.compile(r"\+?\d[\d -]{7,}\d")


def mask(text: str) -> str:
    """Mask card-like numbers, emails and phone numbers. Card runs first so it is not read as a phone."""
    text = _CARD.sub("[masked-card]", text)
    text = _EMAIL.sub("[masked-email]", text)
    return _PHONE.sub("[masked-phone]", text)


def knowledge_search(store: Store, tenant_id: str, arguments: dict[str, Any]) -> dict[str, Any]:
    """Search the tenant's synthetic articles. Excerpts are masked before they leave the tool."""
    query = str(arguments.get("query") or "").strip().lower()
    if not query:
        raise ToolArgumentError("query is required")
    hits = []
    for article in store.list("article"):
        if article["tenant_id"] != tenant_id:
            continue
        if query in (article["title"] + " " + article["body"]).lower():
            hits.append({"id": article["id"], "title": article["title"], "excerpt": mask(article["body"][:160])})
    return {"query": query, "hits": hits[:5]}


EXECUTORS = {"knowledge.search": knowledge_search}
