# 知屿前端工程分析

## 1. 项目边界

本次核对 `frontend/` 的源码、样式、资产、配置、锁文件、测试及现有构建产物，并对照 PRD。`node_modules/` 和 `.tmp-npm-cache/` 分别是已安装依赖和工具缓存，按清单和目录用途核对。`dist/` 按入口和分包核对，复验构建输出到系统临时目录。

`frontend/` 是独立的 React 单页应用。开发默认启用本地体验，生产默认走 Payload。前端只编写了注册、登录、会话恢复、退出和知识库列表、创建的 HTTP 调用。其余主要功能由浏览器本地数据驱动，生产模式大多只显示待接入提示。`backend/figma-make/` 保留原 Figma Make 的 Next.js/Payload 归档，其中已有用户、知识库及所有权定义，也有通用素材、标签、文件夹集合。独立工作台的用户文件/目录及业务服务仍需建设。归档的运行状态、生产可用性与迁移范围均待核实。 [前端 README](../frontend/README.md) · [PRD §3、§6、§9](PRD.md) · [归档 Payload 配置](../backend/figma-make/src/payload.config.ts) · [归档知识库模型](../backend/figma-make/src/collections/KnowledgeBases.ts)

PRD §3.3 记录了 Make 环境中的登录身份恢复阻塞。归档登录走 `/api/app-auth/session`，通过表单、303 跳转和 `app-session` Cookie 交由 Payload 恢复身份。正式登录账号存储在后端数据库。独立前端将用户名和密码提交给 `/api/users/login`，由后端校验数据库中的账号，再调用 `/api/users/me` 恢复同源会话。两个入口要分别验证。本次按 PRD 保留 Payload 作为认证与持久化约束，部署形态与 REST 会话恢复均待联调。 [归档认证](../backend/figma-make/src/lib/app-auth.ts) · [独立前端认证](../frontend/src/services/auth.ts)

## 2. 架构、构建与依赖

`zhiyu-frontend@1.0.0` 是私有 ESM 包。TypeScript 6 使用严格模式、ES2022、Bundler 解析和 `react-jsx`，`@/` 指向 `src/`。根组件设有 Ant Design 中文 locale、青绿色主题 token 和消息上下文。manifest 的 Node 要求是 `^22.18.0 || >=24.0.0`，其中排除了 Node 23。 [package.json](../frontend/package.json) · [tsconfig.json](../frontend/tsconfig.json) · [App.tsx](../frontend/src/App.tsx)

| 类型 | 依赖 | 声明 → 锁定 | 用途 |
| --- | --- | --- | --- |
| 运行 | `react` | `^19.2.8` → `19.2.8` | JSX、Hooks、Context、StrictMode、lazy 和 Suspense |
| 运行 | `react-dom` | `^19.2.8` → `19.2.8` | `main.tsx` 经 `react-dom/client` 挂载 |
| 运行 | `react-router-dom` | `^7.18.3` → `7.18.3` | 浏览器历史路由、布局、守卫、导航和查询参数 |
| 运行 | `antd` | `^6.6.2` → `6.6.2` | 布局、表单、表格、树、弹窗、抽屉、进度、反馈和主题 |
| 运行 | `@ant-design/icons` | `^6.3.4` → `6.3.4` | 品牌、导航、条目图标和操作图标 |
| 运行 | `react-markdown` | `^10.1.0` → `10.1.0` | 采集与编辑器的 Markdown 预览，使用默认渲染 |
| 开发 | `@types/node` | `^24.13.3` → `24.13.3` | Vite 配置的 `node:url` 和 `process` 类型 |
| 开发 | `@types/react` | `^19.2.18` → `19.2.18` | React 和 JSX 类型 |
| 开发 | `@types/react-dom` | `^19.2.4` → `19.2.5` | React DOM 客户端类型 |
| 开发 | `@vitejs/plugin-react` | `^6.1.0` → `6.1.1` | React 转换和开发期热更新 |
| 开发 | `typescript` | `~6.0.2` → `6.0.3` | `tsc --noEmit` 类型检查 |
| 开发 | `vite` | `^8.2.2` → `8.2.2` | 开发服务、环境加载、代理、打包和预览 |

