# 知屿前后端对接需求

## 1. 页面对接索引

`现有` 表示独立前端已经编写 HTTP 调用，运行可用性待联调。`拟议` 表示根据源码和 PRD 提出的接口契约，供评审。路径统一使用 `/api` 同源前缀，正文以默认配置列示。独立编辑页、记录详情、资料预览和续练的具体前端 URL 待定。 [页面现状](page-inventory.md) · [PRD §3、§5、§6、§8、§10](PRD.md)

| 页面或子视图 | 功能、所需数据与用户操作 | 接口覆盖 | 文件上传 | AI / 异步 |
| --- | --- | --- | --- | --- |
| `/login` 登录 / 注册 | 通过 API 登录后端数据库中的账号。提交用户名和密码，注册加姓名，可恢复会话和重试 | §2 认证 | 无 | 无后台任务 |
| 工作台账号与导航 | 姓名、用户名、头像。查看身份、退出和导航 | §2 当前用户、退出。导航前端处理 | 无 | 无 |
| 工作台上传任务抽屉 | 文件名、任务状态、进度、失败原因。查看、重试 | §3 文件、§8 任务 | 上传由知识库发起 | 解析、切片、索引 |
| `/workspace/knowledge` 知识库 | 库和目录树、文件属性、处理状态。切库、搜索、管理、上传、下载 | §2 现有库列表/创建，§3 扩展 | 有，PDF、Word、PPT、TXT、Markdown 和视频等 | 上传后异步解析与索引 |
| `/workspace/qa` 智能问答 | 范围、历史、问题、回答、引用。新建、切历史、提问、打开来源 | §4 会话、消息、引用。§3 资源 | 无 | RAG，异步或流式 |
| `/workspace/collect` 采集 | 输入 URL、关键词或目标。查看候选标题、摘要、标签、时间、来源。预览、收藏、带入整理 | §5 采集任务、素材、收藏 | 无，输入 URL/文本 | 搜索抓取、清洗、摘要与标签 |
| `/workspace/articles` 开始整理 | 勾选素材、输入标题/要求/重点/结构、打开生成稿 | §5 素材和整理任务 | 无，传素材 ID | AI 生成 Markdown |
| `/workspace/articles` 所有文章 | 看文章与来源、搜索、多选、打开、删除 | §5 文章列表、详情、删除 | 无 | 常规操作同步 |
| Markdown 编辑弹窗 / PRD 独立页 | 读写标题/正文/引用/版本。格式编辑、预览、手动/自动保存、下载、返回 | §5 文章详情、更新、版本。预览和下载本地处理 | 无 | 保存为普通请求。一键排版默认可在前端完成，AI 润色另议 |
| `/workspace/questions` AI 出题 | 查可用范围。提交来源、题型、数量、难度、岗位/重点/要求。预览、保存、开始 | §3 资源、§6 生成和题单 | 无，引用已入库资源或提交文本/URL | AI 出题任务 |
| `/workspace/records` 已保存题单 | 名称、源库、题数、时间、难度和题目。预览、开始或继续 | §6 题单、面试实例 | 无 | 查询与建会话同步 |
| `/workspace/interview/:id` 单题模拟面试 | 题号、题目、已答、录音/转写状态。录音、单选、提交、导航、退出、交卷 | §6 实例、逐题答案、交卷。§8 任务 | 有，简答题录音 | 音频上传、转写与可选评分 |
| `/workspace/records` 面试记录 / 详情 | 开始和结束时间、已答、完成状态、逐题转写、分析。浏览、回放、续练入口 | §6 面试列表、详情、音频与报告 | 无 | P3 评分与分析 |
| `/`、`/workspace`、`*` | 重定向、未知路径、缺失题单状态 | 重定向、通配 404 无专用 API。无权限或缺失题单由 §6 状态反馈 | 无 | 无 |

## 2. 现有 Payload 调用

