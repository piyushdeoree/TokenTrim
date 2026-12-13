from app.core.config import settings
from app.services import nlp_service


def test_missing_optional_openai_sdk_uses_local_optimizer(monkeypatch):
    monkeypatch.setattr(nlp_service, "OpenAI", None)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "configured-but-sdk-is-not-installed")
    monkeypatch.setattr(settings, "USE_STUB_ENGINES", False)

    result = nlp_service.analyze("Explain what an API is.", "gpt-4o-mini")

    assert result["original_tokens"] > 0
    assert result["optimized_tokens"] > 0
    assert result["optimized_prompt"]
