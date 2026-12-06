import io
import os
import re
import uuid
from pathlib import Path
from typing import Literal

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, ImageStat

from app.core.config import get_settings

MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8 MB máximo
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{20,40}\.jpg$")


def get_upload_subdir(subdir: Literal["public", "private_kyc"]) -> Path:
    settings = get_settings()
    base = Path(settings.UPLOAD_DIR).resolve()
    target = base / subdir
    target.mkdir(parents=True, exist_ok=True)
    return target


async def save_validated_image(
    upload_file: UploadFile,
    target_subdir: Literal["public", "private_kyc"],
    *,
    max_dim: int = 1400,
    min_dim: int = 120,
    min_stddev: float = 2.0,
) -> tuple[str, dict]:
    """
    Valida tamaño, formato real de imagen, dimensiones y varianza visual,
    elimina metadatos EXIF por privacidad, redimensiona y guarda como JPEG.
    """
    raw = await upload_file.read()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El archivo de imagen está vacío.",
        )
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="La imagen supera el límite máximo permitido de 8 MB.",
        )

    try:
        with Image.open(io.BytesIO(raw)) as img:
            transposed = ImageOps.exif_transpose(img)
            rgb = transposed.convert("RGB")
            width, height = rgb.size
            if width < min_dim or height < min_dim:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"La imagen es muy pequeña ({width}x{height}px). Mínimo requerido: {min_dim}x{min_dim}px.",
                )

            gray = rgb.convert("L")
            stat = ImageStat.Stat(gray)
            mean_luma = float(stat.mean[0])
            stddev_luma = float(stat.stddev[0])

            if stddev_luma < min_stddev:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="La imagen carece de detalle o contraste (pantalla negra/blanca o borrosa).",
                )
            if target_subdir == "private_kyc" and (mean_luma < 15.0 or mean_luma > 248.0):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Iluminación insuficiente o sobreexpuesta en la captura KYC. Reintenta con buena luz.",
                )

            if max(width, height) > max_dim:
                rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            final_w, final_h = rgb.size
            filename = f"{uuid.uuid4().hex}.jpg"
            dest_dir = get_upload_subdir(target_subdir)
            dest_path = dest_dir / filename
            # Re-codificación JPEG limpia sin bloques EXIF ni comentarios
            rgb.save(dest_path, format="JPEG", quality=86, optimize=True)

            metrics = {
                "width": final_w,
                "height": final_h,
                "mean_luma": round(mean_luma, 2),
                "stddev_luma": round(stddev_luma, 2),
                "bytes": os.path.getsize(dest_path),
            }
            return filename, metrics
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Archivo inválido. Sube una fotografía válida en formato JPG, PNG o WEBP.",
        ) from exc


def resolve_safe_path(subdir: Literal["public", "private_kyc"], filename: str) -> Path:
    """Resuelve rutas seguras dentro de UPLOAD_DIR evitando path traversal."""
    clean_name = os.path.basename((filename or "").strip())
    if not SAFE_FILENAME_RE.fullmatch(clean_name):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Archivo multimedia no encontrado.",
        )
    base_dir = get_upload_subdir(subdir)
    candidate = (base_dir / clean_name).resolve()
    if candidate.parent != base_dir or not candidate.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Archivo multimedia no encontrado.",
        )
    return candidate
