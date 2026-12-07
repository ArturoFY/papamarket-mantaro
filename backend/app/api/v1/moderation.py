from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import hash_password, require_roles, require_verified_user
from app.core.time_utils import now_lima
from app.models.entities import (
    Category,
    ContactInquiry,
    FraudReport,
    Harvest,
    User,
)
from app.schemas.moderation import (
    AdminResetPasswordRequest,
    FraudReportCreateRequest,
    FraudReportOut,
    FraudReportResolveRequest,
    ModerationDashboardOut,
    SystemSettingsUpdateRequest,
    UserModerationOut,
    UserModerationStatusRequest,
)
from app.services.audit_service import record_audit_event
from app.services.media_service import resolve_safe_path

router = APIRouter(tags=["Anti-Fraude y Moderación"])


def _serialize_report(report: FraudReport) -> FraudReportOut:
    kyc = report.reported_user.verification_record
    return FraudReportOut(
        id=report.id,
        reporter_id=report.reporter_id,
        reporter_name=report.reporter.full_name,
        reported_user_id=report.reported_user_id,
        reported_user_name=report.reported_user.full_name,
        reported_user_role=report.reported_user.role,
        reported_user_dni=report.reported_user.dni,
        reported_user_whatsapp=report.reported_user.whatsapp_phone,
        reported_user_status=report.reported_user.verification_status,
        harvest_id=report.harvest_id,
        harvest_title=report.harvest.title if report.harvest else None,
        reason=report.reason,
        details=report.details,
        evidence_image_url=report.evidence_image_url,
        status=report.status,
        admin_notes=report.admin_notes,
        resolved_by_admin_name=report.resolved_by_admin.full_name if report.resolved_by_admin else None,
        dni_photo_filename=kyc.dni_photo_filename if kyc else None,
        selfie_photo_filename=kyc.selfie_photo_filename if kyc else None,
        face_score=kyc.face_score if kyc else None,
        capture_mode=kyc.capture_mode if kyc else None,
        created_at=report.created_at,
        resolved_at=report.resolved_at,
    )


def _load_report(db: Session, report_id: int) -> FraudReport | None:
    stmt = (
        select(FraudReport)
        .options(
            selectinload(FraudReport.reporter),
            selectinload(FraudReport.reported_user).selectinload(User.verification_record),
            selectinload(FraudReport.harvest),
            selectinload(FraudReport.resolved_by_admin),
        )
        .where(FraudReport.id == report_id)
    )
    return db.scalar(stmt)


@router.post(
    "/reports",
    response_model=FraudReportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Reportar sospecha de fraude, suplantación o incumplimiento",
)
def create_fraud_report(
    payload: FraudReportCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    if payload.reported_user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes reportarte a ti mismo.",
        )

    reported = db.scalar(
        select(User)
        .options(selectinload(User.verification_record))
        .where(User.id == payload.reported_user_id)
    )
    if reported is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario reportado no encontrado.")
    if reported.role == "ADMIN":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No es posible reportar al administrador.")

    if payload.harvest_id is not None:
        harvest = db.get(Harvest, payload.harvest_id)
        if harvest is None or harvest.producer_id != reported.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="La cosecha indicada no corresponde al usuario reportado.",
            )

    existing_open = db.scalar(
        select(FraudReport).where(
            FraudReport.reporter_id == current_user.id,
            FraudReport.reported_user_id == reported.id,
            FraudReport.status == "OPEN",
        )
    )
    if existing_open is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya tienes una denuncia abierta contra este usuario en revisión.",
        )

    report = FraudReport(
        reporter_id=current_user.id,
        reported_user_id=reported.id,
        harvest_id=payload.harvest_id,
        reason=payload.reason,
        details=payload.details.strip(),
        evidence_image_url=(payload.evidence_image_url or "").strip() or None,
        status="OPEN",
    )
    db.add(report)
    db.flush()

    settings = get_settings()
    unique_open_reporters = (
        db.scalar(
            select(func.count(func.distinct(FraudReport.reporter_id))).where(
                FraudReport.reported_user_id == reported.id,
                FraudReport.status == "OPEN",
            )
        )
        or 0
    )
    auto_suspended = False
    if (
        unique_open_reporters >= settings.AUTO_SUSPEND_REPORT_THRESHOLD
        and reported.verification_status not in ("SUSPENDED", "BANNED")
    ):
        reported.verification_status = "SUSPENDED"
        reported.suspension_reason = (
            "Suspensión preventiva automática por acumulación de denuncias de fraude (en revisión)."
        )
        auto_suspended = True

    record_audit_event(
        db,
        action="FRAUD_REPORT_CREATED",
        entity_type="FraudReport",
        entity_id=report.id,
        actor_user_id=current_user.id,
        details={
            "reported_user_id": reported.id,
            "reason": payload.reason,
            "unique_open_reporters": unique_open_reporters,
            "auto_suspended": auto_suspended,
        },
    )
    db.commit()

    loaded = _load_report(db, report.id)
    return _serialize_report(loaded)


