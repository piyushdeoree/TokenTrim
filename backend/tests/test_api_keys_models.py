import pytest
from decimal import Decimal


def test_api_key_lifecycle(client, auth):
    r = client.post("/api-keys", json={"name": "ci"}, headers=auth)
    assert r.status_code == 201
    created = r.json()
    assert created["key"].startswith("acp_")
    listed = client.get("/api-keys", headers=auth).json()
    assert len(listed) == 1 and "key" not in listed[0] and "key_hash" not in listed[0]

    # the key authenticates requests
    assert client.get("/auth/me", headers={"X-API-Key": created["key"]}).status_code == 200
    assert client.get("/auth/me", headers={"X-API-Key": "acp_wrong"}).status_code == 401

    assert client.delete(f"/api-keys/{created['id']}", headers=auth).status_code == 204
    assert client.get("/auth/me", headers={"X-API-Key": created["key"]}).status_code == 401


def test_cannot_delete_other_users_key(client, auth, auth2):
    kid = client.post("/api-keys", json={"name": "k"}, headers=auth).json()["id"]
    assert client.delete(f"/api-keys/{kid}", headers=auth2).status_code == 404


def test_models_and_pricing(client, auth):
    from cost_engine import get_pricing
    from cost_engine.pricing import list_pricing_decimal

    models = client.get("/models", headers=auth).json()
    assert len(models) >= 1 and models[0]["pricing"]["input_price_per_1k"] > 0
    pricing = client.get("/models/pricing", headers=auth).json()
    assert isinstance(pricing, list) and pricing[0]["currency"] == "USD"
    central = get_pricing(pricing[0]["model"])
    assert pricing[0]["input_price_per_1k"] == pytest.approx(central.input_price_per_million / 1000)
    assert pricing[0]["pricing_status"] == central.pricing_status
    assert pricing[0]["pricing_version"] == central.pricing_version
    configured = {entry.model: entry for entry in list_pricing_decimal()}
    assert all(row["currency"] == configured[row["model"]].currency for row in pricing)
    assert all(row["currency"] == "USD" for row in pricing)
    assert client.get(f"/models/{models[0]['id']}", headers=auth).json()["name"] == models[0]["name"]
    assert client.get("/models/99999", headers=auth).status_code == 404


def test_compare_costs_uses_cost_engine_for_verified_models_and_excludes_unavailable(client, auth, monkeypatch):
    """The comparison endpoint must use one token basis and never rank unverified rows."""
    from app.services import model_service
    from cost_engine import get_pricing
    import cost_engine

    def verified_snapshot(model):
        entry = get_pricing(model.name)
        if model.name not in {"gpt-4o", "gpt-4o-mini"}:
            return None
        return model_service.PricingSnapshot(
            input_price_per_1k=Decimal(str(entry.input_price_per_million)) / Decimal(1000),
            output_price_per_1k=Decimal(str(entry.output_price_per_million)) / Decimal(1000),
            currency=entry.currency, pricing_status="official_verified", pricing_version=entry.pricing_version,
            context_window=entry.context_window, source_url="https://developers.openai.com/api/docs/pricing",
            last_verified="2026-11-19T00:00:00+00:00", retrieved_at="2026-11-19T00:00:00+00:00",
            effective_from=None, pricing_conditions={}, pricing_tiers=[])

    monkeypatch.setattr(model_service, "current_pricing", verified_snapshot)
    monkeypatch.setattr(cost_engine, "pricing_freshness", lambda entry: {"stale": False})

    response = client.post("/models/compare-costs", headers=auth, json={
        "original_input_tokens": 1000, "optimized_input_tokens": 500, "predicted_output_tokens": 100,
    })
    assert response.status_code == 200, response.text
    rows = {row["model"]: row for row in response.json()["rows"]}
    assert rows["gpt-4o"]["available"] is True
    assert rows["gpt-4o-mini"]["available"] is True
    assert rows["gpt-4o"]["original_cost"] > rows["gpt-4o"]["optimized_cost"]
    assert rows["gpt-4o"]["savings"] == pytest.approx(
        rows["gpt-4o"]["original_cost"] - rows["gpt-4o"]["optimized_cost"])
    assert rows["gpt-4o"]["savings_percent"] == pytest.approx(35.714286, rel=1e-5)
    assert rows["claude-sonnet"] == {"model": "claude-sonnet", "provider": "anthropic",
                                     "input_price_per_1k": None, "output_price_per_1k": None,
                                     "currency": None, "pricing_status": None, "source_url": None,
                                     "last_verified": None, "original_cost": None, "optimized_cost": None,
                                     "savings": None, "savings_percent": None, "available": False,
                                     "unavailable_reason": "Pricing unavailable"}
    assert response.json()["lowest_cost_model"] == "gpt-4o-mini"