| 状态 | 方法与路径 | 请求 | 前端使用的响应与行为 |
| --- | --- | --- | --- |
| 现有 | `POST /api/users` | JSON `{username,password,name}`，用户名和姓名裁剪 | 后端将注册账号存入数据库，成功后前端调用登录。若登录或会话恢复失败，账号创建可能已经成功。 |
| 现有 | `POST /api/users/login` | JSON `{username,password}` | 后端校验数据库中的用户名和密码。前端通过同源会话调用 `users/me`。实际 Cookie 及属性由服务端提供，待联调验证。 |
| 现有 | `GET /api/users/me` | 同源会话 Cookie | `{user:{id,name,username,collection?}}` 或空用户，401/403 按无会话处理。前端仅接受 `users` 或无 `collection` 字段的用户对象。 |
| 现有 | `POST /api/users/logout` | 同源会话 Cookie，无请求体 | JSON 或 204，成功后清除客户端用户状态。服务端清理 Cookie。 |
| 现有 | `GET /api/knowledge-bases` | `depth=0&limit=100&sort=createdAt&page=1…` | `{docs:[{id,name,description?}],hasNextPage}`，循环直到无下一页，ID 转为字符串。响应可含 Payload 其他字段。 |
| 现有 | `POST /api/knowledge-bases` | JSON `{name}` | `{doc:{id,name,description?}}`，当前列表追加新库并导航到该库。 |

正式账号存储在后端数据库，前端调用认证 API，Cookie 使用 HTTP-only，保持 PRD 的 Payload 认证方式。独立前端与归档 `/api/app-auth/*` 的契约不同。选定后端后，通过注册、登录、刷新、`me`、退出和双账号访问隔离验收，服务端从已认证用户写入 owner。PRD 要求的头像可先沿用姓名首字。若需要头像图片，再扩展 `me` 用户 DTO。个人资料编辑若纳入范围，可评审 `PATCH /api/users/{userId}`，仅允许当前用户可编辑字段，返回更新用户摘要。 [前端认证](../frontend/src/services/auth.ts) · [HTTP 封装](../frontend/src/services/api.ts) · [知识库服务](../frontend/src/features/knowledge/services/knowledge-api.ts) · [归档用户模型](../backend/figma-make/src/collections/Users.ts) · [归档知识库模型](../backend/figma-make/src/collections/KnowledgeBases.ts)

## 3. 知识库、目录、文件与上传

使用已有 `KnowledgeBase` 身份。拟议 `Folder` 提供 `id,libraryId,parentId,name,createdAt,updatedAt`。`FileSummary` 提供 `id,libraryId,folderId,name,mediaKind,mimeType,sizeBytes,source,uploadedAt,updatedAt,indexStatus`。根目录用 `null`，文件存储位置和下载授权由服务端管理。`source` 至少能区分上传与整理导入（后者以入库规则确认为前提）。

| 拟议方法与路径 | 参数 | 成功响应 / 主要行为 |
| --- | --- | --- |
| `GET /api/knowledge-bases/{libraryId}` | 路径 `libraryId`，可选 `depth=0` | `KnowledgeBase` 详情，如复用 Payload 原生响应则维持其文档形状。 |
| `PATCH /api/knowledge-bases/{libraryId}` | `{name?,description?}` | 更新后的库（Payload 可沿用 `{doc}`）。拒绝客户端写 owner。 |
| `DELETE /api/knowledge-bases/{libraryId}` | 路径 `libraryId` | 204。有子资源时可返回 409，级联与索引清理规则待定。 |
| `GET /api/knowledge-bases/{libraryId}/entries` | `parentId?`，根目录默认。`q?,sort?,page?,pageSize?`。`kind?` 可用于选范围 | `Page<{kind:'folder',folder:Folder} / {kind:'file',file:FileSummary}>`。树按目录展开加载，表格按当前目录查询，文件叶子可用同数据。 |
| `POST /api/knowledge-bases/{libraryId}/folders` | `{name,parentId}` | 201 `Folder`。验证父目录与库和所属用户一致。 |
| `PATCH /api/folders/{folderId}` / `DELETE /api/folders/{folderId}` | 更新 `{name?,parentId?}`。删除无正文 | `Folder` / 204。重命名、移动、非空删除属于待确认的更多操作。 |
| `POST /api/knowledge-bases/{libraryId}/files` | `multipart/form-data`，`file`、可选 `folderId`。每文件单独请求，支持 `Idempotency-Key` | 202 `{file:FileSummary,task:Task}`。多选由前端逐文件跟踪传输，服务端从入库后推进解析、切片和索引。 |
| `GET /api/files/{fileId}` | 路径 `fileId` | `FileSummary` 加预览能力，如原文可用性、可定位页码或时间码。 |
| `GET /api/files/{fileId}/content` | `disposition=inline/download`，按媒体可用 Range | 已授权的文件字节流或短时授权地址跳转。引用由 §4 解析到对应文档位置。 |
| `PATCH /api/files/{fileId}` / `DELETE /api/files/{fileId}` | 更新 `{name?,folderId?}`。删除无正文 | `FileSummary` / 204。文件更多操作、索引撤回及历史引用空态待确认。 |
| `GET /api/tasks?type=file-index` | `status?,libraryId?,page?,pageSize?` | `Page<Task>`，可带文件摘要供抽屉显示。重试用 §8。 |