@router.get(
    "/moderation/dashboard",
    response_model=ModerationDashboardOut,
    summary="Resumen ejecutivo de moderación (Admin)",
)
def moderation_dashboard(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
):
    return ModerationDashboardOut(
        total_users=db.scalar(select(func.count(User.id))) or 0,
        verified_producers=db.scalar(
            select(func.count(User.id)).where(
                User.role == "PRODUCER", User.verification_status == "VERIFIED_BETA"
            )
        )
        or 0,
        verified_consumers=db.scalar(
            select(func.count(User.id)).where(
                User.role == "CONSUMER", User.verification_status == "VERIFIED_BETA"
            )
        )
        or 0,
        suspended_users=db.scalar(
            select(func.count(User.id)).where(User.verification_status == "SUSPENDED")
        )
        or 0,
        banned_users=db.scalar(
            select(func.count(User.id)).where(User.verification_status == "BANNED")
        )
        or 0,
        active_harvests=db.scalar(
            select(func.count(Harvest.id)).where(Harvest.status == "ACTIVE")
        )
        or 0,
        total_inquiries=db.scalar(select(func.count(ContactInquiry.id))) or 0,
        open_reports=db.scalar(
            select(func.count(FraudReport.id)).where(FraudReport.status == "OPEN")
        )
        or 0,
        custom_categories_count=db.scalar(
            select(func.count(Category.id)).where(Category.is_official.is_(False))
        )
        or 0,
    )


