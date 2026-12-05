import json
from typing import Any

from sqlalchemy.orm import Session

from app.models.entities import AuditLog


def record_audit_event(
    db: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: str | int | None = None,
    user_id: int | None = None,
    ip_address: str | None = None,
    detail: dict[str, Any] | None = None,
) -> AuditLog:
    """Registra un evento inmutable en la bitácora de auditoría (CG04N2 / CG05N2)."""
    entry = AuditLog(
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        ip_address=ip_address,
        detail_json=json.dumps(detail, default=str, ensure_ascii=False) if detail else None,
    )
    db.add(entry)
    return entry
