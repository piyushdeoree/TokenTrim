"""Small HTTP adapters for official provider APIs; no provider secrets are logged."""
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import httpx

from app.core.config import settings
from app.core.exceptions import AppError


class ProviderAPIError(AppError):
    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        super().__init__(message)


@dataclass(frozen=True)
class ProviderResult:
    response: str
    input_tokens: int | None
    output_tokens: int | None
    total_tokens: int | None


PROVIDERS = {
    "openai": {"display_name": "OpenAI", "models_url": "https://api.openai.com/v1/models"},
    "gemini": {"display_name": "Google Gemini", "models_url": "https://generativelanguage.googleapis.com/v1beta/models"},
    "anthropic": {"display_name": "Anthropic Claude", "models_url": "https://api.anthropic.com/v1/models"},
}


def normalize_provider(provider: str) -> str:
    normalized = provider.strip().lower()
    if normalized not in PROVIDERS:
        raise ProviderAPIError(422, "UNSUPPORTED_PROVIDER", "Supported providers are openai, gemini, and anthropic.")
    return normalized


def _client_timeout() -> httpx.Timeout:
    timeout = max(1.0, min(float(settings.BYOK_PROVIDER_TIMEOUT_SECONDS), 120.0))
    return httpx.Timeout(timeout, connect=min(timeout, 10.0))


def _headers(provider: str, api_key: str) -> dict[str, str]:
    if provider == "openai":
        return {"Authorization": f"Bearer {api_key}"}
    if provider == "gemini":
        return {"x-goog-api-key": api_key}
    return {"Authorization": f"Bearer {api_key}", "anthropic-version": "2026-10-21"}


def _error_from_response(response: httpx.Response) -> ProviderAPIError:
    status = response.status_code
    code_hint = ""
    try:
        body = response.json()
        error = body.get("error", {}) if isinstance(body, dict) else {}
        code_hint = " ".join(str(error.get(k, "")) for k in ("code", "type", "status", "message")).lower()
    except (ValueError, AttributeError):
        pass
    if status in (401, 403) or any(hint in code_hint for hint in ("invalid_api_key", "invalid api key", "authentication_error")):
        return ProviderAPIError(400, "PROVIDER_AUTHENTICATION_FAILED", "The provider rejected this API key.")
    if status in (400, 402, 429) and any(hint in code_hint for hint in ("quota", "billing", "credit", "insufficient")):
        return ProviderAPIError(402, "PROVIDER_CREDITS_INSUFFICIENT", "The provider account has insufficient available credits.")
    if status == 429:
        return ProviderAPIError(429, "PROVIDER_RATE_LIMITED", "The provider rate limit was reached. Try again later.")
    if status == 404 or (status == 400 and "model" in code_hint and "not found" in code_hint):
        return ProviderAPIError(400, "PROVIDER_MODEL_NOT_FOUND", "The provider does not recognize the selected model.")
    if status == 408:
        return ProviderAPIError(504, "PROVIDER_TIMEOUT", "The provider request timed out.")
    if status >= 500:
        return ProviderAPIError(502, "PROVIDER_UNAVAILABLE", "The provider is temporarily unavailable.")
    return ProviderAPIError(502, "PROVIDER_REQUEST_FAILED", "The provider could not complete the request.")


async def _request(method: str, url: str, provider: str, api_key: str, **kwargs) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=_client_timeout(), follow_redirects=False) as client:
            response = await client.request(method, url, headers=_headers(provider, api_key), **kwargs)
    except httpx.TimeoutException:
        raise ProviderAPIError(504, "PROVIDER_TIMEOUT", "The provider request timed out.") from None
    except httpx.RequestError:
        raise ProviderAPIError(502, "PROVIDER_UNAVAILABLE", "Could not reach the provider.") from None
    if not response.is_success:
        raise _error_from_response(response)
    try:
        payload = response.json()
    except ValueError:
        raise ProviderAPIError(502, "PROVIDER_MALFORMED_RESPONSE", "The provider returned an unreadable response.") from None
    if not isinstance(payload, dict):
        raise ProviderAPIError(502, "PROVIDER_MALFORMED_RESPONSE", "The provider returned an unreadable response.")
    return payload


