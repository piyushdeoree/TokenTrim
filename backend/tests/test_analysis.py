import pytest
from types import SimpleNamespace
from app.core.config import settings

from tests.conftest import PROMPT, analyze

KEYS = {"original_tokens", "optimized_tokens", "tokens_saved", "reduction_percentage", "predicted_output_tokens",
        "estimated_cost", "potential_saving", "pricing_status", "pricing_version", "pricing_source_url",
        "issues", "suggestions", "optimized_prompt", "prompt_id", "complexity_score"}


def test_analyze_success_shape_and_math(client, auth, project):
    r = analyze(client, auth, project_id=project["id"])
    assert r.status_code == 200, r.text
    b = r.json()
    assert set(b) == KEYS
    assert b["tokens_saved"] == b["original_tokens"] - b["optimized_tokens"] > 0
    assert b["reduction_percentage"] == pytest.approx(b["tokens_saved"] / b["original_tokens"] * 100, abs=0.01)
    from cost_engine import get_pricing
    pricing = get_pricing("gpt-4o-mini")
    expected = (b["original_tokens"] * pricing.input_price_per_million
                + b["predicted_output_tokens"] * pricing.output_price_per_million) / 1_000_000
    assert b["estimated_cost"] == pytest.approx(expected, rel=1e-4)
    assert b["pricing_status"] == pricing.pricing_status
    assert b["pricing_version"] == pricing.pricing_version
    assert 0 < b["potential_saving"] < b["estimated_cost"]
    assert b["optimized_prompt"].strip()


def test_analyze_without_project_is_allowed(client, auth):
    assert analyze(client, auth).status_code == 200


@pytest.mark.parametrize("body,code", [
    ({"prompt": "   ", "model": "gpt-4o"}, 422),
    ({"prompt": "", "model": "gpt-4o"}, 422),
    ({"prompt": "hello"}, 422),                       # missing model
    ({"prompt": "hello", "model": ""}, 422),
    ({"model": "gpt-4o"}, 422),                       # missing prompt
    ({"prompt": "x" * 50001, "model": "gpt-4o"}, 422),
    ({"prompt": "hello", "model": "no-such-model"}, 400),
    ({"prompt": "hello", "model": "gpt-4o", "project_id": 9999}, 404),
])
def test_analyze_invalid_requests(client, auth, body, code):
    r = client.post("/api/analyze-prompt", json=body, headers=auth)
    assert r.status_code == code and "error" in r.json()


def test_analyze_unauthorized(client):
    assert client.post("/api/analyze-prompt", json={"prompt": PROMPT, "model": "gpt-4o"}).status_code == 401


def test_cannot_analyze_into_someone_elses_project(client, project, make_user):
    eve = make_user("eve@example.com", "Eve")
    assert analyze(client, eve, project_id=project["id"]).status_code == 404


def test_analyze_with_api_key(client, auth):
    secret = client.post("/api-keys", json={"name": "k"}, headers=auth).json()["key"]
    r = client.post("/api/analyze-prompt", json={"prompt": PROMPT, "model": "gpt-4o"}, headers={"X-API-Key": secret})
    assert r.status_code == 200
    assert client.post("/api/analyze-prompt", json={"prompt": PROMPT, "model": "gpt-4o"},
                       headers={"X-API-Key": "acp_wrong"}).status_code == 401


def test_analyze_rate_limit(client, auth, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, "RATE_LIMIT_PER_MINUTE", 2)
    codes = [analyze(client, auth).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_nlp_engine_failure_is_a_clean_502(client, auth, monkeypatch):
    from app.services import stubs

    def boom(*a, **k):
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr(stubs.nlp_engine, "analyze_prompt", boom)
    r = analyze(client, auth)
    assert r.status_code == 502 and r.json()["error"]["code"] == "NLP_SERVICE_ERROR"
    assert "secret internal detail" not in r.text and "Traceback" not in r.text
    assert client.get("/usage", headers=auth).json()["items"] == []  # nothing saved on failure


def test_ml_engine_failure_is_a_clean_502(client, auth, monkeypatch):
    from app.services import cost_service

    def boom(*a, **k):
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr(settings, "USE_STUB_ENGINES", False)
    monkeypatch.setattr(cost_service, "_engine", lambda: SimpleNamespace(calculate_cost_decimal=boom))
    r = analyze(client, auth)
    assert r.status_code == 502 and r.json()["error"]["code"] == "ML_SERVICE_ERROR"
    assert "secret internal detail" not in r.text


def test_missing_engines_without_stubs_gives_502(client, auth, monkeypatch):
    from app.core.exceptions import NLPServiceError
    from app.services import nlp_service

    def unavailable():
        raise NLPServiceError("Prompt analysis service is currently unavailable.")

    monkeypatch.setattr(nlp_service, "_engine", unavailable)
    assert analyze(client, auth).status_code == 502
