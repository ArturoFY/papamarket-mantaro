from fastapi import APIRouter

from app.api.v1 import (
    auth,
    categories,
    harvests,
    health,
    inquiries,
    media,
    moderation,
    producers,
    reviews,
)

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(categories.router)
api_router.include_router(media.router)
api_router.include_router(producers.router)
api_router.include_router(harvests.router)
api_router.include_router(inquiries.router)
api_router.include_router(reviews.router)
api_router.include_router(moderation.router)
