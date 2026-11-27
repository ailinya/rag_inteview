# 知屿页面与业务清单

独立 Vite 前端有 8 个页面，其中登录与注册共用页面，7 个工作台页面须经过登录守卫。PRD 将文章编辑定义为独立页面，当前实现位于整理页弹窗。体验模式和 Payload 模式的各项能力以下表为准。 [路由源码](../frontend/src/router/app-router.tsx) · [导航源码](../frontend/src/router/workspace-navigation.ts) · [PRD](PRD.md)

## 1. 当前路由

| 路由 | 页面或行为 | 入口 |
| --- | --- | --- |
| `/`、`/workspace` | 重定向到 `/workspace/knowledge` | 首页，工作台索引 |
| `/login` | 登录 / 注册 / 进入本地体验 | 登录守卫。登录成功恢复原位置 |
| `/workspace/knowledge` | 知识库 | 资料库默认入口，支持 `?library=…&folder=…` |
| `/workspace/qa` | 智能问答 | 资料库侧栏、知识库提示链接，使用 `?conversation=…` |
| `/workspace/collect` | 资料采集 | 资料采集默认入口 |
| `/workspace/articles` | 整理与所有文章 | 资料采集侧栏。采集卡片可带 `?source=…` |
| `/workspace/questions` | AI 出题 | 模拟面试默认入口 |
| `/workspace/records` | 题单与记录 | 模拟面试侧栏。面试退出或交卷返回 |
| `/workspace/interview/:id` | 单题模拟面试 | AI 出题或已保存题单，当前 `id` 为题单 ID |
| `*` | 前端 404 | 未注册路径，提供返回工作台入口 |

`/workspace` 下采用共享 MainLayout，登录采用 AuthLayout，路由守卫与代码分包共用加载画面。无题单或生产模式直接打开面试路由时，页面内部另有“题单不可用”状态。通配 404 和题单不可用均是界面状态，HTTP 状态由部署路由决定。 [路由源码](../frontend/src/router/app-router.tsx) · [面试页](../frontend/src/pages/Interview/index.tsx)

## 2. 页面、子视图和差距

