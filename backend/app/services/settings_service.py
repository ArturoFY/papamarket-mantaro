from sqlalchemy.orm import Session

from app.models.entities import SystemSetting

KYC_SETTING_KEY = "require_kyc_verification"


def get_require_kyc_verification(db: Session) -> bool:
    setting = db.get(SystemSetting, KYC_SETTING_KEY)
    if setting is None:
        return True
    return setting.value.strip().lower() in ("true", "1", "yes")


def set_require_kyc_verification(db: Session, enabled: bool) -> bool:
    val = "true" if enabled else "false"
    setting = db.get(SystemSetting, KYC_SETTING_KEY)
    if setting is None:
        db.add(SystemSetting(key=KYC_SETTING_KEY, value=val))
    else:
        setting.value = val
    db.flush()
    return enabled
