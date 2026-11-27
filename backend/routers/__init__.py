from routers.appointments_router import router as appointments_router
from routers.auth_router import router as auth_router
from routers.booking_router import router as booking_router
from routers.services_router import router as services_router
from routers.settings_router import router as settings_router
from routers.working_hours_router import router as working_hours_router

__all__ = [
    "appointments_router",
    "auth_router",
    "booking_router",
    "services_router",
    "settings_router",
    "working_hours_router",
]
