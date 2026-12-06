from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.security import get_optional_user, require_roles, require_verified_roles
from app.models.entities import Category, Harvest, User
from app.schemas.categories import CategoryCreateRequest, CategoryOut, CategoryUpdateRequest
from app.services.audit_service import record_audit_event
from app.services.validators import slugify_category

router = APIRouter(prefix="/categories", tags=["Categorías"])


def _serialize_category(db: Session, category: Category) -> CategoryOut:
    active_count = (
        db.scalar(
            select(func.count(Harvest.id)).where(
                Harvest.category_id == category.id,
                Harvest.status == "ACTIVE",
            )
        )
        or 0
    )
    return CategoryOut(
        id=category.id,
        name=category.name,
        slug=category.slug,
        description=category.description,
        icon_name=category.icon_name,
        is_official=category.is_official,
        is_active=category.is_active,
        created_by_user_id=category.created_by_user_id,
        created_by_name=category.created_by.full_name if category.created_by else None,
        active_harvests_count=active_count,
        created_at=category.created_at,
    )


@router.get("", response_model=list[CategoryOut], summary="Listar categorías agrícolas")
def list_categories(
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    stmt = select(Category).options(selectinload(Category.created_by))
    if not (include_inactive and viewer and viewer.role == "ADMIN"):
        stmt = stmt.where(Category.is_active.is_(True))
    stmt = stmt.order_by(Category.is_official.desc(), Category.name.asc())
    categories = db.scalars(stmt).all()
    return [_serialize_category(db, cat) for cat in categories]


@router.post(
    "",
    response_model=CategoryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear categoría (Productor verificado o Admin con deduplicación)",
)
def create_category(
    payload: CategoryCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_verified_roles("PRODUCER", "ADMIN")),
):
    try:
        slug = slugify_category(payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    existing = db.scalar(select(Category).where(Category.slug == slug))
    if existing is not None:
        if existing.is_active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe la categoría '{existing.name}'. Selecciónala de la lista.",
            )
        # Si estaba inactiva y la vuelve a solicitar, un Admin la reactiva o informa
        if current_user.role == "ADMIN":
            existing.is_active = True
            existing.name = payload.name.strip()
            existing.description = payload.description.strip()
            existing.icon_name = payload.icon_name.strip() or existing.icon_name
            db.commit()
            db.refresh(existing)
            return _serialize_category(db, existing)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"La categoría '{existing.name}' fue deshabilitada por moderación.",
        )

    is_official = current_user.role == "ADMIN"
    cat = Category(
        name=payload.name.strip(),
        slug=slug,
        description=payload.description.strip(),
        icon_name=(payload.icon_name or "sprout").strip(),
        is_official=is_official,
        is_active=True,
        created_by_user_id=current_user.id,
    )
    db.add(cat)
    db.flush()
    record_audit_event(
        db,
        action="CATEGORY_CREATED",
        entity_type="Category",
        entity_id=cat.id,
        actor_user_id=current_user.id,
        details={"name": cat.name, "slug": cat.slug, "is_official": is_official},
    )
    db.commit()
    db.refresh(cat)
    return _serialize_category(db, cat)


@router.patch("/{category_id}", response_model=CategoryOut, summary="Actualizar categoría (solo Admin)")
def update_category(
    category_id: int,
    payload: CategoryUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    if payload.name is not None:
        try:
            new_slug = slugify_category(payload.name)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        conflict = db.scalar(select(Category).where(Category.slug == new_slug, Category.id != category_id))
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otra categoría llamada '{conflict.name}'.",
            )
        cat.name = payload.name.strip()
        cat.slug = new_slug

    if payload.description is not None:
        cat.description = payload.description.strip()
    if payload.icon_name is not None:
        cat.icon_name = payload.icon_name.strip() or cat.icon_name
    if payload.is_official is not None:
        cat.is_official = payload.is_official
    if payload.is_active is not None:
        cat.is_active = payload.is_active

    record_audit_event(
        db,
        action="CATEGORY_UPDATED",
        entity_type="Category",
        entity_id=cat.id,
        actor_user_id=admin_user.id,
        details={"name": cat.name, "is_active": cat.is_active, "is_official": cat.is_official},
    )
    db.commit()
    db.refresh(cat)
    return _serialize_category(db, cat)


@router.delete("/{category_id}", summary="Eliminar o desactivar categoría (solo Admin)")
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles("ADMIN")),
):
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    linked_harvests = (
        db.scalar(select(func.count(Harvest.id)).where(Harvest.category_id == category_id)) or 0
    )
    if linked_harvests > 0:
        cat.is_active = False
        action = "CATEGORY_DEACTIVATED"
        msg = "La categoría tiene cosechas asociadas; se desactivó para preservar historial."
    else:
        db.delete(cat)
        action = "CATEGORY_DELETED"
        msg = "Categoría eliminada correctamente."

    record_audit_event(
        db,
        action=action,
        entity_type="Category",
        entity_id=category_id,
        actor_user_id=admin_user.id,
    )
    db.commit()
    return {"message": msg, "category_id": category_id}