知识库上传的业务校验仅针对文件类型。支持 PDF、Word、PPT、TXT、Markdown 和视频等。业务层没有文件大小、数量、总容量或同名限制。服务端验证所选目录属于该库，并按用户鉴权下载、预览与索引查询。 [PRD §5.1](PRD.md) · [知识库页](../frontend/src/pages/Knowledge/index.tsx) · [上传抽屉](../frontend/src/layouts/MainLayout.tsx)

## 4. 智能问答、历史和引用

`Scope` 至少支持 `{kind:'library',libraryId}`、`{kind:'folder',libraryId,folderId}`、`{kind:'file',libraryId,fileId}`。`Conversation` 含 `id,title,scope,createdAt,updatedAt`。每个 `Message` 含 `id,conversationId,role,content,status,createdAt`，每轮保存实际检索范围。`Citation` 含 `id,fileId,fileName,excerpt,locator`，`locator` 可按格式表示页码、段落、章节或媒体时间码。

| 拟议方法与路径 | 参数 | 成功响应 |
| --- | --- | --- |
| `GET /api/qa/conversations` | `libraryId?,q?,page?,pageSize?` | `Page<Conversation>`，按最近活动展示历史。 |
| `POST /api/qa/conversations` | `{scope,title?}` | 201 `Conversation`。可在首问前创建。 |
| `GET /api/qa/conversations/{conversationId}/messages` | `before?,limit?` | `{items:Message[],nextCursor?}`，回答包含引用摘要、处理状态。 |
| `POST /api/qa/conversations/{conversationId}/messages` | `{question,scope?,clientMessageId}`，scope 覆盖策略待评审 | 202 `{userMessage,assistantMessage,task}`。选定后台任务或流式通道之后，前端用最终消息和引用恢复历史。 |
| `GET /api/qa/citations/{citationId}` | 路径 `citationId` | `Citation` 与原文导航所需的 `libraryId,folderId,fileId,locator`。源文件删除或失权时提供可识别的错误/失效状态。 |

后端检索范围需与用户、库、目录、文件及有效索引绑定。资料不足时返回可区分的证据不足状态，历史中保留问题与当时范围。流式若纳入首期，可在 §8 的查询基础上提供消息增量和完成事件。 [PRD §5.2](PRD.md) · [QaPage](../frontend/src/pages/QA/index.tsx)

## 5. 资料采集、文章整理和 Markdown 编辑

`CollectedArticle` 建议包含 `id,canonicalUrl,source,title,summary,bodyMarkdown?,publishedAt?,tags,isFavorite,collectedAt`。`MarkdownDocument` 建议包含 `id,title,bodyMarkdown,summary?,sourceArticleIds,citations,version,createdAt,updatedAt`。素材与稿件分别持久化以便追溯。

