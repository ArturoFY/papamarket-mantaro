from datetime import datetime
from pydantic import BaseModel, Field


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: str
    icon_name: str
    is_official: bool
    is_active: bool
    created_by_user_id: int | None = None
    created_by_name: str | None = None
    active_harvests_count: int = 0
    created_at: datetime


class CategoryCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    description: str = Field(default="", max_length=240)
    icon_name: str = Field(default="sprout", max_length=40)


class CategoryUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=240)
    icon_name: str | None = Field(default=None, max_length=40)
    is_official: bool | None = None
    is_active: bool | None = None
