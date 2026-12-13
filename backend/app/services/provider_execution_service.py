import logging
import time
from decimal import Decimal
from uuid import uuid4

from sqlalchemy.orm import Session

from cost_engine import UnknownModelError, calculate_cost, get_pricing

from app.core.config import settings
from app.models.provider_execution import ProviderExecution
from app.schemas.byok import ExecutionCostOut, ExecutionUsageOut, PromptExecutionOut, PromptExecutionRequest
from app.services import byok_providers
from app.services.byok_providers import ProviderAPIError
from app.services.provider_credential_service import credential_for_execution

log = logging.getLogger(__name__)

_PROVIDER_ALIASES = {
    "openai": {"openai"},
    "gemini": {"gemini", "google", "google gemini"},
    "anthropic": {"anthropic", "claude", "anthropic claude"},
}


def _actual_cost(provider: str, model: str, input_tokens: int | None,
                 output_tokens: int | None) -> tuple[ExecutionCostOut, Decimal | None]:
    if input_tokens is None or output_tokens is None:
        return ExecutionCostOut(status="unavailable", reason="usage_unavailable"), None
    try:
        pricing = get_pricing(model)
        if hasattr(pricing, "provider") and pricing.provider.strip().lower() not in _PROVIDER_ALIASES.get(provider, {provider}):
            return ExecutionCostOut(status="unavailable", reason="provider_model_mismatch"), None
        result = calculate_cost(model=model, input_tokens=input_tokens, output_tokens=output_tokens)
        amount = getattr(result, "total_cost", None)
        currency = getattr(result, "currency", None) or "USD"
        if amount is None or not currency:
            return ExecutionCostOut(status="unavailable", reason="pricing_unavailable"), None
        dec = getattr(result, "total_cost_decimal", None)
        if dec is None:
            dec = Decimal(str(amount))
        return ExecutionCostOut(amount=float(amount), currency=currency, status="available"), dec
    except UnknownModelError:
        return ExecutionCostOut(status="unavailable", reason="pricing_unavailable"), None
    except Exception:
        # Provider execution must still be returned when TokenTrim lacks a usable price.
        log.exception("Cost Engine could not price BYOK usage (provider=%s, model=%s)", provider, model)
        return ExecutionCostOut(status="unavailable", reason="pricing_unavailable"), None


def _save_execution(db: Session, *, execution_id: str, user_id: int, request: PromptExecutionRequest,
                    duration_ms: int, status: str, cost: ExecutionCostOut, actual_cost_dec: Decimal | None = None,
                    input_tokens: int | None = None, output_tokens: int | None = None,
                    total_tokens: int | None = None, error_category: str | None = None) -> None:
    db.add(ProviderExecution(
        execution_id=execution_id, user_id=user_id, provider=request.provider, model=request.model,
        input_tokens=input_tokens, output_tokens=output_tokens, total_tokens=total_tokens,
        actual_cost=actual_cost_dec if actual_cost_dec is not None else (Decimal(str(cost.amount)) if cost.amount is not None else None),
        currency=cost.currency, cost_status=cost.status, duration_ms=duration_ms,
        status=status, error_category=error_category))
    db.commit()


async def execute_prompt(db: Session, user_id: int, request: PromptExecutionRequest) -> PromptExecutionOut:
    if len(request.optimized_prompt) > settings.MAX_PROMPT_CHARS:
        raise ProviderAPIError(422, "PROMPT_TOO_LONG", "The optimized prompt exceeds the configured length limit.")
    credential, api_key = credential_for_execution(db, user_id, request.provider)
    execution_id = str(uuid4())
    started = time.monotonic()
    try:
        available_models = await byok_providers.list_models(credential.provider, api_key)
        if request.model not in available_models and not (
            credential.provider == "gemini" and f"models/{request.model}" in available_models
        ):
            raise ProviderAPIError(400, "PROVIDER_MODEL_NOT_FOUND", "The selected model is not available for this provider account.")
        result = await byok_providers.execute(
            credential.provider, api_key, request.model, request.optimized_prompt,
            request.max_output_tokens, request.temperature)
    except ProviderAPIError as exc:
        duration_ms = int((time.monotonic() - started) * 1000)
        if exc.code == "PROVIDER_AUTHENTICATION_FAILED":
            credential.status = "invalid"
        _save_execution(db, execution_id=execution_id, user_id=user_id, request=request,
                        duration_ms=duration_ms, status="failed",
                        cost=ExecutionCostOut(status="unavailable", reason="execution_failed"),
                        error_category=exc.code)
        raise
    duration_ms = int((time.monotonic() - started) * 1000)
    cost, actual_cost_dec = _actual_cost(credential.provider, request.model, result.input_tokens, result.output_tokens)
    _save_execution(db, execution_id=execution_id, user_id=user_id, request=request,
                    duration_ms=duration_ms, status="completed", cost=cost, actual_cost_dec=actual_cost_dec,
                    input_tokens=result.input_tokens, output_tokens=result.output_tokens,
                    total_tokens=result.total_tokens)
    return PromptExecutionOut(
        execution_id=execution_id, provider=credential.provider, model=request.model, response=result.response,
        usage=ExecutionUsageOut(input_tokens=result.input_tokens, output_tokens=result.output_tokens,
                                total_tokens=result.total_tokens),
        cost=cost, duration_ms=duration_ms, status="completed")
