from pydantic import BaseModel


class DistrictOut(BaseModel):
    id: int
    name: str
    province: str
    department: str
    latitude: float
    longitude: float


class MediaUploadOut(BaseModel):
    filename: str
    url: str
    width: int
    height: int
    bytes: int
