"""add encrypted BYOK credentials and execution metadata

Revision ID: a9e6d45c18b2
Revises: f2b301a44c18
Create Date: 2026-11-17
"""
from alembic import op
import sqlalchemy as sa

revision = "a9e6d45c18b2"
down_revision = "f2b301a44c18"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "provider_credentials",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("encrypted_api_key", sa.Text(), nullable=False),
        sa.Column("encryption_version", sa.String(length=20), server_default="fernet:v1", nullable=False),
        sa.Column("key_suffix", sa.String(length=4), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="connected", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("last_validated_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "provider", name="uq_provider_credential_user_provider"),
        sa.CheckConstraint("provider IN ('openai','gemini','anthropic')", name="ck_provider_credential_provider"),
        sa.CheckConstraint("status IN ('connected','invalid')", name="ck_provider_credential_status"),
    )
    op.create_index("ix_provider_credentials_user_id", "provider_credentials", ["user_id"])

    op.create_table(
        "provider_executions",
        sa.Column("execution_id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("model", sa.String(length=120), nullable=False),
        sa.Column("input_tokens", sa.Integer(), nullable=True),
        sa.Column("output_tokens", sa.Integer(), nullable=True),
        sa.Column("total_tokens", sa.Integer(), nullable=True),
        sa.Column("actual_cost", sa.Numeric(precision=24, scale=12), nullable=True),
        sa.Column("currency", sa.String(length=3), nullable=True),
        sa.Column("cost_status", sa.String(length=20), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("error_category", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("provider IN ('openai','gemini','anthropic')", name="ck_provider_execution_provider"),
        sa.CheckConstraint("status IN ('completed','failed')", name="ck_provider_execution_status"),
        sa.CheckConstraint("cost_status IN ('available','unavailable')", name="ck_provider_execution_cost_status"),
    )
    op.create_index("ix_provider_executions_user_created", "provider_executions", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_provider_executions_user_created", table_name="provider_executions")
    op.drop_table("provider_executions")
    op.drop_index("ix_provider_credentials_user_id", table_name="provider_credentials")
    op.drop_table("provider_credentials")
