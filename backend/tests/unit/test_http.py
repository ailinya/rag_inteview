import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel


class Payload(BaseModel):
    count: int


@pytest.fixture
def client(monkeypatch):
    # Port 1 has no PostgreSQL listener. Live and docs must still work.
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://tester@127.0.0.1:1/test")
    monkeypatch.setenv("CORS_ORIGINS", '["http://localhost:5173"]')
    from app.main import create_app

    app = create_app()

    @app.post("/test/validate")
    async def validate(payload: Payload):
        return payload

    @app.get("/test/fault")
    async def fault():
        raise RuntimeError("private detail")

    with TestClient(app) as client:
        yield client


def test_live_and_docs(client, api_contract):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert "SwaggerUIBundle" in client.get("/docs").text
    paths = client.get("/openapi.json").json()["paths"]
    for path in ("/api/health", "/api/health/ready"):
        assert paths[path]["get"]["operationId"] == api_contract["paths"][path]["get"]["operationId"]


@pytest.mark.parametrize(("path", "status", "code"), [
    ("/api/health/ready", 503, "SERVICE_UNAVAILABLE"),
    ("/missing", 404, "NOT_FOUND"),
    ("/test/fault", 500, "INTERNAL_ERROR"),
])
def test_error_contract(client, path, status, code):
    response = client.get(path, headers={"Origin": "http://localhost:5173"})
    assert response.status_code == status
    assert response.json()["code"] == code
    assert response.json()["requestId"] == response.headers["x-request-id"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "private detail" not in response.text


def test_validation_and_malformed_json(client):
    invalid = client.post("/test/validate", json={"count": "private detail"})
    assert invalid.status_code == 422
    assert invalid.json()["fieldErrors"][0]["field"] == "count"
    assert "private detail" not in invalid.text
    malformed = client.post("/test/validate", content="{", headers={"content-type": "application/json"})
    assert malformed.status_code == 400
    assert malformed.json()["code"] == "MALFORMED_REQUEST"


def test_cors_preflight(client):
    headers = {"origin": "http://localhost:5173", "access-control-request-method": "GET"}
    assert client.options("/api/health", headers=headers).status_code == 200
    headers["origin"] = "https://unlisted.example"
    assert "access-control-allow-origin" not in client.options("/api/health", headers=headers).headers
