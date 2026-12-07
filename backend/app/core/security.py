import base64
import hashlib
import hmac
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db

PBKDF2_ITERATIONS = 260_000
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Genera un hash seguro con PBKDF2-HMAC-SHA256 y salt aleatorio por usuario."""
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verifica una contraseña usando comparación en tiempo constante."""
    try:
        scheme, iterations_str, salt_b64, dk_b64 = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iterations_str)
        salt = base64.b64decode(salt_b64.encode())
        expected_dk = base64.b64decode(dk_b64.encode())
        computed_dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(computed_dk, expected_dk)
    except Exception:
        return False


def create_access_token(
    user_id: int,
    role: str,
    email: str,
    expires_minutes: int | None = None,
) -> tuple[str, int]:
    """Firma un token JWT de acceso con tiempo de expiración configurado."""
    settings = get_settings()
    minutes = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    expires_seconds = minutes * 60
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_seconds)).timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, expires_seconds


def decode_access_token(token: str) -> dict:
    """Decodifica y valida un token JWT."""
    settings = get_settings()
    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión ha expirado. Inicie sesión nuevamente.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de autenticación inválido.",
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """Obtiene el usuario autenticado actual. Bloquea cuentas BANNED o inactivas."""
    from app.models.entities import User

    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida para acceder a este recurso.",
        )

    payload = decode_access_token(credentials.credentials)
    user_id = int(payload["sub"])
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario inactivo o no encontrado.",
        )
    if user.verification_status == "BANNED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=user.suspension_reason or "Cuenta bloqueada permanentemente por infracciones de seguridad.",
        )
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """Obtiene el usuario actual si se envió token válido y activo; caso contrario retorna None."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        return get_current_user(credentials=credentials, db=db)
    except HTTPException:
        return None


def require_verified_user(current_user=Depends(get_current_user)):
    """Exige que el usuario haya completado DNI + Face Scan (Beta) o sea ADMIN y no esté suspendido."""
    if current_user.role == "ADMIN":
        return current_user
    if current_user.verification_status == "PENDING":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Debes completar la verificación de identidad con DNI y Face Scan (Beta) antes de continuar.",
        )
    if current_user.verification_status in ("SUSPENDED", "BANNED"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=current_user.suspension_reason
            or "Tu cuenta se encuentra suspendida temporalmente por revisión de seguridad.",
        )
    if current_user.verification_status != "VERIFIED_BETA":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cuenta no verificada.",
        )
    return current_user


def require_roles(*allowed_roles: str) -> Callable:
    """Dependencia RBAC que exige que el usuario autenticado tenga uno de los roles permitidos."""

    def _checker(current_user=Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acceso denegado. Se requiere rol: {', '.join(allowed_roles)}.",
            )
        return current_user

    return _checker


def require_verified_roles(*allowed_roles: str) -> Callable:
    """Dependencia combinada: usuario verificado (VERIFIED_BETA o ADMIN) y rol autorizado."""

    def _checker(current_user=Depends(require_verified_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acceso denegado. Se requiere rol: {', '.join(allowed_roles)}.",
            )
        return current_user

    return _checker


class SimpleRateLimiter:
    """Limitador de tasa por ventana deslizante para mitigación de fuerza bruta (OWASP)."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._hits[key]
        while bucket and now - bucket[0] > self.window_seconds:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Demasiados intentos recientes. Espere unos segundos antes de reintentar.",
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


auth_rate_limiter = SimpleRateLimiter(max_requests=35, window_seconds=60)
