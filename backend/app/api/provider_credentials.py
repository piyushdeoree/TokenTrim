from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_session_user
from app.core.rate_limit import check_rate_limit
from app.database.session import get_db
from app.models.user import User
from app.schemas.byok import ConnectProviderRequest, ProviderCredentialOut, ProviderModelsOut, SupportedProviderOut
from app.services import provider_credential_service as credential_service
from app.services.byok_providers import normalize_provider

router = APIRouter(tags=["Provider credentials"])


@router.get("/providers", response_model=list[SupportedProviderOut])
def supported_providers(_user: User = Depends(get_session_user)):
    return credential_service.list_supported()


@router.get("/provider-credentials", response_model=list[ProviderCredentialOut])
def list_credentials(user: User = Depends(get_session_user), db: Session = Depends(get_db)):
    return credential_service.list_connected(db, user.id)


@router.post("/provider-credentials/{provider}", response_model=ProviderCredentialOut,
             status_code=status.HTTP_201_CREATED)
async def connect_provider(provider: str, body: ConnectProviderRequest,
                           user: User = Depends(get_session_user), db: Session = Depends(get_db)):
    check_rate_limit(f"byok-connect:{user.id}", limit=10)
    return await credential_service.connect(db, user.id, normalize_provider(provider),
                                            body.api_key.get_secret_value())


@router.put("/provider-credentials/{provider}", response_model=ProviderCredentialOut)
async def replace_provider_key(provider: str, body: ConnectProviderRequest,
                               user: User = Depends(get_session_user), db: Session = Depends(get_db)):
    check_rate_limit(f"byok-connect:{user.id}", limit=10)
    return await credential_service.connect(db, user.id, normalize_provider(provider),
                                            body.api_key.get_secret_value(), replace=True)


@router.post("/provider-credentials/{provider}/test", response_model=ProviderCredentialOut)
async def test_provider_connection(provider: str, user: User = Depends(get_session_user),
                                  db: Session = Depends(get_db)):
    check_rate_limit(f"byok-connect:{user.id}", limit=10)
    return await credential_service.test_connection(db, user.id, normalize_provider(provider))


@router.get("/provider-credentials/{provider}/models", response_model=ProviderModelsOut)
async def list_provider_models(provider: str, user: User = Depends(get_session_user),
                               db: Session = Depends(get_db)):
    provider = normalize_provider(provider)
    check_rate_limit(f"byok-connect:{user.id}", limit=10)
    models = await credential_service.provider_models(db, user.id, provider)
    return {"provider": provider, "models": models}


@router.delete("/provider-credentials/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect_provider(provider: str, user: User = Depends(get_session_user),
                        db: Session = Depends(get_db)):
    credential_service.disconnect(db, user.id, normalize_provider(provider))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