pnpm 锁文件 v9 包含 201 条包版本声明和 141 条解析快照，覆盖传递依赖、对等依赖组合及跨平台可选二进制。主要传递链包括 Ant Design 图标 SVG、CSS-in-JS 和组件基础包，React Router DOM 下的 `react-router`，React Markdown 下的 `unified`、remark/rehype 和 `micromark`，以及 Vite 使用的 Rolldown、Oxc 相关包和 Lightning CSS。12 个直接依赖均有使用依据。项目未配置独立状态库、HTTP 客户端包、服务端数据缓存库、编辑器框架、Tailwind、lint 脚本或浏览器端测试工具。manifest 未固定 pnpm 版本，依赖漏洞库查询未纳入此次验证。 [manifest](../frontend/package.json) · [锁文件](../frontend/pnpm-lock.yaml)

| 文件和命令 | 职责 |
| --- | --- |
| `index.html`、`public/favicon.svg`、`.gitignore` | 中文入口、root 容器、站点图标及生成目录、缓存和本地配置的忽略规则。 |
| `vite.config.ts`、`tsconfig.json` | 设置 React 插件、路径别名、类型检查和可选的 `/api` 代理。开发服务监听 `127.0.0.1`，端口冲突时退出。 |
| `.env.development`、`.env.production` | 分别设为 `demo` 和 `payload`，API 默认前缀 `/api`。只有配置值恰好为 `demo` 才走体验。 |
| `API_PROXY_TARGET` | 开发代理目标，默认未启用。生产部署需同源转发 `/api/*`、提供静态资源，并将浏览器前端路由回退到 `index.html`。 |
| `dev`、`preview`、`typecheck`、`build` | 分别启动 Vite、预览产物、执行 `tsc --noEmit`、类型检查后执行 `vite build`。 |
| `test` | `node --test tests/*.test.mjs`。两份测试文件覆盖目录范围过滤、题型与题数、旧纯文本题目兼容。 |

[Vite 配置](../frontend/vite.config.ts) · [环境配置判断](../frontend/src/constants/environment.ts) · [目录测试](../frontend/tests/knowledge-location.test.mjs) · [题库测试](../frontend/tests/question-bank.test.mjs)

## 3. 源码结构、路由和数据流

| 源码位置 | 职责 |
| --- | --- |
| `main.tsx`、`App.tsx` | React 挂载，装配 BrowserRouter、Ant Design 样式/主题、SessionProvider。 |
| `router/` | `app-router.tsx` 有 8 个页面、2 个入口重定向和通配 404。`workspace-navigation.ts` 定义 3 个顶级模块和 6 个侧栏入口。登录页直接导入，7 个工作台页面懒加载。 |
| `layouts/`、`components/` | AuthLayout、MainLayout、共用 Brand 和 PageHeading。MainLayout 管理账号退出、上传任务和移动导航。 |
| `pages/` | Login、Knowledge、QA、Collector、Articles、Questions、Records、Interview。页面业务和跳转另见页面清单。 |
| `features/knowledge/` | 知识条目类型、位置过滤、工作台数据 Hook、本地 IndexedDB 与远程知识库服务。 |
| `features/learning/`、`features/questions/` | 文章素材、结构化题库、旧题单归一化、题目列表与录音。 |
| `stores/`、`hooks/`、`types/` | 会话 Context、JSON 本地存储 Hook、用户 DTO。 |
| `services/`、`constants/`、`utils/` | Fetch 请求封装、Payload 认证、模式配置和 Blob 下载。 |
| `assets/styles/` | 全局 CSS、业务布局、焦点可见和 991/767/690px 断点样式。 |

访问工作台时先校验会话。未登录访问工作台会跳到 `/login` 并保存原位置，登录成功返回原位置或知识库首页。工作台按模块切换侧栏，小屏使用抽屉。面试深链归入模拟面试模块。实际侧栏为浅色、表格目录图标为青绿色，布局最小宽度 320px 且存在小屏规则。PRD 写的是深色侧栏、黄色目录和桌面最小宽度 1180px，另要求区分视频文件。用户头像使用姓名首字，Tooltip 展示姓名，界面没有用户名。 [路由](../frontend/src/router/app-router.tsx) · [导航](../frontend/src/router/workspace-navigation.ts) · [主布局](../frontend/src/layouts/MainLayout.tsx) · [全局 CSS](../frontend/src/assets/styles/global.css) · [PRD §5.1、§7](PRD.md)

