"""preserve sub-cent cost precision

Revision ID: f2b301a44c18
Revises: d9c147a6e213
Create Date: 2026-11-16
"""
from decimal import Decimal

from alembic import op
import sqlalchemy as sa

revision = "f2b301a44c18"
down_revision = "d9c147a6e213"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Widen scale for existing cost records; this preserves all stored values.
    with op.batch_alter_table("cost_records") as batch_op:
        batch_op.alter_column("estimated_cost", existing_type=sa.Numeric(14, 8), type_=sa.Numeric(24, 12), nullable=False)
        batch_op.alter_column("optimized_cost", existing_type=sa.Numeric(14, 8), type_=sa.Numeric(24, 12), nullable=False)
        batch_op.alter_column("potential_saving", existing_type=sa.Numeric(14, 8), type_=sa.Numeric(24, 12), nullable=False)


def downgrade() -> None:
    bind = op.get_bind()
    table = sa.table("cost_records", sa.column("estimated_cost", sa.Numeric(24, 12)),
                     sa.column("optimized_cost", sa.Numeric(24, 12)),
                     sa.column("potential_saving", sa.Numeric(24, 12)))
    for name in ("estimated_cost", "optimized_cost", "potential_saving"):
        values = bind.execute(sa.select(table.c[name])).scalars()
        if any(value != value.quantize(Decimal("0.00000001")) for value in values):
            raise RuntimeError("Cannot downgrade cost precision: records contain values with more than 8 decimal places")
    with op.batch_alter_table("cost_records") as batch_op:
        batch_op.alter_column("estimated_cost", existing_type=sa.Numeric(24, 12), type_=sa.Numeric(14, 8), nullable=False)
        batch_op.alter_column("optimized_cost", existing_type=sa.Numeric(24, 12), type_=sa.Numeric(14, 8), nullable=False)
        batch_op.alter_column("potential_saving", existing_type=sa.Numeric(24, 12), type_=sa.Numeric(14, 8), nullable=False)
