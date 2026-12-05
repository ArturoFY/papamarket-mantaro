from fastapi import APIRouter

from app.api.v1 import analytics, auth, catalog, external, health, inventory, logistics, orders

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(catalog.router)
api_router.include_router(inventory.router)
api_router.include_router(orders.router)
api_router.include_router(logistics.router)
api_router.include_router(analytics.router)
api_router.include_router(external.router)
