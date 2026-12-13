from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models.provider_credential import ProviderCredential
from app.schemas.byok import ProviderCredentialOut
from app.services.byok_providers import PROVIDERS, list_models, normalize_provider
from app.services.credential_encryption import decrypt_api_key, encrypt_api_key


def _owned_credential(db: Session, user_id: int, provider: str) -> ProviderCredential:
    provider = normalize_provider(provider)
    item = db.scalar(select(ProviderCredential).where(
        ProviderCredential.user_id == user_id, ProviderCredential.provider == provider))
    if item is None:
        raise NotFoundError("No connected credential was found for this provider.")
    return item


def credential_out(item: ProviderCredential) -> ProviderCredentialOut:
    return ProviderCredentialOut(
        provider=item.provider, masked_key=f"••••{item.key_suffix}", status=item.status,
        created_at=item.created_at, updated_at=item.updated_at, last_validated_at=item.last_validated_at)


def list_supported() -> list[dict[str, str]]:
    return [{"provider": name, "display_name": spec["display_name"]} for name, spec in PROVIDERS.items()]


def list_connected(db: Session, user_id: int) -> list[ProviderCredentialOut]:
    items = db.scalars(select(ProviderCredential).where(ProviderCredential.user_id == user_id)
                       .order_by(ProviderCredential.provider)).all()
    return [credential_out(item) for item in items]


async def connect(db: Session, user_id: int, provider: str, api_key: str, *, replace: bool = False) -> ProviderCredentialOut:
    provider = normalize_provider(provider)
    # Validate encryption configuration before sending credentials to a provider.
    ciphertext = encrypt_api_key(api_key)
    await list_models(provider, api_key)
    item = db.scalar(select(ProviderCredential).where(
        ProviderCredential.user_id == user_id, ProviderCredential.provider == provider))
    if item is not None and not replace:
        raise ConflictError("This provider is already connected. Use PUT to replace its key.")
    now = datetime.now(timezone.utc)
    if item is None:
        item = ProviderCredential(user_id=user_id, provider=provider, encrypted_api_key=ciphertext,
                                  encryption_version="fernet:v1", key_suffix=api_key[-4:], status="connected",
                                  last_validated_at=now)
        db.add(item)
    else:
        item.encrypted_api_key = ciphertext
        item.encryption_version = "fernet:v1"
        item.key_suffix = api_key[-4:]
        item.status = "connected"
        item.last_validated_at = now
    db.commit()
    db.refresh(item)
    return credential_out(item)


async def test_connection(db: Session, user_id: int, provider: str) -> ProviderCredentialOut:
    item = _owned_credential(db, user_id, provider)
    api_key = decrypt_api_key(item.encrypted_api_key)
    try:
        await list_models(item.provider, api_key)
    except Exception as exc:
        if getattr(exc, "code", None) == "PROVIDER_AUTHENTICATION_FAILED":
            item.status = "invalid"
            db.commit()
        raise
    item.status = "connected"
    item.last_validated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)
    return credential_out(item)


async def provider_models(db: Session, user_id: int, provider: str) -> list[str]:
    item = _owned_credential(db, user_id, provider)
    if item.status != "connected":
        raise BadRequestError("Reconnect this provider before listing its models.")
    return await list_models(item.provider, decrypt_api_key(item.encrypted_api_key))


def disconnect(db: Session, user_id: int, provider: str) -> None:
    item = _owned_credential(db, user_id, provider)
    db.delete(item)
    db.commit()


def credential_for_execution(db: Session, user_id: int, provider: str) -> tuple[ProviderCredential, str]:
    item = _owned_credential(db, user_id, provider)
    if item.status != "connected":
        raise NotFoundError("No valid connected credential was found for this provider.")
    return item, decrypt_api_key(item.encrypted_api_key)