| 拟议方法与路径 | 参数 | 成功响应 |
| --- | --- | --- |
| `POST /api/collection-jobs` | `{inputType:'url' / 'keywords' / 'goal',input,limit?}`，可带幂等键 | 202 `{task:Task}`。任务的 `resultRef` 指向该批次，结果在素材列表查询。 |
| `GET /api/collected-articles` | `jobId?,q?,favorite?,tag?,page?,pageSize?` | `Page<CollectedArticle>` 列表摘要，正文按需读取。 |
| `GET /api/collected-articles/{articleId}` | 路径 `articleId` | `CollectedArticle` 含 `bodyMarkdown`、可用原文 URL 与来源。 |
| `PATCH /api/collected-articles/{articleId}` | `{isFavorite}` | 更新后的摘要和收藏状态。收藏与素材应按用户隔离。 |
| `POST /api/markdown-generation-jobs` | `{sourceArticleIds[],title?,instructions?,focus?,outline?}`，至少一个合法素材 ID | 202 `{task:Task}`。成功时 `resultRef.id` 指向 Markdown 稿件，稿件包含结构化摘要和引用。是否自动进列表待确认。 |
| `GET /api/markdown-documents` | `q?,page?,pageSize?,sort?` | `Page<MarkdownDocumentSummary>`，至少返回 ID、标题、素材摘要、更新时间与版本。 |
| `GET /api/markdown-documents/{documentId}` | 路径 `documentId` | `MarkdownDocument` 详情，供独立页或弹窗进入、刷新和恢复。 |
| `PATCH /api/markdown-documents/{documentId}` | `{title?,bodyMarkdown?,version}`，自动保存和手动保存共享接口 | `{id,title,version,updatedAt}` 等更新结果。过期版本返回 409，保留客户端改动以供处理。 |
| `DELETE /api/markdown-documents/{documentId}` | 路径 `documentId` | 204，刷新列表后明确反馈结果。 |
| `POST /api/markdown-documents/bulk-delete` | `{mode:'selected',ids[]}` 或 `{mode:'all'}`，当前账号范围内的明确确认 | `{deletedCount,failedIds[]}`。建议“删除全部”独立于搜索词，待产品确认。 |
| `GET /api/markdown-documents/{documentId}/versions` | `page?,pageSize?` | `Page<{version,updatedAt}>`，版本需求若纳入可再提供具体版本快照。 |
| `POST /api/markdown-documents/{documentId}/versions/{version}/restore` | `{expectedVersion}` | 新版本 `MarkdownDocument`，回滚建立新版本并保留历史。范围属于 PRD P2 待定。 |
| `POST /api/markdown-documents/{documentId}/publish-to-library` | `{libraryId,folderId?,version}` | 202 `{file:FileSummary,task:Task}`。这是产品核心链路的候选能力，待确认是否属于首期和是否自动覆盖旧文件。 |

Markdown 格式按钮、编辑撤销、预览、字数以及下载可由前端完成。异步整理重试以同一生成任务和目标文档为依据，避免因重复提交产生多份稿件。网页抓取服务仅对允许的公共来源发起，URL、重定向、响应大小与类型由服务端校验。 [PRD §5.3–§5.6、§10 P2](PRD.md) · [采集页](../frontend/src/pages/Collector/index.tsx) · [整理页](../frontend/src/pages/Articles/index.tsx)

## 6. AI 出题、题单、面试与记录

`QuestionSet` 建议包含 `id,title,sourceRef,sourceLabel,questionCount,difficulty,createdAt,savedAt?`。题目有稳定 `id,order,type,prompt,options?`，前端单选按选项 ID 提交。`InterviewSession` 应含独立 `sessionId,questionSetId,status,currentQuestionId,answeredCount,total,startedAt,completedAt?`。面试建立时需要保留所用题目及顺序，即使原题单后续调整也能恢复该次练习。当前路由 ID 是题单 ID，可先由题单页创建/恢复实例，再决定保留旧深链兼容方式。

| 拟议方法与路径 | 参数 | 成功响应 |
| --- | --- | --- |
| `POST /api/question-generation-jobs` | `{source,questionTypes[],count,difficulty,role?,focus?,instructions?,context?}`，`source` 为库/目录/文件引用或 `{type:'topic',text}`。文章、网页、视频按选定范围扩展 | 202 `{task:Task}`。完成引用服务端生成的题单。题型、难度枚举和最大题数待确认。 |
| `GET /api/question-sets` | `q?,difficulty?,libraryId?,page?,pageSize?` | `Page<QuestionSet>`，带可用续练摘要或关联 `sessionId`。 |
| `GET /api/question-sets/{questionSetId}` | 路径 `questionSetId` | `QuestionSet` 加 `questions[]`，包含题型/选项、来源。 |
| `PUT /api/question-sets/{questionSetId}/saved` | `{saved:true}` | `{id,savedAt}`。当产品确定生成后手动保存时使用。若生成即保存，生成任务直接返回已保存题单。 |
| `POST /api/interview-sessions` | `{questionSetId}`，重复提交带同一幂等键 | 201 `InterviewSession`，返回可导航的 `sessionId`。继续旧实例通过 `GET` 获取。 |
| `GET /api/interview-sessions/{sessionId}` | 路径 `sessionId` | 实例、题目快照、作答状态、可回放音频信息、转写与报告状态。 |
| `PATCH /api/interview-sessions/{sessionId}` | `{currentQuestionId}` 或 `{status:'abandoned'}` | 更新后的实例。是否允许中途退出保留进度或显式放弃由产品确定。 |
| `PUT /api/interview-sessions/{sessionId}/answers/{questionId}` | 录音 `multipart/form-data` 的 `audio`、`durationMs?`。单选 JSON `{selectedOptionId}`。可带幂等键并更新同一道题答案 | 录音 202 `{answerId,audioRef,status,task}`。单选 200 `{answerId,selectedOptionId,status:'saved'}`。重录上传完成后更新生效版本。 |
| `POST /api/interview-sessions/{sessionId}/complete` | 可选 `{allowPartial}`，按产品确认提前交卷 | `{sessionId,status,answeredCount,total,completedAt,analysisTask?}`，重复交卷返回同一记录结果。 |
| `GET /api/interview-sessions` | `status?,questionSetId?,page?,pageSize?`，用于历史/续练列表 | `Page<InterviewSession>`，附进度和报告摘要。 |
| `GET /api/interview-sessions/{sessionId}/answers/{questionId}/audio` | 两个路径 ID，可按媒体支持 Range | 授权音频或短时授权地址，受存储与保留策略约束。 |
| `GET /api/interview-sessions/{sessionId}/report` | 路径 `sessionId` | `{status,score?,feedback?,perQuestion[],task?}`。语音转写结果可从实例和答案状态恢复。评分与分析属于 P3。 |

