# 知屿技术架构

## 系统架构

知屿采用 **FastAPI 模块化单体**。独立后端接管应用账号和业务数据，现有 Vite 前端通过同源 HTTPS `/api` 接入。API、通用 Celery Worker 和 MinerU 解析 Worker 独立运行，共用业务代码和数据模型。 [PRD](PRD.md) · [前端工程分析](frontend-analysis.md) · [页面清单](page-inventory.md) · [前后端对接需求](frontend-backend-mapping.md)

| 领域 | 技术选型 |
| --- | --- |
| API 与数据模型 | Python、FastAPI、Pydantic、OpenAPI |
| 数据库与迁移 | PostgreSQL、SQLAlchemy 2.x、Alembic |
| 队列与缓存 | Celery 使用专用 Redis broker。任务状态存入 PostgreSQL，缓存和限流按需使用独立 Redis 实例 |
| 对象存储 | RustFS 私有桶，通过 boto3 接入 |
| 文档与视频解析 | MinerU 解析文档，FFmpeg 为视频分段，千问 Omni 分析画面和音轨 |
| 全文与向量检索 | Elasticsearch BM25 和 IK 分词、pgvector |
| AI 与工作流 | LangChain 负责模型接入、切片与 RAG。LangGraph 编排网页采集和模拟面试 |
| 认证与权限 | 自建账号接口、Argon2id、JWT、RBAC 与资源所有权校验 |
| 部署与监控 | 多阶段 Docker 镜像、Docker Compose、结构化日志、OpenTelemetry、Prometheus、Grafana |
| 自动化测试 | pytest、真实依赖集成测试、Playwright |

## 模型接入

统一采用阿里云百炼。模型标识和服务端点由部署配置管理，API 密钥由服务端持有。

| 用途 | 首版默认模型 | 接入方式 |
| --- | --- | --- |
| RAG 问答、文章整理、出题与评分 | `qwen-plus` | 通过 LangChain 调用。问答支持流式输出，题目与报告由 Pydantic 校验结构 |
| 文档与查询向量 | `text-embedding-v4`，1024 维 | 区分文档与查询向量，记录模型和维度，换模型时重建向量索引 |
| 知识库视频解析 | `qwen3.8-omni-flash` | 输入含音轨的视频片段，提取画面要点、屏幕文字与口头讲解 |
| 模拟面试录音转写 | `paraformer-v2` | 后台提交 ASR 任务，保存百炼任务 ID，轮询并持久化转写结果 |

