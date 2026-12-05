from datetime import datetime
from zoneinfo import ZoneInfo

LIMA_TZ = ZoneInfo("America/Lima")


def now_lima() -> datetime:
    """Retorna la fecha y hora actual en zona horaria America/Lima (UTC-5)."""
    return datetime.now(LIMA_TZ)
