import pytest

from app.tools import EXECUTORS, ToolArgumentError, knowledge_search, mask


def test_mask_card_like_numbers_before_phone_rule():
    assert mask("card 4111111111111111 on file") == "card [masked-card] on file"


def test_mask_email_and_phone():
    assert mask("write to jo.demo@example.test or call 555 0100 2233") == "write to [masked-email] or call [masked-phone]"


def test_mask_leaves_plain_text_alone():
    assert mask("Standard delivery takes three to five days.") == "Standard delivery takes three to five days."


def test_knowledge_search_returns_tenant_hits_with_masked_excerpts(store):
    result = knowledge_search(store, "t-acme", {"query": "refund"})
    assert [h["id"] for h in result["hits"]] == ["kb-101"]
    excerpt = result["hits"][0]["excerpt"]
    assert "[masked-email]" in excerpt and "[masked-phone]" in excerpt
    assert "support@example.test" not in excerpt


def test_knowledge_search_never_returns_another_tenants_article(store):
    assert knowledge_search(store, "t-acme", {"query": "globex"})["hits"] == []
    assert [h["id"] for h in knowledge_search(store, "t-globex", {"query": "globex"})["hits"]] == ["kb-201"]


@pytest.mark.parametrize("arguments", [{}, {"query": "   "}, {"query": None}])
def test_knowledge_search_requires_query(store, arguments):
    with pytest.raises(ToolArgumentError):
        knowledge_search(store, "t-acme", arguments)


def test_executors_registry_has_only_the_read_tool():
    assert set(EXECUTORS) == {"knowledge.search"}
