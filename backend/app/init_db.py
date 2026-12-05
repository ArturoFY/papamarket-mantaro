"""Inicialización idempotente de esquema y datos semilla antes de arrancar Uvicorn workers."""

from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
import app.models  # noqa: F401 - asegura registro de todas las tablas en Base.metadata
from app.services.seed_data import seed_database_if_empty


def init_database() -> None:
    settings = get_settings()
    Base.metadata.create_all(bind=engine)
    if settings.AUTO_SEED_DEMO:
        db = SessionLocal()
        try:
            seed_database_if_empty(db)
        except IntegrityError:
            db.rollback()
        finally:
            db.close()


if __name__ == "__main__":
    init_database()
    print("[OK] Base de datos AgroMarket Mantaro inicializada correctamente.")
