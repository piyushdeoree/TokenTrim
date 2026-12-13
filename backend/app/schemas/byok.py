from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr

ProviderName = Literal["openai", "gemini", "anthropic"]


class ConnectProviderRequest(BaseModel):
    api_key: SecretStr = Field(min_length=8, max_length=4096)


class SupportedProviderOut(BaseModel):
    provider: ProviderName
    display_name: str


class ProviderCredentialOut(BaseModel):
    provider: ProviderName
    masked_key: str
    status: Literal["connected", "invalid"]
    created_at: datetime
    updated_at: datetime
    last_validated_at: datetime | None = None


class ProviderModelsOut(BaseModel):
    provider: ProviderName
    models: list[str]


class PromptExecutionRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    provider: ProviderName
    model: str = Field(min_length=1, max_length=120)
    optimized_prompt: str = Field(min_length=1, max_length=50000)
    max_output_tokens: int = Field(default=1024, ge=1, le=8192)
    temperature: float | None = Field(default=None, ge=0, le=2)


class ExecutionUsageOut(BaseModel):
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None


class ExecutionCostOut(BaseModel):
    amount: float | None = None
    currency: str | None = None
    status: Literal["available", "unavailable"]
    reason: str | None = None


class PromptExecutionOut(BaseModel):
    execution_id: str
    provider: ProviderName
    model: str
    response: str
    usage: ExecutionUsageOut
    cost: ExecutionCostOut
    duration_ms: int
    status: Literal["completed"]
