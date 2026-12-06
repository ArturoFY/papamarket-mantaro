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
    actor_user_id: int | None = None,
    details: dict[str, Any] | str | None = None,
) -> AuditLog:
    """Registra un evento inmutable en la bitácora de auditoría y moderación."""
    if isinstance(details, dict):
        serialized = json.dumps(details, default=str, ensure_ascii=False)
    else:
        serialized = details
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=serialized,
    )
    db.add(entry)
    return entry
