from app.seed import TOOLS, seed
from app.store import MemoryStore, build_store


def test_memory_store_put_get_list():
    s = MemoryStore()
    rec = s.put("x", {"id": "a1", "v": 1})
    assert rec["id"] == "a1"
    assert s.get("x", "a1") == {"id": "a1", "v": 1}
    assert s.get("x", "missing") is None
    assert [r["id"] for r in s.list("x")] == ["a1"]
    assert s.list("other") == []


def test_memory_store_generates_id_and_returns_copies():
    s = MemoryStore()
    rec = s.put("x", {"v": 1})
    assert rec["id"]
    rec["v"] = 99
    assert s.get("x", rec["id"])["v"] == 1


def test_build_store_without_url_is_memory():
    assert isinstance(build_store(None), MemoryStore)


def test_seed_is_idempotent_and_keeps_existing_records():
    s = MemoryStore()
    seed(s)
    seed(s)
    assert len(s.list("tool")) == len(TOOLS) == 6
    s.put("tool", {**s.get("tool", "knowledge.search"), "enabled": False})
    seed(s)
    assert s.get("tool", "knowledge.search")["enabled"] is False
