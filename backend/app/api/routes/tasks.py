"""后台任务查询与重试的 HTTP 路由。"""

from fastapi import APIRouter

router = APIRouter(prefix="/tasks", tags=["Tasks"])
