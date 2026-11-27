FROM python:3.12-slim AS builder
WORKDIR /src
COPY pyproject.toml ./
COPY app/ ./app/
RUN python -m pip wheel --no-cache-dir --wheel-dir /wheels .

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
WORKDIR /srv/backend
COPY --from=builder /wheels /tmp/wheels
RUN python -m pip install --no-cache-dir --no-index --find-links=/tmp/wheels zhiyu-backend \
    && rm -rf /tmp/wheels
COPY alembic.ini ./
COPY alembic/ ./alembic/
USER 10001:10001
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