@router.get(
    "/moderation/reports",
    response_model=list[FraudReportOut],
    summary="Listar denuncias de fraude (Admin)",
)
def list_moderation_reports(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
):
    stmt = (
        select(FraudReport)
        .options(
            selectinload(FraudReport.reporter),
            selectinload(FraudReport.reported_user).selectinload(User.verification_record),
            selectinload(FraudReport.harvest),
            selectinload(FraudReport.resolved_by_admin),
        )
        .order_by(FraudReport.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(FraudReport.status == status_filter.strip().upper())

    rows = db.scalars(stmt).all()
    return [_serialize_report(r) for r in rows]


@router.patch(
    "/moderation/reports/{report_id}",
    response_model=FraudReportOut,
    summary="Resolver denuncia de fraude y aplicar acción sobre la cuenta (Admin)",
)
def resolve_fraud_report(
    report_id: int,
    payload: FraudReportResolveRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    report = _load_report(db, report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Denuncia no encontrada.")

    reported_user = report.reported_user
    notes = payload.admin_notes.strip()

    if payload.action == "DISMISS":
        report.status = "REVIEWED_DISMISSED"
    elif payload.action == "SUSPEND_USER":
        report.status = "ACTION_SUSPENDED"
        reported_user.verification_status = "SUSPENDED"
        reported_user.suspension_reason = notes or "Cuenta suspendida por moderación tras denuncia."
    elif payload.action == "BAN_USER":
        report.status = "ACTION_BANNED"
        reported_user.verification_status = "BANNED"
        reported_user.is_active = False
        reported_user.suspension_reason = notes or "Cuenta bloqueada permanentemente por fraude comprobado."
    elif payload.action == "REACTIVATE_USER":
        report.status = "REVIEWED_DISMISSED"
        reported_user.verification_status = "VERIFIED_BETA"
        reported_user.is_active = True
        reported_user.suspension_reason = None

    report.admin_notes = notes
    report.resolved_by_admin_id = admin_user.id
    report.resolved_at = now_lima()

    record_audit_event(
        db,
        action=f"MODERATION_REPORT_{payload.action}",
        entity_type="FraudReport",
        entity_id=report.id,
        actor_user_id=admin_user.id,
        details={"reported_user_id": reported_user.id, "notes": notes},
    )
    db.commit()

    refreshed = _load_report(db, report.id)
    return _serialize_report(refreshed)


@router.get(
    "/moderation/users",
    response_model=list[UserModerationOut],
    summary="Directorio de usuarios para auditoría y control (Admin)",
)
def list_moderation_users(
    role: str | None = Query(default=None),
    verification_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_roles("ADMIN")),
):
    stmt = (
        select(User)
        .options(selectinload(User.district), selectinload(User.verification_record))
        .order_by(User.created_at.desc())
    )
    if role:
        stmt = stmt.where(User.role == role.strip().upper())
    if verification_status:
        stmt = stmt.where(User.verification_status == verification_status.strip().upper())

    users = db.scalars(stmt).all()
    open_counts = dict(
        db.execute(
            select(FraudReport.reported_user_id, func.count(FraudReport.id))
            .where(FraudReport.status == "OPEN")
            .group_by(FraudReport.reported_user_id)
        ).all()
    )

    result = []
    for u in users:
        kyc = u.verification_record
        result.append(
            UserModerationOut(
                id=u.id,
                full_name=u.full_name,
                email=u.email,
                role=u.role,
                dni=u.dni,
                whatsapp_phone=u.whatsapp_phone,
                district_name=u.district.name if u.district else None,
                verification_status=u.verification_status,
                suspension_reason=u.suspension_reason,
                open_reports_count=int(open_counts.get(u.id, 0)),
                dni_photo_filename=kyc.dni_photo_filename if kyc else None,
                selfie_photo_filename=kyc.selfie_photo_filename if kyc else None,
                face_score=kyc.face_score if kyc else None,
                capture_mode=kyc.capture_mode if kyc else None,
                created_at=u.created_at,
            )
        )
    return result


@router.patch(
    "/moderation/users/{user_id}/status",
    summary="Suspender, banear o reactivar manualmente una cuenta (Admin)",
)
def update_user_moderation_status(
    user_id: int,
    payload: UserModerationStatusRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.")
    if user.role == "ADMIN":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No se puede modificar al administrador.")

    user.verification_status = payload.verification_status
    if payload.verification_status == "BANNED":
        user.is_active = False
        user.suspension_reason = payload.reason.strip() or "Bloqueo permanente por moderación."
    elif payload.verification_status == "SUSPENDED":
        user.is_active = True
        user.suspension_reason = payload.reason.strip() or "Cuenta suspendida por moderación."
    else:
        user.is_active = True
        user.suspension_reason = None

    record_audit_event(
        db,
        action="USER_MODERATION_STATUS_CHANGED",
        entity_type="User",
        entity_id=user.id,
        actor_user_id=admin_user.id,
        details={"new_status": payload.verification_status, "reason": user.suspension_reason},
    )
    db.commit()
    return {
        "user_id": user.id,
        "verification_status": user.verification_status,
        "suspension_reason": user.suspension_reason,
    }


@router.patch(
    "/moderation/users/{user_id}/password",
    summary="Cambiar la contraseña de un usuario (solo Admin)",
)
def admin_reset_user_password(
    user_id: int,
    payload: AdminResetPasswordRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.")

    user.password_hash = hash_password(payload.new_password)
    record_audit_event(
        db,
        action="ADMIN_RESET_USER_PASSWORD",
        entity_type="User",
        entity_id=user.id,
        actor_user_id=admin_user.id,
        details={"target_email": user.email},
    )
    db.commit()
    return {
        "user_id": user.id,
        "message": f"Contraseña actualizada correctamente para {user.full_name}.",
    }


@router.patch(
    "/moderation/settings",
    summary="Configurar exigencia de DNI y escaneo facial y aplicarlo a todos los usuarios (Admin)",
)
def update_kyc_system_settings(
    payload: SystemSettingsUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    from app.services.settings_service import set_require_kyc_verification

    set_require_kyc_verification(db, payload.require_kyc_verification)
    affected_users = 0

    if payload.apply_to_existing_users:
        non_admins = db.scalars(
            select(User)
            .options(selectinload(User.verification_record))
            .where(User.role != "ADMIN", User.is_active.is_(True))
        ).all()
        now = now_lima()
        for u in non_admins:
            if u.verification_status in ("SUSPENDED", "BANNED"):
                continue
            if not payload.require_kyc_verification:
                if u.verification_status == "PENDING":
                    u.verification_status = "VERIFIED_BETA"
                    if not u.verified_at:
                        u.verified_at = now
                    affected_users += 1
            else:
                if u.verification_status == "VERIFIED_BETA" and u.verification_record is None:
                    u.verification_status = "PENDING"
                    affected_users += 1

    record_audit_event(
        db,
        action="SYSTEM_KYC_SETTINGS_UPDATED",
        entity_type="SystemSetting",
        entity_id="require_kyc_verification",
        actor_user_id=admin_user.id,
        details={
            "require_kyc_verification": payload.require_kyc_verification,
            "apply_to_existing_users": payload.apply_to_existing_users,
            "affected_users": affected_users,
        },
    )
    db.commit()
    return {
        "require_kyc_verification": payload.require_kyc_verification,
        "affected_users": affected_users,
        "message": (
            f"Verificación DNI y escaneo facial {'activada' if payload.require_kyc_verification else 'desactivada'}. "
            f"Cuentas actualizadas: {affected_users}."
        ),
    }


@router.get(
    "/moderation/kyc-file/{filename}",
    summary="Acceso restringido solo a Admin para inspeccionar foto privada de DNI o Face Scan",
)
def get_private_kyc_file(
    filename: str,
    _admin: User = Depends(require_roles("ADMIN")),
):
    file_path = resolve_safe_path("private_kyc", filename)
    return FileResponse(
        path=file_path,
        media_type="image/jpeg",
        headers={"Cache-Control": "no-store"},
    )
