"""Inicialización idempotente de esquema y catálogos de referencia antes de arrancar Uvicorn."""

from sqlalchemy.exc import IntegrityError

from app.core.database import Base, SessionLocal, engine
import app.models  # noqa: F401 - asegura registro de todas las tablas en Base.metadata
from app.services.reference_seed import ensure_schema_migrations, seed_reference_data


def init_database() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations(engine)
    db = SessionLocal()
    try:
        seed_reference_data(db)
    except IntegrityError:
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    init_database()
    print("[OK] Base de datos QhatuAgro inicializada (sin usuarios/cosechas demo).")
