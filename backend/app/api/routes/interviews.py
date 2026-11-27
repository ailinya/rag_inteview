"""面试场次、作答与报告的 HTTP 路由。"""

from fastapi import APIRouter

router = APIRouter(prefix="/interview-sessions", tags=["Interview"])
