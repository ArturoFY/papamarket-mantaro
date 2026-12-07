import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.core.database import get_db
from app.core.time_utils import now_lima
from app.models.entities import District, ProducerProfile, User, VerificationRecord
from app.schemas.auth import (
    AuthTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserMeOut,
    UserProfileUpdateRequest,
)
from app.services.audit_service import record_audit_event
from app.services.media_service import save_validated_image
from app.services.validators import (
    DELIVERY_OPTIONS,
    PAYMENT_OPTIONS,
    normalize_csv_codes,
    normalize_dni,
    normalize_peru_whatsapp,
    normalize_ruc,
)
from app.api.v1.serializers import serialize_user_me

router = APIRouter(prefix="/auth", tags=["Autenticación e Identidad"])


def _load_full_user(db: Session, user_id: int) -> User:
    stmt = (
        select(User)
        .options(selectinload(User.district), selectinload(User.producer_profile))
        .where(User.id == user_id)
    )
    user = db.scalar(stmt)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.")
    return user


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar productor o consumidor (pasa a Verificación DNI + Face Scan Beta)",
)
def register_user(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"register:{client_ip}")

    email = payload.email.strip().lower()
    try:
        dni = normalize_dni(payload.dni)
        whatsapp = normalize_peru_whatsapp(payload.whatsapp_phone)
        ruc = normalize_ruc(payload.ruc) if payload.role == "PRODUCER" else None
        delivery_csv = normalize_csv_codes(
            payload.delivery_modes, DELIVERY_OPTIONS, "RECOJO_CHACRA,ENTREGA_MERCADO"
        )
        payment_csv = normalize_csv_codes(
            payload.payment_methods, PAYMENT_OPTIONS, "EFECTIVO,YAPE,PLIN"
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    district = None
    if payload.district_id is not None:
        district = db.get(District, payload.district_id)
        if district is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Distrito inválido.")
    else:
        district = db.scalar(select(District).where(District.name == "Huancayo"))

    if db.scalar(select(User).where(User.email == email)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una cuenta registrada con este correo electrónico.",
        )
    if db.scalar(select(User).where(User.dni == dni)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este número de DNI ya se encuentra vinculado a otra cuenta.",
        )
    if db.scalar(select(User).where(User.whatsapp_phone == whatsapp)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este número de WhatsApp ya se encuentra vinculado a otra cuenta.",
        )

    from app.services.settings_service import get_require_kyc_verification

    require_kyc = get_require_kyc_verification(db)
    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        dni=dni,
        whatsapp_phone=whatsapp,
        district_id=district.id if district else None,
        verification_status="PENDING" if require_kyc else "VERIFIED_BETA",
        verified_at=None if require_kyc else now_lima(),
        is_active=True,
    )
    db.add(user)
    db.flush()

    if payload.role == "PRODUCER":
        farm_name = (payload.farm_name or "").strip() or f"Chacra de {payload.full_name.strip().split()[0]}"
        db.add(
            ProducerProfile(
                user_id=user.id,
                farm_name=farm_name,
                community_name=(payload.community_name or "").strip(),
                ruc=ruc,
                bio=(payload.bio or "").strip(),
                experience_years=payload.experience_years,
                hectares=payload.hectares,
                address_reference=(payload.address_reference or "").strip(),
                latitude=district.latitude if district else -12.0651,
                longitude=district.longitude if district else -75.2049,
                delivery_modes=delivery_csv,
                payment_methods=payment_csv,
                farm_photos_json="[]",
            )
        )

    record_audit_event(
        db,
        action="USER_REGISTERED_PENDING_KYC",
        entity_type="User",
        entity_id=user.id,
        actor_user_id=user.id,
        details={"role": user.role, "district_id": user.district_id},
    )
    db.commit()

    full_user = _load_full_user(db, user.id)
    token, expires_in = create_access_token(full_user.id, full_user.role, full_user.email)
    return AuthTokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=serialize_user_me(db, full_user),
    )


