"""注册知屿各业务模块的 HTTP 路由。"""

from fastapi import APIRouter

from .routes import (
    auth,
    collection,
    files,
    health,
    interviews,
    knowledge,
    markdown_documents,
    qa,
    question_sets,
    tasks,
)

router = APIRouter(prefix="/api")
router.include_router(health.router)
router.include_router(auth.router)
router.include_router(knowledge.router)
router.include_router(files.router)
router.include_router(qa.router)
router.include_router(collection.router)
router.include_router(markdown_documents.router)
router.include_router(question_sets.router)
router.include_router(interviews.router)
router.include_router(tasks.router)