| 页面或子视图 | 功能与展示数据 | 用户可做的事 | 当前实现与 PRD 缺口 | 后端支持 |
| --- | --- | --- | --- | --- |
| **登录与注册** | 登录表单显示用户名、密码。注册增加姓名。体验仅显示进入按钮。 | 切换登录/注册、提交、连接失败时重试。 | 正式账号由后端管理。现有生产前端依次调用注册（如适用）、登录与会话恢复接口，由后端校验账号。归档身份恢复问题仍需在目标环境验证。体验按钮使用固定身份。 [PRD §3、§6.1](PRD.md) · [LoginPage](../frontend/src/pages/Login/index.tsx) | **需要**。用户名认证、Cookie、当前用户和拒绝访问规则。 |
| **工作台账号与导航** | 三个模块、侧栏、首字头像、姓名 Tooltip、任务 Badge。 | 切换模块和页面、打开移动侧栏和任务抽屉、退出。 | 两模式有导航和退出，生产退出调用 Payload。缺用户名展示，侧栏和尺寸与 PRD 样式存在差异。 [PRD §3.2、§4、§7](PRD.md) · [MainLayout](../frontend/src/layouts/MainLayout.tsx) | **部分需要**。导航和首字头像前端处理，账号和退出依赖服务端。 |
| **上传任务抽屉** | 文件名、任务数、状态。 | 从顶栏打开、查看、关闭。 | 体验从本地上传文件推导任务，状态固定“已保存”。生产提示待接入。PRD 要求等待、索引中、成功、失败及进度。 [PRD §5.1.3](PRD.md) · [MainLayout](../frontend/src/layouts/MainLayout.tsx) | **需要**。上传、索引任务列表/进度、失败重试。 |
| **知识库** | 库名/描述、目录树、面包屑、名称、类型、更新时间、下载操作、空态。 | 切库、展开、进目录、新建库、在当前目录搜索、按时间排序、分页、跳问答。体验可新建文件夹、上传和下载，上传入口未限制格式。 | 生产只调用列表/创建知识库，目录数据为空。树缺文件叶子。表格缺文件真实类型、来源、上传时间、处理状态、大小。缺库编辑/删除、文件打开，目录和文件更多操作待定。 [PRD §5.1、§10 P0/P1](PRD.md) · [KnowledgePage](../frontend/src/pages/Knowledge/index.tsx) | **需要**。账号隔离、目录与文件、存储、预览/下载、解析及索引。目标上传覆盖 PDF、Word、PPT、TXT、Markdown 和受支持的视频格式。 |
| **智能问答** | 库选择器、历史会话、问题与回答、引用文档名、响应片段。 | 切库、新建和切换会话、提问，窄屏打开历史抽屉。 | 体验对样例 Markdown 做关键词查找，引用只有纯文本，范围仅到库，没有文件/目录级筛选。生产只有占位。真实上传的文件正文不参与样例匹配。缺 RAG、消息持久化、引用定位与跳转。 [PRD §5.2](PRD.md) · [QaPage](../frontend/src/pages/QA/index.tsx) | **需要**。范围授权、历史、检索、生成、来源定位。 |
| **资料采集** | 搜索框、来源、标题、摘要、正文预览、空态。 | 搜索、预览、点击单篇“整理”。 | 体验只筛 4 篇静态文章。生产占位。缺 URL、关键词与自然语言目标的真实采集，缺候选状态、发布时间、标签、收藏、原文链接与服务端持久化。 [PRD §5.3](PRD.md) · [CollectorPage](../frontend/src/pages/Collector/index.tsx) | **需要**。网页采集、清洗、摘要、标签、收藏与进度。 |
| **开始整理** | 素材多选、生成入口、生成稿。 | 接收采集页预选。勾选一篇/多篇，生成草稿。 | 体验仅拼接样例全文。生产占位。缺配置标题、整理要求、写作重点和输出结构，以及摘要、章节、要点、可追溯引用的真实生成。 [PRD §5.4](PRD.md) · [ArticlesPage](../frontend/src/pages/Articles/index.tsx) | **需要**。已采集素材、整理任务、生成稿和引用。 |
| **所有文章** | 已保存文章名、素材、行选择状态、空表。 | 搜索标题、单选/表头全选、打开、单删、删除所选和删除全部。 | 体验有危险样式和确认，实际更新浏览器列表。全选基于当前表格数据/分页，跨分页、筛选与删除全部的口径需定。删除成功缺明确反馈。生产占位。 [PRD §5.6](PRD.md) · [ArticlesPage](../frontend/src/pages/Articles/index.tsx) | **需要**。按用户分页/搜索、批量/全部删除、操作结果。 |
| **Markdown 编辑器** | 编辑弹窗内有标题、Markdown 文本域、预览和下载。 | 编辑标题和正文、切预览、下载、手动保存或关闭。 | PRD 要求独立编辑页和富文本标题、加粗、斜体、删除线、引用、两类列表、链接、撤销重做、字数、自动保存、一键排版与返回管理。现有实现覆盖手工编辑、预览、标题、保存和下载。 [PRD §5.4–§5.5](PRD.md) · [ArticlesPage](../frontend/src/pages/Articles/index.tsx) | **部分需要**。编辑工具、预览、局部统计和本地下载可在前端完成。远程读写、自动保存和版本历史需后端。 |
| **AI 出题** | 来源类型/范围、背景、题型、数量、难度、预览。体验可选知识库、单篇资料、网页、视频。 | 输入/选范围、生成、看题、跳面试。当前生成即保存。 | 体验从静态题库抽题，单篇和视频用文本名称，URL 仅校验格式。没有文件夹/文件资源选择、自定义主题、独立岗位/重点/要求字段或真实生成。生产占位。 [PRD §5.7](PRD.md) · [QuestionsPage](../frontend/src/pages/Questions/index.tsx) | **需要**。选材、出题任务、题目/题单持久化和可用性校验。 |
| **已保存题单** | 题单名、来源名、题数、难度、题目与选项。 | 切题单/记录，预览题目，开始面试。 | 体验读本地题单和默认样例，可兼容旧字符串题。缺创建时间、可追溯源 ID 与已有面试续练。生产占位。 [PRD §5.9](PRD.md) · [RecordsPage](../frontend/src/pages/Records/index.tsx) | **需要**。题单列表/详情、关联来源与练习会话状态。 |
| **单题模拟面试** | 题干、题型、可选项、题号/总数、音频回放、已提交标志。 | 简答题开始/停止录音、回放、重录、提交。单选题选答案、提交。上一题、下一题、交卷/退出。 | 真录音通过浏览器获取。答案暂存内存，交卷只记录统计。提前交卷允许部分作答。缺音频上传、上传/转写/保存状态、刷新恢复及答案归档。生产直接显示题单不可用。 [PRD §5.8](PRD.md) · [InterviewPage](../frontend/src/pages/Interview/index.tsx) | **需要**。面试实例、答案、音频、转写、交卷。评分分析属 P3。 |
| **面试记录** | 标题、已答/总数、完成时间、完成或提前结束。 | 浏览交卷记录。可回题单标签切换。 | 体验只读本地摘要。生产占位。缺记录详情、逐题回答、音频、转写、评分分析，也缺从记录继续未完成面试的入口。 [PRD §6.3、§10 P3](PRD.md) · [RecordsPage](../frontend/src/pages/Records/index.tsx) | **需要**。记录列表/详情、题单关系、报告及其异步状态。 |
| **加载、空态、错误和 404** | 路由加载、账号连接错误、知识库失败/重试、部分页面无数据或功能占位、未知路径提示。 | 重试、返回工作台、返回题单。 | 当前错误依页面处理。异步进度和重试、权限失效、缺失/删除关联的反馈待统一。 [PRD §7.2、§8.2](PRD.md) · [AppRouter](../frontend/src/router/app-router.tsx) | **部分需要**。路由空态由前端处理，后端应提供明确的权限、缺失、验证和任务失败状态。 |