@router.post(
    "/verify-identity",
    response_model=UserMeOut,
    summary="Completar verificación automática con foto de DNI y Face Scan (Beta)",
)
async def verify_identity_beta(
    dni_photo: UploadFile = File(...),
    selfie_photo: UploadFile = File(...),
    liveness_challenge: str = Form(default="Rostro centrado y movimiento detectado"),
    liveness_passed: bool = Form(default=False),
    face_score: float = Form(default=0.0),
    capture_mode: str = Form(default="LIVE_WEBCAM_BETA"),
    consent_accepted: bool = Form(default=False),
    client_metadata: str = Form(default="{}"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.verification_status in ("SUSPENDED", "BANNED"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tu cuenta está suspendida o bloqueada y no puede reverificarse automáticamente.",
        )
    if not consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes aceptar el consentimiento de tratamiento de datos (Ley N° 29733) para verificar tu identidad.",
        )
    if not liveness_passed or face_score < 0.50:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El escaneo facial (Beta) no superó la detección mínima de rostro/vida. Reintenta con buena iluminación.",
        )

    safe_capture_mode = (
        capture_mode if capture_mode in ("LIVE_WEBCAM_BETA", "MOBILE_CAMERA_FALLBACK") else "LIVE_WEBCAM_BETA"
    )

    dni_filename, dni_metrics = await save_validated_image(
        dni_photo, "private_kyc", max_dim=1400, min_dim=200, min_stddev=4.0
    )
    selfie_filename, selfie_metrics = await save_validated_image(
        selfie_photo, "private_kyc", max_dim=1200, min_dim=200, min_stddev=4.0
    )

    try:
        parsed_meta = json.loads(client_metadata) if client_metadata else {}
        if not isinstance(parsed_meta, dict):
            parsed_meta = {}
    except Exception:
        parsed_meta = {}

    parsed_meta["server_dni_metrics"] = dni_metrics
    parsed_meta["server_selfie_metrics"] = selfie_metrics

    now = now_lima()
    existing_rec = db.scalar(select(VerificationRecord).where(VerificationRecord.user_id == current_user.id))
    if existing_rec is None:
        db.add(
            VerificationRecord(
                user_id=current_user.id,
                dni_number=current_user.dni,
                dni_photo_filename=dni_filename,
                selfie_photo_filename=selfie_filename,
                liveness_challenge=liveness_challenge[:120],
                liveness_passed=True,
                face_score=round(min(max(float(face_score), 0.5), 1.0), 3),
                capture_mode=safe_capture_mode,
                client_metadata=json.dumps(parsed_meta, ensure_ascii=False),
                consent_accepted=True,
                verified_at=now,
            )
        )
    else:
        existing_rec.dni_photo_filename = dni_filename
        existing_rec.selfie_photo_filename = selfie_filename
        existing_rec.liveness_challenge = liveness_challenge[:120]
        existing_rec.liveness_passed = True
        existing_rec.face_score = round(min(max(float(face_score), 0.5), 1.0), 3)
        existing_rec.capture_mode = safe_capture_mode
        existing_rec.client_metadata = json.dumps(parsed_meta, ensure_ascii=False)
        existing_rec.consent_accepted = True
        existing_rec.verified_at = now

    current_user.verification_status = "VERIFIED_BETA"
    current_user.verified_at = now
    current_user.suspension_reason = None

    record_audit_event(
        db,
        action="IDENTITY_VERIFIED_BETA",
        entity_type="User",
        entity_id=current_user.id,
        actor_user_id=current_user.id,
        details={
            "capture_mode": safe_capture_mode,
            "face_score": round(float(face_score), 3),
        },
    )
    db.commit()

    full_user = _load_full_user(db, current_user.id)
    return serialize_user_me(db, full_user)


@router.post("/login", response_model=AuthTokenResponse, summary="Iniciar sesión con correo o DNI")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"login:{client_ip}")

    ident = payload.identifier.strip().lower()
    user = db.scalar(
        select(User)
        .options(selectinload(User.district), selectinload(User.producer_profile))
        .where(or_(User.email == ident, User.dni == ident))
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales inválidas. Verifica tu correo/DNI y contraseña.",
        )
    if not user.is_active or user.verification_status == "BANNED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=user.suspension_reason or "Cuenta bloqueada por moderación.",
        )

    from app.core.config import get_settings

    settings = get_settings()
    exp_minutes = (
        settings.REMEMBER_TOKEN_EXPIRE_MINUTES
        if payload.remember_me
        else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    token, expires_in = create_access_token(
        user.id, user.role, user.email, expires_minutes=exp_minutes
    )
    return AuthTokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=serialize_user_me(db, user),
    )


@router.get("/me", response_model=UserMeOut, summary="Perfil del usuario autenticado")
def get_me(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    full_user = _load_full_user(db, current_user.id)
    return serialize_user_me(db, full_user)


@router.patch("/me", response_model=UserMeOut, summary="Actualizar datos personales del usuario autenticado")
def update_me(
    payload: UserProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()

    if payload.whatsapp_phone is not None:
        try:
            normalized_phone = normalize_peru_whatsapp(payload.whatsapp_phone)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
        phone_conflict = db.scalar(
            select(User).where(User.whatsapp_phone == normalized_phone, User.id != current_user.id)
        )
        if phone_conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ese número de WhatsApp ya está registrado por otro usuario.",
            )
        current_user.whatsapp_phone = normalized_phone

    if payload.district_id is not None:
        district = db.get(District, payload.district_id)
        if district is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="El distrito seleccionado no existe.",
            )
        current_user.district_id = district.id

    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url.strip() or None

    record_audit_event(
        db,
        action="USER_PROFILE_UPDATED",
        entity_type="User",
        entity_id=current_user.id,
        actor_user_id=current_user.id,
        details={"role": current_user.role},
    )
    db.commit()

    full_user = _load_full_user(db, current_user.id)
    return serialize_user_me(db, full_user)

