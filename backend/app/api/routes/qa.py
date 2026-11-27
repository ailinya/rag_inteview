"""知识库问答与引用的 HTTP 路由。"""

from fastapi import APIRouter

router = APIRouter(prefix="/qa", tags=["QA"])