## 3. 现有业务交接点

| 流程 | 当前交互及流转 | 尚缺的业务交接 |
| --- | --- | --- |
| 登录 → 工作台 | 入口参数 `state.from` 由路由守卫保存。正式登录通过接口校验数据库账号，`users/me` 成功后进入工作台。体验更新固定身份。 | Cookie 在生产部署的写入/恢复、账号信息与所有权隔离。 |
| 上传 → 任务 → 问答 | 上传文件写入 IndexedDB 并更新任务抽屉。知识库链接进入问答，但未携带当前库或文件夹。问答独立选库并匹配内置正文。 | 文件解析/切片/索引，取得可检索状态，范围带入，引用跳回对应原文。 |
| 采集 → 整理 → 编辑 → 管理 | 卡片携带 `source` 预选一篇，用户可多选，生成打开编辑弹窗，保存后切换“所有文章”。 | 保存采集结果、AI 整理、独立编辑、自动保存、引用和可能的入库。当前可下载 Markdown。入库只可由用户另行上传。 |
| 出题 → 题单 → 面试 → 记录 | 生成写本地题单，出题页和题单页均可带题单 ID 进入面试。交卷存摘要后返回记录页路由，该页初始展示“题单”标签。 | 稳定题目 ID、独立的面试实例、续练和逐题上传/转写。记录进入详情和报告。 |

[工程分析](frontend-analysis.md) · [前后端对接](frontend-backend-mapping.md)

## 4. 功能模块与用户角色

| 模块 | 业务能力 | 主要对象 |
| --- | --- | --- |
| 账号与工作台 | 注册、登录、恢复会话、退出、模块导航、上传任务入口 | 应用用户、会话、任务 |
| 资料库 | 知识库、目录、文件、预览与下载、解析和索引、带引用的问答 | 知识库、目录、文件、索引版本、问答会话、消息、引用 |
| 资料采集 | 输入采集目标、浏览与收藏结果、多源整理、编辑和管理 Markdown | 采集批次、采集素材、整理任务、稿件、稿件版本 |
| 模拟面试 | 配置与生成题单、单题练习、录音上传与转写、历史和报告 | 题单、面试场次、题目快照、答案版本、转写、报告 |

| 角色 | 可做的事 | 权限边界 |
| --- | --- | --- |
| 未登录访客 | 访问登录页、注册、登录 | 工作台守卫跳转到登录，服务端业务接口要求已认证会话 |
| 普通用户 | 管理个人知识库、采集与整理、提问、生成题单、练习并查看记录 | 学生、知识工作者、求职者和研究者共用此角色。所有业务资源按用户归属授权 |
| 本地体验身份 | 访问体验工作台、在当前浏览器试用 | 固定体验身份依赖浏览器会话标记，IndexedDB 和 localStorage 内容归当前浏览器，退出仅清除体验会话标记 |
| 归档 Payload 管理员 | 登录归档项目的 Payload Admin | 使用独立 Admins 认证集合。应用用户无法进入该后台 |
| 目标运维管理员 | 由部署侧授予权限，管理系统运维能力 | 独立 Vite 应用当前无管理页面。个人资料接口仍按所有权校验 |

[会话状态](../frontend/src/stores/session-provider.tsx) · [归档 Users](../backend/figma-make/src/collections/Users.ts) · [PRD](PRD.md) · [技术架构](technical-architecture.md)

## 5. 组件与界面状态

