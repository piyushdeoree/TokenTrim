"""Seed model identities from the Cost Engine's central pricing registry.

Pricing values and their verification metadata remain owned by Cost Engine;
the database only keeps the model rows needed for usage foreign keys.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.llm_model import LLMModel


def seed_models(db: Session) -> None:
    from cost_engine.pricing import list_pricing_decimal

    existing = {model.name: model for model in db.scalars(select(LLMModel))}
    changed = False
    for pricing in list_pricing_decimal():
        if pricing.model in existing:
            continue
        db.add(LLMModel(
            name=pricing.model,
            provider=pricing.provider,
            display_name=pricing.display_name or pricing.model,
            context_window=pricing.context_window,
        ))
        changed = True
    if changed:
        db.commit()
