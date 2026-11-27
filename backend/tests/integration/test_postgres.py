import os
from uuid import uuid4

import pytest
from fastapi import Depends, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_session


@pytest.fixture
def app(monkeypatch):
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to run the PostgreSQL readiness probe")
    monkeypatch.setenv("DATABASE_URL", url)
    from app.main import create_app

    return create_app()


@pytest.mark.integration
def test_database_readiness(app):
    with TestClient(app) as client:
        response = client.get("/api/health/ready")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


@pytest.mark.integration
def test_failed_request_releases_transaction(app):
    table = "session_probe_" + uuid4().hex

    @app.get("/test/fail")
    async def fail(session: AsyncSession = Depends(get_session)):
        await session.execute(text(f"CREATE TABLE {table} (id integer)"))
        raise HTTPException(409, "abort transaction")

    @app.get("/test/exists")
    async def exists(session: AsyncSession = Depends(get_session)):
        return await session.scalar(text("SELECT to_regclass(:table) IS NOT NULL"), {"table": table})

    with TestClient(app) as client:
        assert client.get("/test/fail").status_code == 409
        assert client.get("/test/exists").json() is False
