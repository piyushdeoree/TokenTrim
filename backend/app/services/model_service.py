from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from cost_engine import UnknownModelError, get_pricing, pricing_freshness
from app.core.exceptions import NotFoundError
from app.models.llm_model import LLMModel
from app.repositories import model_repository
from app.schemas.llm_model import CostComparisonRequest, CostComparisonResponse, CostComparisonRow, ModelOut, PricingOut


@dataclass(frozen=True)
class PricingSnapshot:
    input_price_per_1k: Decimal
    output_price_per_1k: Decimal
    currency: str
    pricing_status: str
    pricing_version: int
    context_window: int | None
    source_url: str | None
    last_verified: str | None
    retrieved_at: str | None
    effective_from: datetime | None
    pricing_conditions: dict
    pricing_tiers: list
    id: int | None = None


def current_pricing(model: LLMModel) -> PricingSnapshot | None:
    """Resolve all current rates and verification metadata from Cost Engine."""
    try:
        entry = get_pricing(model.name)
    except UnknownModelError:
        return None
    effective_from = None
    if entry.effective_date:
        effective_from = datetime.fromisoformat(entry.effective_date.replace("Z", "+00:00"))
    status = entry.pricing_status
    freshness = pricing_freshness(entry)
    if status == "official_verified" and freshness.get("stale"):
        status = "stale"
    return PricingSnapshot(
        input_price_per_1k=Decimal(str(entry.input_price_per_million)) / Decimal(1000),
        output_price_per_1k=Decimal(str(entry.output_price_per_million)) / Decimal(1000),
        currency=entry.currency,
        pricing_status=status,
        pricing_version=entry.pricing_version,
        context_window=entry.context_window,
        source_url=entry.source_url,
        last_verified=entry.last_verified,
        retrieved_at=entry.retrieved_at,
        effective_from=effective_from,
        pricing_conditions=entry.pricing_conditions or {},
        pricing_tiers=entry.pricing_tiers or [],
    )


def pricing_out(model: LLMModel) -> PricingOut | None:
    p = current_pricing(model)
    if p is None:
        return None
    return PricingOut(
        model_id=model.id, model=model.name, provider=model.provider,
        input_price_per_1k=float(p.input_price_per_1k), output_price_per_1k=float(p.output_price_per_1k),
        currency=p.currency, effective_from=p.effective_from, pricing_status=p.pricing_status,
        pricing_version=p.pricing_version, context_window=p.context_window, source_url=p.source_url,
        last_verified=p.last_verified, retrieved_at=p.retrieved_at,
        pricing_conditions=p.pricing_conditions, pricing_tiers=p.pricing_tiers)


def model_out(model: LLMModel) -> ModelOut:
    pricing = pricing_out(model)
    return ModelOut(id=model.id, name=model.name, provider=pricing.provider if pricing else model.provider,
                    display_name=model.display_name,
                    context_window=pricing.context_window if pricing else model.context_window,
                    is_active=model.is_active, pricing=pricing)


def list_models(db: Session) -> list[ModelOut]:
    return [model_out(m) for m in model_repository.list_active(db)]


def list_pricing(db: Session) -> list[PricingOut]:
    return [p for m in model_repository.list_active(db) if (p := pricing_out(m))]


def compare_costs(db: Session, request: CostComparisonRequest) -> CostComparisonResponse:
    """Compare one analysis across active models using Cost Engine calculations.

    Only pricing fetched and verified by the Cost Engine's official adapters is
    eligible for a cost comparison.  Catalog entries without that provenance are
    intentionally returned as unavailable instead of being presented as prices.
    """
    from cost_engine import calculate_cost_decimal, pricing_freshness

    rows: list[CostComparisonRow] = []
    valid_rows: list[CostComparisonRow] = []
    for model in model_repository.list_active(db):
        pricing = current_pricing(model)
        if pricing is None:
            rows.append(CostComparisonRow(model=model.name, provider=model.provider, available=False,
                                          unavailable_reason="Pricing unavailable"))
            continue

        fresh = pricing_freshness(get_pricing(model.name))
        verified = pricing.pricing_status == "official_verified" and not fresh["stale"]
        common = dict(model=model.name, provider=model.provider,
                      input_price_per_1k=float(pricing.input_price_per_1k),
                      output_price_per_1k=float(pricing.output_price_per_1k), currency=pricing.currency,
                      pricing_status=pricing.pricing_status, source_url=pricing.source_url,
                      last_verified=pricing.last_verified)
        if not verified:
            rows.append(CostComparisonRow(**common, available=False, unavailable_reason="Pricing unavailable"))
            continue
        try:
            original = calculate_cost_decimal(
                model.name, request.original_input_tokens, request.predicted_output_tokens)
            optimized = calculate_cost_decimal(
                model.name, request.optimized_input_tokens, request.predicted_output_tokens)
            savings = original - optimized
            original_float, optimized_float, savings_float = float(original), float(optimized), float(savings)
            row = CostComparisonRow(
                **common, available=True, original_cost=original_float, optimized_cost=optimized_float,
                savings=savings_float,
                savings_percent=(savings_float / original_float * 100) if original_float else 0.0)
            rows.append(row)
            valid_rows.append(row)
        except (ValueError, KeyError):
            rows.append(CostComparisonRow(**common, available=False, unavailable_reason="Pricing unavailable"))

    lowest = min(valid_rows, key=lambda row: (row.optimized_cost or 0, row.model)) if valid_rows else None
    return CostComparisonResponse(
        original_input_tokens=request.original_input_tokens,
        optimized_input_tokens=request.optimized_input_tokens,
        predicted_output_tokens=request.predicted_output_tokens,
        rows=rows, lowest_cost_model=lowest.model if lowest else None)


def get_model(db: Session, model_id: int) -> ModelOut:
    m = model_repository.get(db, model_id)
    if m is None:
        raise NotFoundError("Model not found.")
    return model_out(m)
