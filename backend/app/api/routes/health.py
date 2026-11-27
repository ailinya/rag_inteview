import asyncio
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.errors import ErrorResponse
from app.db.session import get_session


class Health(BaseModel):
    status: Literal["ok"]


router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", operation_id="checkLiveness", response_model=Health)
async def live() -> Health:
    return Health(status="ok")


@router.get("/ready", operation_id="checkReadiness", response_model=Health,
            responses={503: {"model": ErrorResponse}})
async def ready(session: Annotated[AsyncSession, Depends(get_session)]) -> Health:
    try:
        async with asyncio.timeout(3):
            await session.scalar(text("SELECT 1"))
    except Exception as exc:
        # Connection, driver and query failures all mean this process is unready.
        raise HTTPException(503, "数据库暂不可用。") from exc
    return Health(status="ok")
