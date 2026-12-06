from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse

from app.core.security import get_current_user
from app.models.entities import User
from app.schemas.common import MediaUploadOut
from app.services.media_service import resolve_safe_path, save_validated_image

router = APIRouter(prefix="/media", tags=["Multimedia"])


@router.post("/upload", response_model=MediaUploadOut, summary="Subir imagen pública optimizada")
async def upload_public_image(
    file: UploadFile = File(...),
    _current_user: User = Depends(get_current_user),
):
    filename, metrics = await save_validated_image(
        file,
        "public",
        max_dim=1400,
        min_dim=120,
        min_stddev=1.5,
    )
    return MediaUploadOut(
        filename=filename,
        url=f"/api/v1/media/{filename}",
        width=metrics["width"],
        height=metrics["height"],
        bytes=metrics["bytes"],
    )


@router.get("/{filename}", summary="Servir imagen pública verificada")
def get_public_image(filename: str):
    file_path = resolve_safe_path("public", filename)
    return FileResponse(
        path=file_path,
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=604800"},
    )
