from fastapi import APIRouter

from app.api.routes import (
    ai,
    analytics,
    assets,
    audit,
    auth,
    complaints,
    departments,
    gis,
    notifications,
    officers,
    optimization,
    parking,
    safety,
    users,
)


api_router = APIRouter()
api_router.include_router(ai.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(departments.router)
api_router.include_router(officers.router)
api_router.include_router(complaints.router)
api_router.include_router(notifications.router)
api_router.include_router(assets.router)
api_router.include_router(parking.router)
api_router.include_router(safety.router)
api_router.include_router(gis.router)
api_router.include_router(optimization.router)
api_router.include_router(analytics.router)
api_router.include_router(audit.router)
