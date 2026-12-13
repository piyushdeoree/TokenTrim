from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PricingOut(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    model_id: int
    model: str
    provider: str
    input_price_per_1k: float
    output_price_per_1k: float
    currency: str
    effective_from: datetime | None = None
    pricing_status: str
    pricing_version: int
    context_window: int | None = None
    source_url: str | None = None
    last_verified: str | None = None
    retrieved_at: str | None = None
    pricing_conditions: dict = Field(default_factory=dict)
    pricing_tiers: list = Field(default_factory=list)


class ModelOut(BaseModel):
    id: int
    name: str
    provider: str
    display_name: str
    context_window: int | None
    is_active: bool
    pricing: PricingOut | None = None


class CostComparisonRequest(BaseModel):
    """Token counts from one completed prompt analysis, shared by every model."""

    original_input_tokens: int = Field(ge=0)
    optimized_input_tokens: int = Field(ge=0)
    predicted_output_tokens: int = Field(ge=0)

    @field_validator("optimized_input_tokens")
    @classmethod
    def optimized_tokens_do_not_exceed_original(cls, value: int, info):
        original = info.data.get("original_input_tokens")
        if original is not None and value > original:
            raise ValueError("optimized_input_tokens cannot exceed original_input_tokens")
        return value


class CostComparisonRow(BaseModel):
    model: str
    provider: str
    input_price_per_1k: float | None = None
    output_price_per_1k: float | None = None
    currency: str | None = None
    pricing_status: str | None = None
    source_url: str | None = None
    last_verified: str | None = None
    original_cost: float | None = None
    optimized_cost: float | None = None
    savings: float | None = None
    savings_percent: float | None = None
    available: bool
    unavailable_reason: str | None = None


class CostComparisonResponse(BaseModel):
    original_input_tokens: int
    optimized_input_tokens: int
    predicted_output_tokens: int
    rows: list[CostComparisonRow]
    lowest_cost_model: str | None = None
