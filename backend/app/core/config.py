from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración centralizada de AgroMantaro (Producción Valle del Mantaro)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "QhatuAgro"
    APP_VERSION: str = "3.1.0"
    ENVIRONMENT: str = "development"
    TIMEZONE: str = "America/Lima"
    CURRENCY: str = "PEN"

    # Base de datos (PostgreSQL 16 en VPS; SQLite local limpio por defecto)
    DATABASE_URL: str = "sqlite:///./agromantaro.db"

    # Directorio persistente de imágenes públicas y archivos privados KYC
    UPLOAD_DIR: str = "./uploads"

    # Umbral de denuncias únicas para suspensión preventiva automática
    AUTO_SUSPEND_REPORT_THRESHOLD: int = 3

    # Seguridad JWT (definir clave aleatoria fuerte de >=32 bytes en producción VPS)
    JWT_SECRET_KEY: str = "dev-qhatuagro-clave-local-cambiar-en-vps-2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    REMEMBER_TOKEN_EXPIRE_MINUTES: int = 43200  # 30 días cuando el usuario guarda sesión en dispositivo

    # CORS (lista separada por comas)
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8090,http://45.94.66.201:8090,"
        "https://qhatuagro.duckdns.org,http://qhatuagro.duckdns.org,"
        "https://qhatuagro.duckdns.com,http://qhatuagro.duckdns.com"
    )

    # Bootstrap opcional de Moderador/Admin SOLO desde variables de entorno (nunca hardcodear)
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""
    ADMIN_FULL_NAME: str = "Administrador QhatuAgro"
    ADMIN_DNI: str = "00000000"
    ADMIN_WHATSAPP: str = "+51900000000"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
