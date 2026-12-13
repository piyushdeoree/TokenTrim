from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class ProviderExecution(Base):
    __tablename__ = "provider_executions"
    __table_args__ = (
        Index("ix_provider_executions_user_created", "user_id", "created_at"),
        CheckConstraint("provider IN ('openai','gemini','anthropic')", name="ck_provider_execution_provider"),
        CheckConstraint("status IN ('completed','failed')", name="ck_provider_execution_status"),
        CheckConstraint("cost_status IN ('available','unavailable')", name="ck_provider_execution_cost_status"),
    )

    execution_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    model: Mapped[str] = mapped_column(String(120), nullable=False)
    input_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    output_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_cost: Mapped[Decimal | None] = mapped_column(Numeric(24, 12), nullable=True)
    currency: Mapped[str | None] = mapped_column(String(3), nullable=True)
    cost_status: Mapped[str] = mapped_column(String(20), nullable=False)
    duration_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    error_category: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