浏览器负责麦克风权限、录制和本地试听，麦克风录制需要 HTTPS 或本地安全上下文，录音文件由前端上传。服务端记录音频 MIME、长度与状态。需确定单选是否保留、答完后是否等待转写才能下一题、录音格式和留存时间、退出与重录替换规则。 [PRD §5.7–§5.9、§10 P3](PRD.md) · [出题页](../frontend/src/pages/Questions/index.tsx) · [题单与记录页](../frontend/src/pages/Records/index.tsx) · [面试页](../frontend/src/pages/Interview/index.tsx)

## 7. 通用契约与对接边界

- 拟议列表采用 `Page<T> = {items:T[],page,pageSize,total,hasNextPage}`，现有 Payload 继续返回 `docs` 形状，由前端服务层归一。接口 DTO 中用稳定 ID，前端可统一为字符串，日期采用 ISO 8601。缺失关联提供空字段或可识别状态。
- 拟议错误包含 `{code,message,fieldErrors?,requestId?}`，状态包括 400/422 验证、401 会话失效、403 权限、404 不存在或不可见、409 版本或业务冲突、415 类型不支持、5xx 服务失败。当前 Fetch 封装力度较粗，对接时需要通过可显示的错误码支持恢复。文件字节流或流式请求需要与现有 JSON 解析约定协调。
- 所有用户数据、关系查询与任务按已登录用户执行访问控制。请求只提交业务关联 ID，库、文件、引用、答案和任务的归属由服务端确认，owner 由服务端写入。服务端处理密码、第三方凭据和受保护文件访问。
- 上传、生成、提问、录音提交、交卷和任务重试要支持重复请求恢复。拟议以客户端幂等键绑定同一用户及操作，前端可在请求失败后查询已存在的结果。覆盖写入使用版本检查，防止自动保存与其他编辑互相覆盖。

## 8. 异步任务与交付待确认事项

通用 `Task` 可包含 `id,type,status,stage,progress?,resourceRef?,resultRef?,error?,retryable,createdAt,updatedAt`。公共状态为 `queued/running/succeeded/failed`，具体阶段由任务类型区分。文件索引可呈现等待、解析、切片、建立索引、处理完成/失败。音频先由前端显示录制与传输，再以服务端转写和保存状态为准。搜索采集、文档生成、RAG、出题、转写和报告均可沿用同一任务查询能力。

| 拟议方法与路径 | 参数 | 成功响应 |
| --- | --- | --- |
| `GET /api/tasks/{taskId}` | 路径 `taskId` | `Task`，终态指向结果资源，失败提供可重试标志。页面刷新可凭业务资源或任务 ID 恢复进度。 |
| `GET /api/tasks` | `type?,status?,resourceId?,libraryId?,page?,pageSize?` | `Page<Task>`，按用户过滤，供任务抽屉及业务详情恢复。 |
| `POST /api/tasks/{taskId}/retry` | 路径 `taskId`，可带 `Idempotency-Key` | 202 `{task:Task}`。若策略创建新任务，返回新 ID 和原任务关系，确保同一业务输出只生效一次。 |

对接按 PRD 的 P0 账号/知识库、P1 上传/RAG、P2 采集/文章、P3 模拟面试推进。待确认目标环境会话联调、轮询或流式选择、文章编辑与入库边界、题单和面试生命周期及录音留存。接口名称及数据模型在此均为评审草案。 [PRD §8、§10](PRD.md) · [工程现状](frontend-analysis.md) · [页面清单](page-inventory.md)
