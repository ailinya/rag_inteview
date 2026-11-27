"""账号与登录会话的 HTTP 路由。"""

from fastapi import APIRouter

router = APIRouter(prefix="/auth", tags=["Auth"])