| 页面或界面 | 组件与状态 | 触发和反馈 |
| --- | --- | --- |
| 应用入口 | `App`、`BrowserRouter`、`SessionProvider`、Ant Design 全局配置、`AppRouter`、`RequireSession`、`LoginRoute`、`LoadingScreen` | 启动恢复会话。守卫通过后渲染工作台，路由懒加载期间显示加载状态 |
| 登录 | `AuthLayout`、`Brand`、`LoginPage`、`Segmented`、`Form`、`Input.Password`、`Alert` | 模式切换清除表单错误。提交时禁用表单，连接失败可重试会话 |
| 工作台 | `MainLayout`、`Brand`、`Menu`、`Outlet`、`Avatar`、`Tooltip`、`Badge`、菜单和上传任务两个 `Drawer` | 大屏侧栏、窄屏抽屉。任务入口全局可用。退出失败保留会话并提示 |
| 知识库 | `KnowledgePage`、`folderNodes`、`useWorkspaceData`、`Tree`、`Breadcrumb`、`Table`、`Upload`、新建库/目录 `Modal` | 文件夹或面包屑更新 URL。表格在当前目录按名称过滤，默认按更新时间倒序，每页 10 条。区分加载、无数据、无匹配及加载失败 |
| 智能问答 | `QaPage`、`QaWorkspace`、`ConversationList`、`ConversationPanel`、历史 `Drawer`、范围 `Select`、问题输入 | 新对话进入 `conversation=new`，首问保存后替换为会话 ID。历史以首问为标题，最近活动排前。按钮或回车提交 |
| 资料采集 | `CollectorPage`、`Input.Search`、素材 `Card`、预览 `Modal`、`ReactMarkdown` | 提交关键词后按标题和正文过滤。预览 Markdown，整理按钮传素材 ID |
| 整理与编辑 | `ArticlesPage`、`Segmented`、`Checkbox.Group`、文章 `Table`、编辑与删除确认 `Modal`、`ReactMarkdown` | 素材不足时生成按钮禁用。手动保存后关闭编辑器并切到文章列表。删除全部基于当前本地全量文章，独立于搜索 |
| AI 出题 | `QuestionsPage`、`useWorkspaceData`、`Form`、`Select`、`Checkbox.Group`、`InputNumber`、`Segmented`、共享 `QuestionList` | 切换来源类型时清空资料范围。生成并保存后展示题单预览及开始面试入口 |
| 题单与记录 | `RecordsPage`、`Segmented`、题单/记录 `Card`、预览 `Modal`、共享 `QuestionList` | 切换题单和记录，题单可打开预览。记录显示已答、总数和交卷时间 |
| 模拟面试 | `InterviewPage`、`InterviewSession`、`useAudioRecorder`、`Progress`、`Radio.Group`、原生 `audio`、退出与交卷 `Modal`、`Result` | 录音分权限申请、录制、结束处理中和试听，录制相关操作期间禁用换题。未提交当题时不可下一题，可直接提前交卷 |
| 共享交互 | `PageHeading`、Ant Design 的 `message`、`Alert`、`Empty`、`Result`、`useStoredState`、`download` | 统一标题区，按页面呈现提示、空态与通知。体验数据和下载分别由浏览器存储和 Blob 支持 |

[应用入口](../frontend/src/main.tsx) · [路由](../frontend/src/router/app-router.tsx) · [页面源码](../frontend/src/pages) · [组件源码](../frontend/src/components) · [录音 Hook](../frontend/src/features/questions/use-audio-recorder.ts)

## 6. 数据与 API 对照

