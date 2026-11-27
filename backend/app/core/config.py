from pathlib import Path
from typing import Literal

from pydantic import AnyHttpUrl, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    database_url: SecretStr
    cors_origins: list[AnyHttpUrl] = []
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    redis_broker_url: SecretStr | None = None
    elasticsearch_url: SecretStr | None = None

    @field_validator("cors_origins")
    @classmethod
    def check_origins(cls, origins: list[AnyHttpUrl]) -> list[AnyHttpUrl]:
        for origin in origins:
            if (origin.path not in (None, "/") or origin.query or origin.fragment
                    or origin.username or origin.password or "*" in str(origin)):
                raise ValueError("CORS_ORIGINS requires explicit HTTP origins")
        return origins

    @property
    def sqlalchemy_url(self) -> URL:
        try:
            url = make_url(self.database_url.get_secret_value())
        except (ArgumentError, ValueError):
            raise ValueError("Invalid DATABASE_URL") from None
        if url.drivername == "postgresql":
            return url.set(drivername="postgresql+asyncpg")
        if url.drivername not in {"postgresql+asyncpg", "postgresql+psycopg"}:
            raise ValueError("DATABASE_URL requires PostgreSQL with asyncpg or psycopg")
        return url
