# Repository Guidelines

## 1. 项目背景与目标

知屿是个人 AI 知识工作台，覆盖资料上传与整理、带来源引用的知识库问答，以及出题、录音和面试复盘。以 PRD 为业务与验收依据，以技术架构为技术边界。按 P0 账号与知识库、P1 上传与 RAG、P2 采集与整理、P3 模拟面试推进。详细设计维护在 `docs/`。 [PRD](docs/PRD.md) · [技术架构](docs/technical-architecture.md)

## 2. 项目目录

- `frontend/` 是独立 Vite 工作台。页面在 `src/pages/`，路由在 `src/router/`，共享组件与布局在 `src/components/`、`src/layouts/`，业务模块在 `src/features/`，通用 HTTP 服务在 `src/services/`。静态资源在 `public/`，样式在 `src/assets/styles/`，测试在 `tests/`。
- `backend/figma-make/` 是归档的 Next.js/Payload 应用。涉及该目录时遵循其专属规范。独立 FastAPI 后端按技术架构建设。 [Figma Make 规范](backend/figma-make/AGENTS.md)
- `docs/` 保存产品、页面、架构、数据库和 API 设计。变更业务契约时同步更新对应文档。

## 3. 前端技术规范

采用 React、TypeScript、Vite、React Router 和 Ant Design。优先复用现有组件、路由、布局和业务逻辑，保持 Figma Make 确定的视觉与交互，UI 调整须有明确需求。沿用两空格缩进、单引号和无分号风格。组件名用 PascalCase，共享组件和工具文件用 kebab-case，路由页用 `src/pages/<Page>/index.tsx`。业务请求经服务模块发出，生产界面使用真实 API，Mock 和浏览器种子数据只用于体验与测试。密钥仅在服务端配置。 [前端分析](docs/frontend-analysis.md)

进入 `frontend/` 后使用 pnpm 和 Node.js 22.18+ 的 22.x 版本或 Node.js 24+。执行 `pnpm install --frozen-lockfile` 安装依赖，`pnpm dev` 启动体验环境，`pnpm build` 构建到 `dist/`，`pnpm preview` 预览构建。现有生产前端使用同源 Payload 接口，目标 FastAPI 契约按迭代接入。 [前端 README](frontend/README.md)

## 4. 后端技术规范

目标后端采用 FastAPI 模块化单体。按领域组织路由、Pydantic Schema、业务服务和数据访问层。路由处理 HTTP 和依赖注入，服务层处理业务规则和事务，数据访问层封装 SQLAlchemy 2.x 查询。对象存储、检索、队列和模型调用通过各自的集成模块接入。API 与 Worker 复用服务和领域规则。 [技术架构](docs/technical-architecture.md)

## 5. 数据库开发规范

PostgreSQL 保存业务数据及任务状态，pgvector 保存向量索引。全部结构变更通过 Alembic 版本化迁移，验证空库和已有数据的升级路径，并说明回填及回退方式。关系使用外键与适当约束，索引服务于实际查询。私有数据查询与关联写入都校验当前用户及所属资源。 [数据库设计](docs/database-design.md)

## 6. API 开发规范

使用同源 `/api`，为每个端点定义明确的 Pydantic 请求模型、响应模型和 OpenAPI 契约。沿用设计中的状态码、分页、结构化错误及幂等约定。根据会话获取用户与资源归属。文件上传用 multipart，异步任务按契约返回任务 ID，RAG 流式回答用 SSE。 [API 设计](docs/api-design.md)

## 7. AI 模块开发规范

使用 LangChain 处理模型接入、切片与 RAG，使用 LangGraph 编排采集和面试。模型和端点由服务端配置，结构化输出先校验再入库。RAG 以 Elasticsearch 的 IK 分词与 BM25 检索结合 pgvector，并在回答前复核资源权限和索引版本。保留可定位的原文引用，证据不足时明确提示。 [技术架构](docs/technical-architecture.md)

## 8. 文件存储规范

使用 RustFS 私有桶和 boto3。上传时校验类型与目录归属，流式写入对象存储，在 PostgreSQL 保存对象键、元数据和业务关联。下载、预览和录音回放经服务端鉴权后签发短时地址。删除时先撤销业务可见性，再清理对象和派生索引。 [数据库设计](docs/database-design.md)

## 9. 异步任务开发规范

使用 Celery 和专用 Redis broker，任务状态持久化到 PostgreSQL。业务记录、任务和 Outbox 事件在同一事务提交。Worker 按业务 ID、版本和尝试号幂等执行，防止重试或迟到结果覆盖当前状态。提供阶段、进度、错误和可重试状态，刷新后可继续查询。 [技术架构](docs/technical-architecture.md) · [API 设计](docs/api-design.md)

## 10. 测试规范

前端用 `node:test` 和 `node:assert/strict`，测试放在 `frontend/tests/<feature>.test.mjs`。前端代码变更运行 `pnpm test`、`pnpm typecheck`，UI 变更同时验证受影响路由。目标后端用 pytest，核心链路用真实依赖做集成测试，关键页面流程用 Playwright 验收。重要业务逻辑必须有自动化测试，重点覆盖跨账号隔离、任务重试、重复提交和并发写入。

## 11. Git 提交规范

每次提交聚焦一个变更，使用简短的祈使式主题，如 `Fix duplicate interview submissions`。提交前检查 diff，排除密钥、生成产物和无关改动。PR 说明行为变化和验证结果，有关联事项时附链接，涉及可见 UI 变更时附截图。

## 12. Codex 开发工作流程

1. 修改前阅读相关 PRD、架构与领域设计、目录级规范、现有实现和测试，确认入口、调用方及验收条件。
2. 优先复用已有逻辑，保持改动在任务范围内。发现需求与契约冲突时先指出具体差异，再确认受影响的设计决策。
3. 用真实业务链路验证改动，运行相关自动化测试，检查最终 diff。交付时说明改动、验证结果和仍待核实的事项。