| 页面或界面 | 后端最小数据 | 目标接口入口 |
| --- | --- | --- |
| 登录、注册、工作台身份 | 用户 ID、用户名、姓名、角色、会话状态 | `POST /api/auth/register`、`POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/refresh`、`POST /api/auth/logout` |
| 上传任务抽屉 | 文件摘要、任务 ID、状态、阶段、进度、失败原因、是否可重试 | `GET /api/tasks?type=file-index`、`GET /api/tasks/{taskId}`、`POST /api/tasks/{taskId}/retry` |
| 知识库 | 库名和描述、父子目录及面包屑、文件名和格式、来源、大小、上传时间、索引状态、预览定位能力 | `/api/knowledge-bases`、库下 `/entries`、`/folders`、`/files`，以及 `/api/files/{fileId}` 和 `/content` |
| 智能问答 | 库/目录/文件范围、会话标题和更新时间、消息、生成状态、引用片段和原文位置 | `/api/qa/conversations`、会话 `/messages`、`/api/qa/citations/{citationId}`、知识库资源接口 |
| 资料采集 | 批次进度、来源 URL、标题、摘要、正文、发布时间、标签、收藏状态 | `POST /api/collection-jobs`、`/api/collected-articles`、任务接口 |
| 整理、文章列表、Markdown 编辑 | 可选素材、生成配置、稿件标题和正文、摘要、引用、版本、更新时间、删除结果 | `POST /api/markdown-generation-jobs`、`/api/markdown-documents` 及其详情、更新和批量删除 |
| AI 出题与已保存题单 | 资源范围、出题配置、题单标题、来源、难度、题目总数、稳定的题目和选项 ID、创建时间 | `POST /api/question-generation-jobs`、`/api/question-sets`、任务接口 |
| 模拟面试 | 独立场次 ID、题目快照、当前题、答案版本、音频及转写状态、已答和总数 | `/api/interview-sessions`、场次详情、`/answers/{questionId}`、`/complete`、任务接口 |
| 面试记录和报告 | 场次、续练位置、已答、开始和交卷时间、逐题转写、回放授权、评分和反馈 | `GET /api/interview-sessions`、场次详情、`/answers/{questionId}/audio`、`/report` |
| 导航、加载、未知路径 | 路由和导航配置由前端提供。缺失和不可见资源由对应详情接口提供状态 | 通配 404 无专用接口 |

[接口契约](api-design.md) · [数据模型](database-design.md)

## 7. 跨页流程与关键规则

1. **账号进入工作台。** 打开受保护深链 → 保存原位置并跳转登录 → 恢复当前用户 → 回到原路由，默认知识库。注册表单用户名为 3–40 位字母、数字、下划线或连字符，姓名最多 40 字，密码为 8–128 位。目标服务端须独立校验并写入所有者。
2. **上传至问答。** 选库和目录 → 上传 → 任务抽屉查看解析和索引进度 → 可用后从库、含子目录的目录或单文件提问 → 通过引用回到原文页码、章节或时间段。现有跳转只进入问答路由。目标应携带范围，文件类型以 API 白名单为准，当前资料未定义业务层大小、数量、总容量或同名限制。
3. **采集至文章。** 采集输入 URL、关键词或目标 → 查看、预览、收藏素材 → 带素材 ID 进入整理 → 多选及填写要求 → 生成稿件 → 打开编辑 → 保存并回文章列表。删除单篇、所选或全部均经确认。Markdown 先可下载，直接入库作为待确认能力。
4. **出题至面试。** 库、目录、文件或自定义主题 → 设题型、难度和题量 → 生成题单 → 在出题页或题单页开始 → 建立独立场次 → 简答录音或单选作答 → 提交回答后下一题 → 交卷进入历史。现有题量 1–8，同选两类至少 2，默认 5 道进阶简答。目标可在转写期间继续答题并支持提前交卷，报告记录未答或转写失败。
5. **恢复与定位。** 当前资料深链使用 `library`、`folder`，问答使用 `conversation`，整理预选使用 `source`。无指定库时回落到首库，有效目录优先决定所属库。目标详情路由建议使用 `/workspace/articles/:documentId`、`/workspace/knowledge/files/:fileId` 和 `/workspace/records/:sessionId`，分别用于稿件编辑、资料预览和面试记录。目标 `/workspace/interview/:id` 中的 ID 对应场次，现有题单链接应先创建场次再导航。这些详情 URL 属于设计草案。
6. **资源状态与权限。** 读写、筛选、引用、文件播放和任务重试均校验当前用户归属。服务端返回可识别的无资源、状态冲突或失败原因。加载、失败、空结果和无权限需要在对接时分别呈现。PRD 的 1180px 桌面规格与独立前端的窄屏适配同时存在。

[PRD](PRD.md) · [技术架构](technical-architecture.md) · [全局样式](../frontend/src/assets/styles/global.css)

## 8. 归档界面与核对范围

Figma Make 的 Next.js 应用保留 `/`（按会话分流）、`/login`、`/workspace` 及 Payload `/admin`。工作台内部通过组件状态切换知识库、问答、采集、整理、出题和记录，面试是工作台内视图。独立 Vite 应用的路由、组件和数据调用以 §1–§7 为准。当前清单源自文档和源码静态核对，Payload 线上会话和目标 FastAPI 联调仍需目标环境验证。 [归档路由](<../backend/figma-make/src/app/(frontend)>) · [归档工作台](<../backend/figma-make/src/app/(frontend)/workspace/WorkspaceClient.tsx>) · [前端工程分析](frontend-analysis.md)