[百炼流式输出](https://docs.bailian.console.aliyun.com/zh/model-studio/stream) · [百炼 Embedding](https://docs.bailian.console.aliyun.com/zh/model-studio/text-embedding-synchronous-api) · [千问 Omni](https://docs.bailian.console.aliyun.com/zh/model-studio/qwen-omni) · [百炼录音转写](https://docs.bailian.console.aliyun.com/zh/model-studio/paraformer-recorded-speech-recognition-restful-api)

## 核心业务链路

### 账号与知识库

- 现有 Vite 页面继续提供用户名和密码登录。`/api/auth` 提供注册、登录、当前用户、刷新和退出接口。密码使用 Argon2id 哈希。
- 访问 JWT 有效期 15 分钟，经 `HttpOnly`、`Secure`、`SameSite=Lax` Cookie 传输。刷新令牌有效期 7 天，服务端保存摘要，每次刷新轮换。写操作校验同源请求。服务端检查会话、当前角色和资源归属，退出立即撤销会话。
- 注册默认分配普通用户角色。运维管理员权限由部署侧授予，个人资料访问按归属校验。所有者由服务端从会话推导，跨用户资源返回 `404`。

### 上传、解析与索引

**原文件上传 → 解析为 Markdown → 保留原文定位并切片 → 批量向量化 → 写入 Elasticsearch 与 pgvector。**

1. `POST /api/knowledge-bases/{libraryId}/files` 接收文件、可选 `folderId` 和 `Idempotency-Key`。API 校验资源归属，将原文件流式写入 RustFS，然后在同一 PostgreSQL 事务中提交文件记录和待投递事件。接口返回 `202 {file, task}`。前端轮询 `GET /api/tasks/{taskId}`，展示解析、切片、向量化和索引进度。预览、下载与回放经授权后使用短时签名地址。
2. MinerU 解析 PDF、Word 和 PPT，在 RustFS 保存 Markdown 和结构化结果。PDF 默认使用 `basic` 档、ONNX CPU 后端和自动 OCR，Word 和 PPT 使用本地 `flash` 档。TXT 和 Markdown 直接规范化。定位信息保留页码、可用坐标、幻灯片编号和章节或段落。部署时固定 MinerU 版本并预置模型。 [MinerU 项目文档](https://github.com/opendatalab/MinerU) · [MinerU 输出格式](https://opendatalab.github.io/MinerU/reference/output_files/)
3. FFmpeg 将视频按默认 60 秒分段，保留音轨和片段在原视频中的起止时间。Worker 通过专用限时 RustFS 签名地址将片段提交给千问 Omni。校验模型输出后生成分段 Markdown，引用时间取自媒体处理记录。重试只处理未完成的片段。
4. LangChain 按文档结构或视频时间段切片，并按模型 token 预算拆分长段。Worker 批量生成 Embedding，以相同切片 ID 写入 pgvector 和 Elasticsearch。全文索引保留文件名和代码标识符的精确匹配字段。两侧索引均可查询后激活文档版本。重复投递按文档版本和切片 ID 幂等处理，重建失败时继续使用上一可用版本。

### 知识库问答

LangChain 先检索再生成。按当前用户和知识库、含子目录的目录或单文件范围并行执行 BM25 与向量查询，使用 RRF 合并排序，并通过 PostgreSQL 复核资源可见性和索引版本。单路故障时使用可用的另一路，证据不足时在回答中说明。删除文件后，复核环节立即排除旧索引片段。

`POST /api/qa/conversations/{conversationId}/messages` 接收问题、检索范围和 `clientMessageId`，通过 SSE 返回回答。会话、消息和引用写入 PostgreSQL，引用包含文件、片段和原文定位，供前端跳转到相关页或视频时间段。 [前后端对接需求](frontend-backend-mapping.md)

### 网页采集与文章整理

LangGraph 编排目标解析、搜索、正文提取、清洗、摘要与保存。Celery 调度，PostgreSQL 保存检查点，写入按任务和来源幂等。LangChain 生成 Markdown，文章自动保存使用版本校验，避免覆盖并发编辑。 [LangGraph 检查点](https://docs.langchain.com/oss/python/langgraph/checkpointers)

### 模拟面试与录音 ASR

1. LangGraph 编排出题、作答、ASR、交卷和报告。出题可使用授权知识范围或自定义主题。创建面试场次时分配独立 `sessionId` 并保存题目快照，以支持刷新和续练。
2. 单选答案直接保存。录音上传 RustFS 后由 Celery 将限时签名地址提交给 `paraformer-v2`，用户可以继续答题。重录上传完成后激活新答案版本，转写结果只写入对应版本。
3. 交卷锁定本次答案版本。相关转写进入终态后，LangGraph 使用 `qwen-plus` 生成逐题反馈和报告，并标明未答或转写失败的题目。支持提前交卷。重复交卷返回同一报告任务，失败环节可重试。面试、答案、报告和工作流检查点保存在 PostgreSQL。

## 交付与验收

| 阶段 | 验收重点 |
| --- | --- |
| P0 账号与知识库 | 登录、刷新、退出、角色变化和跨账号隔离。切换前核实 Payload 存量并按归属迁移，密码兼容性无法验证时使用重置流程 |
| P1 上传与 RAG | 中文扫描件、双栏 PDF、复杂表格、新旧 Office 和含音轨视频的解析质量。分别验证画面和讲解信息召回、引用跳转、任务重试、索引重建和删除后可见性 |
| P2 采集与整理 | 部分来源失败、工作流恢复、重复执行和并发保存 |
| P3 模拟面试 | 浏览器录音、中文 ASR、转写期间继续答题、刷新续练、重录竞态、提前交卷、重复交卷和报告恢复 |

首发采用单机 Docker Compose。上线前验证 PostgreSQL 与 RustFS 的备份恢复、Elasticsearch 索引重建、队列与模型告警，以及百炼目标地域的模型可用性和签名地址可达性。确认文本、视频和录音的传输符合项目要求。60 秒视频分段和 MinerU CPU 档位属于首版配置，耗时、成本与召回以样本验收为准。对外服务的公开文档标注使用 MinerU。 [MinerU 许可证](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md)
