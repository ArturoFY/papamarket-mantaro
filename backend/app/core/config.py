from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración centralizada de PapaMarket Mantaro (Track 2 — UPLA 2026)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "PapaMarket Mantaro"
    APP_VERSION: str = "2.0.0"
    ENVIRONMENT: str = "development"
    TIMEZONE: str = "America/Lima"
    CURRENCY: str = "PEN"
    PRIMARY_UNIT: str = "kg"
    STANDARD_SACK_KG: int = 50

    # Base de datos (PostgreSQL 16 en VPS; SQLite local por defecto para desarrollo)
    DATABASE_URL: str = "sqlite:///./papamarket_mantaro.db"

    # Seguridad JWT (definir clave aleatoria fuerte de >=32 bytes en producción VPS)
    JWT_SECRET_KEY: str = "dev-papamarket-mantaro-clave-local-cambiar-en-vps-2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # CORS (lista separada por comas)
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8090,http://45.94.66.201:8090"

    # Semilla técnica inicial de variedades de papa del Valle del Mantaro
    AUTO_SEED_DEMO: bool = True

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
