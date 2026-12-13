import asyncio
from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest
from cryptography.fernet import Fernet

from app.core.config import settings
from app.models.provider_credential import ProviderCredential
from app.models.provider_execution import ProviderExecution
from app.services import byok_providers
from app.services.credential_encryption import decrypt_api_key, encrypt_api_key

KEY = "sk-test-provider-secret-1234"


def configure_encryption(monkeypatch):
    monkeypatch.setattr(settings, "BYOK_ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))


def install_http_mock(monkeypatch, handler):
    original = httpx.AsyncClient

    def factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(handler)
        return original(*args, **kwargs)

    monkeypatch.setattr(byok_providers.httpx, "AsyncClient", factory)


def openai_handler(execution_payload=None, execution_status=200):
    def handler(request):
        assert request.headers.get("authorization", "").startswith("Bearer sk-")
        if request.method == "GET" and request.url.path.endswith("/models"):
            return httpx.Response(200, json={"data": [{"id": "gpt-4o-mini"}]})
        return httpx.Response(execution_status, json=execution_payload or {
            "output": [{"type": "message", "content": [{"type": "output_text", "text": "Hello from the model."}]}],
            "usage": {"input_tokens": 4, "output_tokens": 3, "total_tokens": 7},
        })
    return handler


def connect_openai(client, headers):
    return client.post("/provider-credentials/openai", headers=headers, json={"api_key": KEY})


def test_fernet_encrypts_and_authenticates_credentials(monkeypatch):
    configure_encryption(monkeypatch)
    encrypted = encrypt_api_key(KEY)
    assert encrypted != KEY
    assert KEY not in encrypted
    assert decrypt_api_key(encrypted) == KEY


@pytest.mark.parametrize("bad_key", [None, "not-a-fernet-key"])
def test_encryption_rejects_missing_or_invalid_configuration(monkeypatch, bad_key):
    monkeypatch.setattr(settings, "BYOK_ENCRYPTION_KEY", bad_key)
    with pytest.raises(Exception) as exc:
        encrypt_api_key(KEY)
    assert getattr(exc.value, "code", None) == "BYOK_ENCRYPTION_UNAVAILABLE"


def test_connect_encrypts_key_and_returns_only_masked_value(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler())
    response = connect_openai(client, auth)
    assert response.status_code == 201, response.text
    assert response.json()["masked_key"] == "••••1234"
    assert KEY not in response.text
    row = db_session.query(ProviderCredential).one()
    assert row.encrypted_api_key != KEY
    assert decrypt_api_key(row.encrypted_api_key) == KEY
    assert row.encryption_version == "fernet:v1"


def test_invalid_provider_key_is_not_saved_or_returned(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)

    def reject(request):
        return httpx.Response(401, json={"error": {"type": "authentication_error"}})

    install_http_mock(monkeypatch, reject)
    response = connect_openai(client, auth)
    assert response.status_code == 400
    assert KEY not in response.text
    assert db_session.query(ProviderCredential).count() == 0


def test_connect_replace_test_models_and_disconnect(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler())
    assert connect_openai(client, auth).status_code == 201
    assert connect_openai(client, auth).status_code == 409
    replaced = client.put("/provider-credentials/openai", headers=auth,
                          json={"api_key": "sk-replacement-secret-5678"})
    assert replaced.status_code == 200, replaced.text
    assert replaced.json()["masked_key"] == "••••5678"
    assert client.post("/provider-credentials/openai/test", headers=auth).status_code == 200
    models = client.get("/provider-credentials/openai/models", headers=auth)
    assert models.status_code == 200 and models.json()["models"] == ["gpt-4o-mini"]
    assert client.delete("/provider-credentials/openai", headers=auth).status_code == 204
    assert db_session.query(ProviderCredential).count() == 0


def test_credentials_are_isolated_by_user(client, auth, auth2, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler())
    assert connect_openai(client, auth).status_code == 201
    assert client.get("/provider-credentials", headers=auth2).json() == []
    assert client.get("/provider-credentials/openai/models", headers=auth2).status_code == 404
    execution = client.post("/executions", headers=auth2, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert execution.status_code == 404


def test_provider_catalog_requires_auth(client):
    assert client.get("/providers").status_code == 401
    response = client.get("/providers", headers={"Authorization": "Bearer invalid"})
    assert response.status_code == 401


def test_prompt_execution_uses_actual_usage_and_cost_engine(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler())
    assert connect_openai(client, auth).status_code == 201
    from app.services import provider_execution_service
    monkeypatch.setattr(provider_execution_service, "get_pricing", lambda _model: SimpleNamespace(provider="OpenAI"))
    monkeypatch.setattr(provider_execution_service, "calculate_cost", lambda **kwargs: SimpleNamespace(total_cost=0.00125, currency="USD"))

    response = client.post("/executions", headers=auth, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["response"] == "Hello from the model."
    assert body["usage"] == {"input_tokens": 4, "output_tokens": 3, "total_tokens": 7}
    assert body["cost"] == {"amount": 0.00125, "currency": "USD", "status": "available", "reason": None}
    history = db_session.query(ProviderExecution).one()
    assert history.status == "completed"
    assert history.actual_cost == Decimal("0.00125")
    assert not hasattr(history, "prompt") and not hasattr(history, "response")


@pytest.mark.parametrize("provider,payload,input_count,output_count,total_count", [
    ("openai", {"output_text": "ok", "usage": {"input_tokens": 2, "output_tokens": 3, "total_tokens": 5}}, 2, 3, 5),
    ("gemini", {"candidates": [{"content": {"parts": [{"text": "ok"}]}}],
                 "usageMetadata": {"promptTokenCount": 2, "candidatesTokenCount": 3, "totalTokenCount": 6}}, 2, 3, 6),
    ("anthropic", {"content": [{"type": "text", "text": "ok"}],
                    "usage": {"input_tokens": 2, "output_tokens": 3}}, 2, 3, 5),
])
def test_provider_response_and_usage_extraction(monkeypatch, provider, payload, input_count, output_count, total_count):
    async def fake_request(*_args, **_kwargs):
        return payload

    monkeypatch.setattr(byok_providers, "_request", fake_request)
    result = asyncio.run(byok_providers.execute(provider, KEY, "model-x", "prompt", 50))
    assert result.response == "ok"
    assert (result.input_tokens, result.output_tokens, result.total_tokens) == (input_count, output_count, total_count)


def test_missing_provider_usage_is_not_fabricated(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler({"output_text": "ok"}))
    assert connect_openai(client, auth).status_code == 201
    response = client.post("/executions", headers=auth, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert response.status_code == 200
    assert response.json()["usage"] == {"input_tokens": None, "output_tokens": None, "total_tokens": None}
    assert response.json()["cost"]["status"] == "unavailable"
    assert response.json()["cost"]["amount"] is None
    assert db_session.query(ProviderExecution).one().input_tokens is None


def test_cost_is_unavailable_when_cost_engine_has_no_model_pricing(client, auth, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler())
    assert connect_openai(client, auth).status_code == 201
    from cost_engine import UnknownModelError
    from app.services import provider_execution_service
    monkeypatch.setattr(provider_execution_service, "get_pricing",
                        lambda _model: (_ for _ in ()).throw(UnknownModelError("model-x")))
    response = client.post("/executions", headers=auth, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert response.status_code == 200
    assert response.json()["cost"]["status"] == "unavailable"
    assert response.json()["cost"]["amount"] is None


def test_provider_failure_is_normalized_and_recorded(client, auth, db_session, monkeypatch):
    configure_encryption(monkeypatch)
    install_http_mock(monkeypatch, openai_handler({"error": {"code": "insufficient_quota"}}, 429))
    assert connect_openai(client, auth).status_code == 201
    response = client.post("/executions", headers=auth, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert response.status_code == 402
    assert KEY not in response.text
    row = db_session.query(ProviderExecution).one()
    assert row.status == "failed" and row.error_category == "PROVIDER_CREDITS_INSUFFICIENT"


def test_execution_rate_limit_is_applied(client, auth, monkeypatch):
    from app.api import executions as execution_api
    from app.core.exceptions import RateLimitError

    monkeypatch.setattr(execution_api, "check_rate_limit", lambda *_args, **_kwargs: (_ for _ in ()).throw(RateLimitError()))
    response = client.post("/executions", headers=auth, json={
        "provider": "openai", "model": "gpt-4o-mini", "optimized_prompt": "hello"})
    assert response.status_code == 429


def test_provider_timeout_is_normalized_without_retry(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request.url.path)
        raise httpx.ReadTimeout("timed out", request=request)

    install_http_mock(monkeypatch, handler)
    with pytest.raises(byok_providers.ProviderAPIError) as exc:
        asyncio.run(byok_providers.list_models("openai", KEY))
    assert exc.value.status_code == 504
    assert len(calls) == 1


def test_unsupported_provider_is_rejected():
    with pytest.raises(byok_providers.ProviderAPIError) as exc:
        byok_providers.normalize_provider("other")
    assert exc.value.status_code == 422


def test_anthropic_uses_current_official_authorization_headers():
    headers = byok_providers._headers("anthropic", KEY)
    assert headers["Authorization"] == f"Bearer {KEY}"
    assert headers["anthropic-version"] == "2026-10-21"