async def list_models(provider: str, api_key: str) -> list[str]:
    provider = normalize_provider(provider)
    url = PROVIDERS[provider]["models_url"]
    params = {"limit": 1000} if provider == "anthropic" else None
    payload = await _request("GET", url, provider, api_key, params=params)
    if provider == "openai":
        entries = payload.get("data")
        models = [x.get("id") for x in entries if isinstance(x, dict) and isinstance(x.get("id"), str)] if isinstance(entries, list) else []
    elif provider == "gemini":
        entries = payload.get("models")
        models = []
        if isinstance(entries, list):
            for item in entries:
                if not isinstance(item, dict):
                    continue
                methods = item.get("supportedGenerationMethods")
                name = item.get("name")
                if isinstance(name, str) and (not methods or "generateContent" in methods):
                    models.append(name.removeprefix("models/"))
    else:
        entries = payload.get("data")
        models = [x.get("id") for x in entries if isinstance(x, dict) and isinstance(x.get("id"), str)] if isinstance(entries, list) else []
    if not models:
        raise ProviderAPIError(502, "PROVIDER_MALFORMED_RESPONSE", "The provider did not return any usable models.")
    return sorted(set(models))


def _token_count(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


def _usage(usage: Any, input_key: str, output_key: str, total_key: str) -> tuple[int | None, int | None, int | None]:
    if not isinstance(usage, dict):
        return None, None, None
    input_tokens = _token_count(usage.get(input_key))
    output_tokens = _token_count(usage.get(output_key))
    total_tokens = _token_count(usage.get(total_key))
    if total_tokens is None and input_tokens is not None and output_tokens is not None:
        total_tokens = input_tokens + output_tokens
    return input_tokens, output_tokens, total_tokens


async def execute(provider: str, api_key: str, model: str, prompt: str,
                  max_output_tokens: int, temperature: float | None = None) -> ProviderResult:
    provider = normalize_provider(provider)
    if provider == "openai":
        body: dict[str, Any] = {"model": model, "input": prompt, "max_output_tokens": max_output_tokens, "store": False}
        if temperature is not None:
            body["temperature"] = temperature
        data = await _request("POST", "https://api.openai.com/v1/responses", provider, api_key, json=body)
        text = data.get("output_text")
        if not isinstance(text, str):
            parts = []
            for item in data.get("output", []) if isinstance(data.get("output"), list) else []:
                if isinstance(item, dict) and item.get("type") == "message":
                    for content in item.get("content", []):
                        if isinstance(content, dict) and content.get("type") == "output_text" and isinstance(content.get("text"), str):
                            parts.append(content["text"])
            text = "".join(parts)
        counts = _usage(data.get("usage"), "input_tokens", "output_tokens", "total_tokens")
    elif provider == "gemini":
        safe_model = quote(model.removeprefix("models/"), safe="-_.")
        body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"maxOutputTokens": max_output_tokens}}
        if temperature is not None:
            body["generationConfig"]["temperature"] = temperature
        data = await _request("POST", f"https://generativelanguage.googleapis.com/v1beta/models/{safe_model}:generateContent",
                              provider, api_key, json=body)
        candidates = data.get("candidates")
        parts = []
        if isinstance(candidates, list):
            for candidate in candidates:
                content = candidate.get("content") if isinstance(candidate, dict) else None
                for part in content.get("parts", []) if isinstance(content, dict) else []:
                    if isinstance(part, dict) and isinstance(part.get("text"), str):
                        parts.append(part["text"])
        text = "".join(parts)
        counts = _usage(data.get("usageMetadata"), "promptTokenCount", "candidatesTokenCount", "totalTokenCount")
    else:
        body = {"model": model, "max_tokens": max_output_tokens, "messages": [{"role": "user", "content": prompt}]}
        if temperature is not None:
            body["temperature"] = temperature
        data = await _request("POST", "https://api.anthropic.com/v1/messages", provider, api_key, json=body)
        text = "".join(block["text"] for block in data.get("content", [])
                       if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str))
        counts = _usage(data.get("usage"), "input_tokens", "output_tokens", "total_tokens")
    if not isinstance(text, str) or not text:
        raise ProviderAPIError(502, "PROVIDER_MALFORMED_RESPONSE", "The provider returned no text response.")
    return ProviderResult(text, *counts)
