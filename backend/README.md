# 知屿后端目录

本目录承载 FastAPI 模块化单体。API、通用 Celery Worker 与 MinerU 解析 Worker 共享 `app/modules/` 中的服务和数据模型。当前骨架提供 Python 包、迁移目录与测试目录，业务代码随 P0–P3 迭代接入。

## 本地运行

在 `backend/` 下使用 Python 3.11+ 和 PostgreSQL。在 PowerShell 中创建环境并复制本地配置。

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
Copy-Item .env.example .env
```

在 `.env` 中将 `DATABASE_URL` 改为实际连接地址。账号需要在目标 schema 创建迁移表的权限。默认驱动为 asyncpg，密码中的 URL 保留字符需要百分号编码。系统环境变量优先于本目录的 `.env`。同源部署使用默认 `CORS_ORIGINS=[]`，本地跨端口调试可设为 `["http://localhost:5173"]`。Redis broker 与 Elasticsearch 的预留配置见 [.env.example](.env.example)。

```powershell
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

访问 `http://127.0.0.1:8000/docs` 查看 Swagger UI。`GET /api/health` 检查进程，`GET /api/health/ready` 在三秒内探测 PostgreSQL。JSON 请求日志记录路由、状态、耗时和服务端请求 ID，可用响应头 `X-Request-ID` 检索。日志级别由 `LOG_LEVEL` 控制。

API 每个进程持有一个连接池，每个请求按需取得独立的 `AsyncSession`。领域服务通过 `async with session.begin()` 管理事务，请求结束时释放会话并回滚未提交事务。初始迁移 `0001_baseline` 仅登记版本，无业务表和数据回填。在此版本执行 `alembic downgrade base` 可清除版本记录。

运行 `.\.venv\Scripts\python -m pytest -q` 执行基础测试。如果要同时验证真实数据库就绪，先将 `TEST_DATABASE_URL` 环境变量指向测试库。原有三项契约测试覆盖登录 Cookie、知识库分页鉴权和文档上传。

在本目录运行 `docker build -t zhiyu-backend .` 构建镜像。将数据库地址配置为容器可访问的主机后，运行 `docker run --rm --env-file .env -p 127.0.0.1:8000:8000 zhiyu-backend` 启动服务。

## 业务归属

下表中的 HTTP 路径均省略同源前缀 `/api`。候选操作的交付范围以 API 契约为准。

| 阶段 | `app/modules/` 下的包 | 接口或调用方 | 负责的数据与行为 |
| --- | --- | --- | --- |
| P0 | `auth` | `/auth/*` | 用户、角色、会话和刷新令牌轮换 |
| P0–P1 | `knowledge` | `/knowledge-bases`、库详情、`entries`、`folders`、`/folders/{folderId}` | 知识库与目录树、同库归属校验、聚合目录和文件列表 |
| P1 | `files` | `/knowledge-bases/{libraryId}/files`、`/files/{fileId}` 及其 `content` | 文件记录、上传、预览下载授权、业务可见性 |
| P1 | `storage` | 文件、索引与面试服务 | 私有对象元数据和清理，授权后委托 RustFS 签发限时地址 |
| P1 | `indexing` | 上传流程、解析与索引 Worker | 文件索引版本、视频片段、切片和向量，两侧索引就绪后激活版本 |
| P1 | `qa` | `/qa/conversations` 及其消息、`/qa/citations/{citationId}` | 会话、轮次、消息与引用。混合检索后复核权限和版本，通过 SSE 输出回答 |
| P1 起 | `tasks` | `/tasks`、任务详情与重试，各异步业务 | 任务、尝试号、幂等请求与 Outbox。业务记录、任务与待投递事件在同一事务提交 |
| P2 | `collection` | `/collection-jobs`、`/collected-articles` | LangGraph 采集流程、批次、素材、批次与素材关联 |
| P2 | `markdown_documents` | `/markdown-generation-jobs`、`/markdown-documents` 及其子路径 | 生成批次、稿件、来源关系、并发保存与稿件版本 |
| P3 | `question_sets` | `/question-generation-jobs`、`/question-sets` 及其子路径 | 出题批次、题单、题目及评分依据 |
| P3 | `interviews` | `/interview-sessions` 及其作答、音频、交卷与报告子路径 | 场次、题目快照、逐题答案版本、转写与报告。交卷冻结本场答案版本 |

每个业务模块均包含 `schemas.py`（Pydantic 契约）、`service.py`（业务规则与事务）、`repository.py`（数据查询）和 `models.py`（SQLAlchemy 映射）。

## AI 业务模块

`app/ai/` 是 API 和 Worker 共享的 AI 处理包。业务模块负责资源归属、事务和版本管理，第三方 SDK 与工具调用放在 `app/integrations/`。

| 功能 | 目录 | 在业务链路中的职责 |
| --- | --- | --- |
| 模型接入 | `ai/llm/` | 对话和向量模型复用百炼适配器。`reranker.py` 为后续模型重排序预留，首版检索采用 RRF |
| 文档入库 | `ai/document/`、`ai/indexing/`、`ai/workflows/ingestion/` | 加载文档，将 MinerU 结果转换为带定位的切片，生成向量并构建双索引。`modules/indexing/` 负责持久化索引版本和激活状态 |
| 知识库问答 | `ai/retrieval/`、`ai/chains/`、`ai/prompts/` | 在授权范围内融合全文与向量检索候选。领域服务复核可见性和活动版本后，RAG 链用提示词组织答案与引用 |
| 网页采集与整理 | `ai/workflows/collection/` | LangGraph 编排搜索、提取和摘要，文章整理复用生成链与提示词 |
| 模拟面试 | `ai/workflows/interview/` | LangGraph 编排出题、转写与评分，由业务服务持久化场次、答案版本和报告 |

工作流目录统一使用 `graph.py` 表达阶段顺序、`nodes.py` 定义处理步骤、`state.py` 描述步骤之间传递的数据。采集与面试的检查点存入 PostgreSQL。

## 共享目录

| 路径 | 职责 |
| --- | --- |
| `app/api/router.py` | 在 `/api` 前缀下统一注册各业务路由 |
| `app/api/routes/` | 每个有 HTTP 接口的业务模块对应一个同名文件，在模块的 `router` 上定义端点并调用领域服务。`storage` 和 `indexing` 供内部服务及 Worker 使用 |
| `app/core/`、`app/db/` | 应用配置、日志与监控，以及 SQLAlchemy 基类和数据库会话 |
| `app/integrations/` | `rustfs/` 访问私有桶，`search/` 接入 Elasticsearch 和 pgvector，`bailian/` 调用模型，`parsing/` 封装 MinerU 和 FFmpeg，`web/` 接入网页搜索与提取，`queue/` 接入 Celery 和 Redis broker |
| `app/workers/general/`、`app/workers/mineru/` | 前者执行索引、采集、生成、转写和报告任务，后者独立执行 MinerU 解析。两者通过领域服务更新 PostgreSQL 中的任务状态 |
| `alembic/versions/` | PostgreSQL 与 pgvector 的版本化结构迁移 |
| `tests/unit/`、`tests/integration/` | 领域规则单测，以及使用真实依赖验证归属隔离、幂等、并发和重试的集成测试 |

设计依据见[技术架构](../docs/technical-architecture.md)、[数据库设计](../docs/database-design.md)、[前后端对接需求](../docs/frontend-backend-mapping.md)和 [API 契约](../docs/api-design.md)。