| 状态 | 数据路径 |
| --- | --- |
| 会话 | SessionProvider 是唯一全局业务 Context。Payload 模式启动时读 `users/me`，依赖同源 Cookie，用户 DTO 留在内存。启动请求支持 AbortController 和手动重试。体验模式读 `sessionStorage` 进入标记。 |
| 知识数据 | 各消费者各自调用 `useWorkspaceData`。体验使用 IndexedDB，写入后通过同窗口 `zhiyu-knowledge-change` 事件同步。Payload 模式逐页拉取知识库，`entries` 固定为空，创建后只更新当前 Hook 实例。 |
| URL 和页面状态 | `library`、`folder` 保存目录位置，`conversation` 选问答会话，`source` 供整理页初次预选，面试 `:id` 是题单 ID。表单、标签、弹窗与录音进度大多在内存。 |
| 本地持久化 | `useStoredState` 读取指定 localStorage key，以 JSON 解析，写入前再读最新值。无跨组件订阅、跨标签页实时同步或结构校验。音频和选项答案只在面试内存。 |
| HTTP | `api<T>` 使用原生 Fetch、`credentials: 'same-origin'`、`cache: 'no-store'`。JSON 请求和响应，支持 204，统一映射 400/401/403 和其他错误，非 JSON 成功返回视为配置错误。现有调用见对接文档 §2。 |

[会话状态](../frontend/src/stores/session-provider.tsx) · [本地存储 Hook](../frontend/src/hooks/use-stored-state.ts) · [知识数据 Hook](../frontend/src/features/knowledge/use-workspace-data.ts) · [Fetch 封装](../frontend/src/services/api.ts) · [知识接口](../frontend/src/features/knowledge/services/knowledge-api.ts)

## 4. Mock、静态数据与本地存储清单

| 来源 | 内容与模拟方式 |
| --- | --- |
| `services/auth.ts`、`stores/session-provider.tsx` | 固定体验身份 `demo` / 体验用户。`sessionStorage['zhiyu-demo-session']` 存进入标记。PRD 的体验口令未被独立前端校验。 |
| `features/knowledge/services/local-knowledge.ts` | 3 个库（AI 学习资料、后端工程、产品设计）、3 个目录、4 份带固定日期及正文的 Markdown 文件。IndexedDB `zhiyu-demo` v1 → `workspace` store → `knowledge` 键，首次读取回退种子，创建和上传在事务中写入。 |
| `pages/Knowledge/index.tsx`、`layouts/MainLayout.tsx` | 上传拦截 Ant Upload 自动 HTTP，实际 File 存入 IndexedDB。下载使用 File 或样例正文生成 Blob。任务抽屉倒序显示含 File 的条目，状态统一“已保存”。 |
| `pages/QA/index.tsx` | 在选中库的 `sampleText` 文件中按名称匹配，`RAG/检索` 特判 `practice`。回复取第二段，引用为来源名，另有固定无匹配文案。会话初始为空，写入 `localStorage['zhiyu-demo-qa-conversations']`。真实上传文件正文不参与匹配。 |
| `features/learning/sample-articles.ts`、`pages/Collector/index.tsx` | 4 篇静态素材 `rag-practices`、`hybrid`、`langgraph`、`prompts`，来源均为“示例资料”。搜索按标题/正文子串匹配，卡片摘要取第二段。 |
| `pages/Articles/index.tsx` | 多篇素材用 Markdown 分隔线拼接，单篇沿用标题，多篇固定题名“学习资料整理”。草稿内存态，保存与删除使用 `localStorage['zhiyu-demo-articles']`，初始为空。 |
| `features/questions/question-bank.ts`、`pages/Questions/index.tsx` | 8 道简答和 8 道单选，每道单选 4 个选项，默认题单 `rag` 含 5 道简答。难度决定 0/2/4 起始偏移，多题型轮换。来源与背景影响显示和标题。题单读写 `localStorage['zhiyu-demo-question-sets']`，默认题单作回退。 |
| `pages/Interview/index.tsx`、`pages/Records/index.tsx` | 麦克风录音是真实浏览器功能，提交仅更新内存，交卷只保存 ID、标题、已答/总数和时间到 `localStorage['zhiyu-demo-interviews']`，初始为空。记录完成标签由题数推导。 |
| `router/workspace-navigation.ts`、`App.tsx`、各页面和测试 | 导航、主题、题型/来源/难度选项、表单默认值、反馈文案和测试夹具。 |

模拟业务由本地函数、浏览器持久化和数组转换直接执行。源代码无 Mock Server、MSW、伪造 REST 响应、AI SDK 或任务轮询层。 [本地知识库](../frontend/src/features/knowledge/services/local-knowledge.ts) · [文章样例](../frontend/src/features/learning/sample-articles.ts) · [题库](../frontend/src/features/questions/question-bank.ts) · [问答逻辑](../frontend/src/pages/QA/index.tsx) · [录音 Hook](../frontend/src/features/questions/use-audio-recorder.ts)

## 5. 重复、低使用率代码与问题

