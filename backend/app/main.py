"""知屿 API 服务入口。"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import ErrorResponse, install_error_handlers
from app.api.router import router
from app.core.config import Settings
from app.core.logging import configure_logging
from app.db.session import database_lifespan


def create_app() -> FastAPI:
    settings = Settings()
    configure_logging(settings.log_level)
    application = FastAPI(title="知屿工作台 API", lifespan=database_lifespan,
                          responses={500: {"model": ErrorResponse}})
    application.state.settings = settings
    application.include_router(router)
    install_error_handlers(application)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[str(origin).rstrip("/") for origin in settings.cors_origins],
        allow_credentials=True,
        allow_methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Idempotency-Key"],
        expose_headers=["X-Request-ID", "Retry-After"],
    )
    return application


app = create_app()
