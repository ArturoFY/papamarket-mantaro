from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.core.time_utils import now_lima
from app.models.entities import District, User
from app.schemas.auth import TokenResponse, UserLoginRequest, UserPublic, UserRegisterRequest
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/auth", tags=["Autenticación y Seguridad"])


def _serialize_user(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        phone=user.phone,
        organization_name=user.organization_name,
        district_id=user.district_id,
        district_name=user.district.name if user.district else None,
        privacy_consent_accepted=user.privacy_consent_accepted,
        created_at=user.created_at,
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"register:{client_ip}")

    if not payload.privacy_consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debe aceptar la política de tratamiento de datos personales (Ley N° 29733) para registrarse.",
        )

    email_norm = payload.email.lower().strip()
    existing = db.scalar(select(User).where(User.email == email_norm))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una cuenta registrada con ese correo electrónico.",
        )

    if payload.district_id is not None and db.get(District, payload.district_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito no encontrado.")

    now = now_lima()
    user = User(
        full_name=payload.full_name.strip(),
        email=email_norm,
        password_hash=hash_password(payload.password),
        role=payload.role,
        phone=payload.phone.strip() if payload.phone else None,
        organization_name=payload.organization_name.strip() if payload.organization_name else None,
        district_id=payload.district_id,
        privacy_consent_accepted=True,
        privacy_consent_at=now,
        is_active=True,
    )
    db.add(user)
    db.flush()

    record_audit_event(
        db,
        action="USER_REGISTERED",
        entity_type="USER",
        entity_id=user.id,
        user_id=user.id,
        ip_address=client_ip,
        detail={"role": user.role, "district_id": user.district_id},
    )
    db.commit()
    db.refresh(user)

    token, expires_in = create_access_token(user.id, user.role, user.email)
    return TokenResponse(
        access_token=token,
        expires_in_seconds=expires_in,
        user=_serialize_user(user),
    )


@router.post("/login", response_model=TokenResponse)
def login_user(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"login:{client_ip}")

    email_norm = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email_norm))
    if user is None or not verify_password(payload.password, user.password_hash):
        record_audit_event(
            db,
            action="AUTH_LOGIN_FAILED",
            entity_type="USER",
            ip_address=client_ip,
            detail={"email": email_norm},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo electrónico o contraseña incorrectos.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta cuenta se encuentra desactivada.",
        )

    record_audit_event(
        db,
        action="AUTH_LOGIN_SUCCESS",
        entity_type="USER",
        entity_id=user.id,
        user_id=user.id,
        ip_address=client_ip,
    )
    db.commit()

    token, expires_in = create_access_token(user.id, user.role, user.email)
    return TokenResponse(
        access_token=token,
        expires_in_seconds=expires_in,
        user=_serialize_user(user),
    )


@router.get("/me", response_model=UserPublic)
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)
