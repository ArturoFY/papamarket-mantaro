import re
import unicodedata
from urllib.parse import quote


DELIVERY_OPTIONS = {
    "RECOJO_CHACRA": "Recojo en chacra",
    "ENTREGA_MERCADO": "Entrega en mercado",
    "ENVIO_COORDINADO": "Envío coordinado",
}

PAYMENT_OPTIONS = {
    "EFECTIVO": "Efectivo",
    "YAPE": "Yape",
    "PLIN": "Plin",
    "TRANSFERENCIA": "Transferencia bancaria",
}

UNIT_LABELS = {
    "kg": "Kilogramo (kg)",
    "saco_50kg": "Saco (50 kg)",
    "caja": "Caja / Jaba",
    "arroba": "Arroba (11.5 kg)",
    "unidad": "Unidad",
    "tonelada": "Tonelada (t)",
    "atado": "Atado / Manojo",
    "litro": "Litro (L)",
}


def normalize_dni(raw_dni: str) -> str:
    digits = re.sub(r"\D", "", (raw_dni or "").strip())
    if not re.fullmatch(r"\d{8}", digits):
        raise ValueError("El DNI debe tener exactamente 8 dígitos numéricos.")
    return digits


def normalize_peru_whatsapp(raw_phone: str) -> str:
    cleaned = re.sub(r"[\s\-().]", "", (raw_phone or "").strip())
    if cleaned.startswith("+"):
        cleaned = cleaned[1:]
    if cleaned.startswith("51") and len(cleaned) == 11:
        local = cleaned[2:]
    elif len(cleaned) == 9:
        local = cleaned
    else:
        raise ValueError("El WhatsApp debe ser un celular peruano válido (9 dígitos iniciando en 9).")

    if not re.fullmatch(r"9\d{8}", local):
        raise ValueError("El WhatsApp peruano debe iniciar en 9 y tener 9 dígitos (ej. +51 987654321).")
    return f"+51{local}"


def normalize_ruc(raw_ruc: str | None) -> str | None:
    if raw_ruc is None:
        return None
    cleaned = re.sub(r"\D", "", raw_ruc.strip())
    if not cleaned:
        return None
    if not re.fullmatch(r"(10|20)\d{9}", cleaned):
        raise ValueError("Si ingresas RUC, debe tener 11 dígitos e iniciar con 10 o 20.")
    return cleaned


def slugify_category(name: str) -> str:
    normalized = unicodedata.normalize("NFKD", (name or "").strip().lower())
    ascii_str = normalized.encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_str).strip("-")
    if len(slug) < 2:
        raise ValueError("El nombre de la categoría es demasiado corto o inválido.")
    return slug[:95]


def normalize_csv_codes(raw: str | list[str] | None, allowed: dict[str, str], default_csv: str) -> str:
    if raw is None:
        return default_csv
    if isinstance(raw, list):
        tokens = [str(item).strip().upper() for item in raw if str(item).strip()]
    else:
        tokens = [part.strip().upper() for part in raw.split(",") if part.strip()]

    valid = []
    for tok in tokens:
        if tok in allowed and tok not in valid:
            valid.append(tok)
    if not valid:
        raise ValueError(f"Seleccione al menos una opción válida: {', '.join(allowed.keys())}.")
    return ",".join(valid)


def build_whatsapp_link(phone: str, message: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    return f"https://wa.me/{digits}?text={quote(message)}"


def build_tel_link(phone: str) -> str:
    cleaned = re.sub(r"[^\d+]", "", phone or "")
    return f"tel:{cleaned}"
