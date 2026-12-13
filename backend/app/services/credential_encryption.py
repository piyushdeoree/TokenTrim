from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings
from app.core.exceptions import AppError


class EncryptionConfigurationError(AppError):
    status_code, code = 503, "BYOK_ENCRYPTION_UNAVAILABLE"

    def __init__(self):
        super().__init__("Provider credential encryption is not configured correctly.")


def _fernet() -> Fernet:
    configured_key = settings.BYOK_ENCRYPTION_KEY
    if not configured_key:
        raise EncryptionConfigurationError()
    try:
        return Fernet(configured_key.encode("ascii"))
    except (ValueError, UnicodeEncodeError):
        raise EncryptionConfigurationError() from None


def encrypt_api_key(api_key: str) -> str:
    return _fernet().encrypt(api_key.encode("utf-8")).decode("ascii")


def decrypt_api_key(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except InvalidToken:
        # Do not leak cryptographic details or ciphertext to API callers/logs.
        raise EncryptionConfigurationError() from None
    except UnicodeEncodeError:
        raise EncryptionConfigurationError() from None