| 优先级 | 发现 | 影响 |
| --- | --- | --- |
| P0 | 归档与独立前端使用不同的 Payload 登录入口。会话只在启动、手动重试和登录时恢复。 | 首期需核验登录、刷新、退出和双账号隔离。会话过期时知识库 401 只呈现加载失败，内存会话与路由守卫可能仍显示已登录。 [认证](../frontend/src/services/auth.ts) · [会话](../frontend/src/stores/session-provider.tsx) |
| P0 | Payload 模式的知识库只有列表和创建。目录/上传受体验开关限制。 | 文件目录、库编辑/删除、真实文件属性和处理进度未闭环。 [知识库](../frontend/src/pages/Knowledge/index.tsx) |
| P1 | 知识库到问答只跳固定路径。对话允许切库，持久化只保留会话级最新 `libraryId`。 | 上游选中的文件夹/库未传递，旧轮次范围无法追溯，引用无法打开原文。 [知识库](../frontend/src/pages/Knowledge/index.tsx) · [问答](../frontend/src/pages/QA/index.tsx) |
| P1 | 当前体验上传未校验文件类型，树只递归目录。 | 正式上传按支持类型校验，包括 PDF、Word、PPT、TXT、Markdown 和视频等。业务层仅限制文件类型，未设大小、数量或总容量限制。任务“已保存”仅为本地事务结果。接入真实目录树时需校验父目录关系。 [知识库](../frontend/src/pages/Knowledge/index.tsx) · [本地存储](../frontend/src/features/knowledge/services/local-knowledge.ts) |
| P2 | 文章 `source` 只在挂载时初始化。无效 ID 时生成按钮可点但无结果。删除成功只刷新列表，编辑弹窗关闭即丢失未保存修改。 | 需处理预选、生成失败、删除成功、刷新恢复与自动保存。当前缺独立编辑页和排版工具。 [文章](../frontend/src/pages/Articles/index.tsx) |
| P3 | 面试以题单 ID 标识临时练习，记录缺题单关联及逐题答案，空题数组仍访问 `question.type`。 | 无法续练或在记录中回放。损坏的旧缓存或未来 API 空数组可能导致页面异常。 [面试](../frontend/src/pages/Interview/index.tsx) |
| P3 | `MediaRecorder.onerror` 只设置错误。 | 若浏览器异常后未触发 `onstop`，忙碌状态可能滞留。需浏览器复现确认。 [录音 Hook](../frontend/src/features/questions/use-audio-recorder.ts) |
| 工程 | 采集和整理重复部分 Markdown 预览/弹窗结构，服务待接入提示多处重复，菜单、路由与跳转路径分别维护。 | Brand、PageHeading、QuestionList、download、useStoredState 已复用。扫描未发现完全重复的独立组件文件或无引用业务模块。 [组件](../frontend/src/components) · [题目列表](../frontend/src/features/questions/components/question-list.tsx) |
| 工程 | 部分生产页仍初始化体验存储和渲染没有可达入口的弹窗。路由无页面级错误边界，体验会话直接读写 `sessionStorage`。 | 生产分包包含部分样例模块，存储受限或异常数据时缺统一恢复路径。 [文章](../frontend/src/pages/Articles/index.tsx) · [题单](../frontend/src/pages/Records/index.tsx) · [路由](../frontend/src/router/app-router.tsx) |
| 工程 | 两种模式均出现共享分包约 507 KB 的 Vite 提示，gzip 约 169 KB。现有 3 项测试覆盖纯函数。 | 首屏已按路由拆分，仍需评估加载体积，并补齐认证、页面操作与失败恢复验收。 [入口](../frontend/package.json) · [测试目录](../frontend/tests) |

## 6. 验证与待确认事项

用现有依赖和 Node 26.3.1 执行 `node --test tests/*.test.mjs`，3 项通过。`tsc --noEmit`、Payload 和体验模式 Vite 构建均通过。页面行为以源码为依据，真实 Payload、麦克风和多用户流程尚未端到端验证。

1. 核实目标环境的账号 API 地址、Cookie 配置和刷新后的会话恢复，验证双账号的数据隔离。
2. 确认文件夹和文件的管理操作，以及整理结果是否直接进入知识库。
3. 确认问答范围是否允许在同一对话切换、引用需要精确到何处，以及独立编辑页、自动保存和版本回滚的交付范围。
4. 确认出题来源与题型、题单保存方式、续练和录音保留规则。评分和分析按 PRD §10 属于 P3。

[页面清单](page-inventory.md) · [前后端对接](frontend-backend-mapping.md) · [PRD](PRD.md)
