# 知屿 API 契约

本契约面向独立 Vite 工作台和目标 FastAPI 后端。两端以 [OpenAPI 3.1](openapi.yaml) 的路径、类型和约束为准，本文提供业务依据、逐接口示例及数据库映射。契约变更须同步更新两份文档。标为**候选**的操作及明确待确认的分支须评审后启用，OpenAPI 以 `x-contract-status` 和 `x-pending-decisions` 记录。 [PRD](PRD.md) · [页面清单](page-inventory.md) · [系统架构](technical-architecture.md) · [数据库设计](database-design.md)

## 1. 现有接入与切换

| 当前 Payload 调用 | 现有前端依赖 | FastAPI 目标 |
| --- | --- | --- |
| `POST /api/users` | 注册后登录 | `POST /api/auth/register` |
| `POST /api/users/login` | 登录写 Cookie 后以 `users/me` 恢复 | `POST /api/auth/login` |
| `GET /api/users/me` | `{user}` 或无会话 | `GET /api/auth/me`，到期时 `POST /api/auth/refresh` |
| `POST /api/users/logout` | 成功后清除客户端用户状态 | `POST /api/auth/logout` |
| `GET /api/knowledge-bases` | `depth=0&limit=100&sort=createdAt&page=…`，读取 `{docs,hasNextPage}` | 同路径，改用 `page/pageSize` 和标准分页 |
| `POST /api/knowledge-bases` | 读取 `{doc}` | 同路径，201 返回知识库对象 |

归档 Next.js 项目的 `/api/app-auth/*` 使用表单和 303 跳转。独立前端切换时需将服务层适配为新契约，并按接口使用 JSON、multipart 或 SSE。当前独立前端的生产模式只编写了认证和知识库列表、创建的 HTTP 调用，运行状态仍需目标环境验证。 [认证源码](../frontend/src/services/auth.ts) · [Fetch 封装](../frontend/src/services/api.ts) · [知识库调用](../frontend/src/features/knowledge/services/knowledge-api.ts)

## 2. 公共协议

- **URL 与数据类型**。同源 HTTPS，路径自带 `/api` 前缀。业务 ID 为不透明字符串，原样传递。时间为 RFC 3339 UTC，统一使用 `Z`。请求体只使用 Schema 中定义的字段，字段名为 camelCase。必填与可空独立。PATCH 省略字段时保留原值，显式 `null` 仅用于 Schema 声明可空的字段。
- **身份与权限**。访问 Cookie `zhiyu_access` 有效期 15 分钟，路径 `/api`。刷新 Cookie `zhiyu_refresh` 对应 7 天刷新会话，路径 `/api/auth`，每次刷新轮换。Cookie 使用 `HttpOnly`、`Secure`、`SameSite=Lax`。所有写请求校验同源。每个私有资源及其父子关联由服务端按当前用户权限筛选，跨账户资源返回 404，运维角色同样校验所有权。客户端不得写入所有者、角色、评分或任务状态。访问过期时合并并发刷新请求，成功后使用原幂等标识重放请求。
- **分页和查询**。页码从 1 起，每页默认 20，上限为 100。标准列表返回 `items,page,pageSize,total,hasNextPage`。`items` 不含不可见资源，`total` 是授权和筛选后的条数，页码超出范围时返回空数组。各接口列出可用筛选及顺序，多过滤条件同时生效。子串查询去首尾空白，按不区分大小写匹配，空查询可省略。排序同值时以 ID 保证稳定顺序。问答历史以轮次为单位使用 `before` 游标。
- **重试与版本**。带必填 `Idempotency-Key` 的操作在当前用户和具体操作范围内去重。同键同请求复用结果，同键异请求返回 409，进行中的重复请求返回 409 和 `Retry-After`。请求对比覆盖路径、业务参数和上传内容。问答按 `clientMessageId` 去重。稿件保存依赖版本比较，409 后保留本地编辑并刷新服务器版本。
- **文件与流**。上传表单中的二进制由浏览器原样发送，服务端校验实际文件类型和授权。下载、预览、回放先读取 `{url,expiresAt}`，再请求对象地址。SSE 使用 POST + Fetch，客户端请求 `Accept: text/event-stream`，流中每个 `data` 为 JSON，终态以历史接口可读取的消息为准。204 响应无正文。
- **错误结构**。HTTP 失败使用 `{code,message,requestId,fieldErrors?}`。前端用 `code` 选择恢复行为，用 `requestId` 定位请求。字段错误见下例。429 可读取 `Retry-After`，网络失败后继续使用原请求标识。SSE 建连后用 `error` 事件。

```json
{
  "code": "VALIDATION_ERROR",
  "message": "请检查提交内容。",
  "requestId": "req-001",
  "fieldErrors": [
    {
      "field": "question",
      "message": "问题为必填项。"
    }
  ]
}
```

| HTTP | 业务错误码 | 含义 |
| --- | --- | --- |
| 400 | `MALFORMED_REQUEST` | 请求语法或分页游标无效 |
| 401 | `INVALID_CREDENTIALS` | 用户名或密码校验失败，或账号不可登录 |
| 401 | `SESSION_REQUIRED` | 需要有效访问会话 |
| 401 | `ACCESS_EXPIRED` | 访问令牌已过期，可尝试刷新 |
| 401 | `REFRESH_INVALID` | 刷新令牌无效、过期或已撤销 |
| 403 | `FORBIDDEN` | 已认证但没有操作权限 |
| 403 | `INVALID_ORIGIN` | 写请求来源校验失败 |
| 404 | `NOT_FOUND` | 资源不存在或对当前用户不可见 |
| 409 | `USERNAME_TAKEN` | 用户名已占用 |
| 409 | `VERSION_CONFLICT` | 提交的版本与当前版本不同 |
| 409 | `NOT_EMPTY` | 存在有效子资源，删除条件不满足 |
| 409 | `STATE_CONFLICT` | 当前业务状态不允许该操作 |
| 409 | `SOURCE_NOT_READY` | 选定出题资料尚无可用索引 |
| 409 | `TASK_NOT_RETRYABLE` | 任务当前不可重试 |
| 409 | `IDEMPOTENCY_CONFLICT` | 同一操作的幂等键已用于不同请求 |
| 409 | `REQUEST_IN_PROGRESS` | 同一幂等请求仍在处理，稍后使用原键重试 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 请求媒体类型或实际文件、音频格式不受支持 |
| 422 | `VALIDATION_ERROR` | 参数格式、类型或业务关联校验失败 |
| 429 | `RATE_LIMITED` | 请求频率受限，可读取 Retry-After |
| 500 | `INTERNAL_ERROR` | 服务内部错误 |
| 503 | `SERVICE_UNAVAILABLE` | 数据库、队列或其他依赖暂不可用 |

### 运行健康检查

公开的 `GET /api/health` 检查 API 进程，`GET /api/health/ready` 通过请求级数据库会话执行 `SELECT 1`。成功时两者均返回 HTTP 200 和 `{"status":"ok"}`。数据库不可用或查询超时返回 HTTP 503 和 `SERVICE_UNAVAILABLE`。响应头 `X-Request-ID` 与错误体的 `requestId` 可用于定位服务日志。

## 3. 页面与数据来源

| 页面或组件 | 依赖操作 `operationId` | 前端取数与所需字段 |
| --- | --- | --- |
| 登录、注册、路由守卫、顶栏账号 | `register`、`login`、`getCurrentUser`、`refreshSession`、`logout` | `user.id/name/username/role`。首字头像在前端生成 |
| 知识库与范围选择器 | `listLibraries`、`createLibrary`、`getLibrary`、`listEntries`、`createFolder` | 库与目录 ID、名称、描述、条目类型、父目录及面包屑。正在浏览的目录由前端 URL 指定 |
| 文件表格、预览与上传抽屉 | `uploadFile`、`getFile`、`getFileContent`、`listTasks`、`getTask`、`retryTask` | 文件名称、媒体类型、来源、字节数、上传时间、索引状态及预览能力。任务列表用 `type=file-index` 取文件摘要、阶段、进度和失败原因 |
| 智能问答 | `listConversations`、`createConversation`、`listMessages`、`askQuestion`、`getCitation` | 库/目录/文件范围、会话标题、消息顺序与正文、引用位置、证据不足状态。原文使用文件授权接口 |
| 资料采集 | `startCollection`、`listCollectedArticles`、`getCollectedArticle`、`updateCollectedArticle` | 候选来源、标题、摘要、发布时间、标签、收藏和正文。以任务的批次 ID 过滤当次结果 |
| 文章整理、编辑器、文章管理 | `startMarkdownGeneration`、`listMarkdownDocuments`、`getMarkdownDocument`、`updateMarkdownDocument`、`deleteMarkdownDocument`、`bulkDeleteMarkdownDocuments` | 素材 ID、生成稿件 ID、标题、正文、来源、版本和删除结果。编辑预览、字数统计和 Markdown 下载在前端处理 |
| AI 出题、题单页 | `startQuestionGeneration`、`listQuestionSets`、`getQuestionSet` | 任务指向题单，返回题单名、资料来源、题数、难度、创建时间、题干、选项与最近续练摘要。库、目录、单篇资料和视频文件选项来自知识库接口，自定义主题由用户输入。独立网页出题来源见 P3-01 |
| 模拟面试、历史和报告 | `createInterview`、`getInterview`、`updateInterviewPosition`、`saveInterviewAnswer`、`getAnswerAudio`、`completeInterview`、`listInterviews`、`getInterviewReport` | 场次 ID、题目快照、当前题和已答数量、转写、回放、交卷时间及逐题报告。面试开始后 URL 使用场次 ID，当前旧页面使用题单 ID |

[页面清单](page-inventory.md) · [前端现状](frontend-analysis.md)

## 4. 按业务模块列出接口

参数表的“否”表示可省略。对象变体和引用类型由同名 OpenAPI Schema 定义。每个操作下的响应示例包含完整 JSON 结构，空响应和 SSE 单独标明。业务错误码按 HTTP 状态列出，另外描述的领域错误适用相应任务或流内事件。

### 账号与会话

依据 PRD §3.1–3.3、§6.1。技术架构「账号与知识库」

#### POST `/api/auth/register` · 注册

**用途与权限**　登录页创建个人账号。成功后客户端继续调用登录。 访客可用。写请求须通过同源校验。

**操作与数据**　`register`。`users`。

**待确认**　`P0-01`。

**请求体**　`application/json`，必填。Schema 为 `RegisterBody`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `username` | `string` | 是 | 去首尾空白后校验，ASCII 字母、数字、下划线、连字符。匹配 `^[A-Za-z0-9_-]{3,40}$` |
| `password` | `string` | 是 | 按原值校验。至少 8 字符，最多 128 字符 |
| `name` | `string` | 是 | 裁剪后非空的显示姓名。匹配 `\S`。至少 1 字符，最多 40 字符 |

**响应 201**　账号已创建。 Schema 为 `UserEnvelope`。

```json
{"user":{"id":"00000000-0000-4000-8000-000000000001","username":"learner","name":"学习资料","role":"user"}}
```

**错误**　400 `MALFORMED_REQUEST` · 403 `INVALID_ORIGIN` · 409 `USERNAME_TAKEN` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/auth/login` · 登录

**用途与权限**　登录页校验用户名和密码，工作台使用返回的用户信息。 访客可用。写请求须通过同源校验。

**操作与数据**　`login`。`users`、`auth_sessions`、`auth_refresh_tokens`。

**待确认**　`P0-01`。

**请求体**　`application/json`，必填。Schema 为 `LoginBody`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `username` | `string` | 是 | 裁剪后的用户名，兼容已迁移用户名。匹配 `\S`。至少 1 字符，最多 40 字符 |
| `password` | `string` | 是 | 原始密码。至少 1 字符，最多 128 字符 |

**响应 200**　请求成功。 Schema 为 `UserEnvelope`。 通过重复的 `Set-Cookie` 响应头写入两枚 Cookie。

```json
{"user":{"id":"00000000-0000-4000-8000-000000000001","username":"learner","name":"学习资料","role":"user"}}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `INVALID_CREDENTIALS` · 403 `INVALID_ORIGIN` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/auth/me` · 取得当前用户

**用途与权限**　路由守卫恢复会话，顶栏以 name 显示姓名并生成首字头像，username 提供账号标识。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getCurrentUser`。`users`、`auth_sessions`。

**参数**　无 Path、Query 或 Body 参数。

**响应 200**　请求成功。 Schema 为 `UserEnvelope`。

```json
{"user":{"id":"00000000-0000-4000-8000-000000000001","username":"learner","name":"学习资料","role":"user"}}
```

**错误**　401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/auth/refresh` · 刷新会话

**用途与权限**　访问令牌过期后以刷新 Cookie 轮换令牌，工作台恢复原请求。 刷新 Cookie。须对应有效且未撤销的当前用户会话。

**操作与数据**　`refreshSession`。`users`、`auth_sessions`、`auth_refresh_tokens`。

**参数**　无 Path、Query 或 Body 参数。

**响应 200**　请求成功。 Schema 为 `UserEnvelope`。 通过重复的 `Set-Cookie` 响应头写入两枚 Cookie。

```json
{"user":{"id":"00000000-0000-4000-8000-000000000001","username":"learner","name":"学习资料","role":"user"}}
```

**错误**　401 `REFRESH_INVALID` · 403 `INVALID_ORIGIN` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/auth/logout` · 退出登录

**用途与权限**　顶栏退出使用任一仍有效的会话 Cookie 撤销会话。无有效会话时也清除 Cookie 并返回 204。 访问或刷新 Cookie。无有效会话时按幂等退出处理。

**操作与数据**　`logout`。`users`、`auth_sessions`、`auth_refresh_tokens`。

**参数**　无 Path、Query 或 Body 参数。

**响应 204**　操作成功，响应体为空。 通过重复的 `Set-Cookie` 响应头清除两枚 Cookie。

**错误**　403 `INVALID_ORIGIN` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

### 知识库、目录与文件

依据 PRD §5.1、§6.2、§10 P0–P1。页面清单「知识库、上传任务」

#### GET `/api/knowledge-bases` · 列出知识库

**用途与权限**　知识库树、问答范围和出题库选择器。按 createdAt 升序。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listLibraries`。`knowledge_bases`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `LibraryPage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000002",
      "name": "AI 学习资料",
      "description": null,
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/knowledge-bases` · 创建知识库

**用途与权限**　知识库的新建弹窗。由当前用户拥有并返回新库 ID。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`createLibrary`。`knowledge_bases`。

**请求体**　`application/json`，必填。Schema 为 `LibraryCreate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `name` | `string` | 是 | 裁剪后非空的知识库名称。匹配 `\S`。至少 1 字符，最多 80 字符 |
| `description` | `string 或 null` | 否 | 见 Schema |

**响应 201**　请求成功。 Schema 为 `KnowledgeBase`。

```json
{
  "id": "00000000-0000-4000-8000-000000000002",
  "name": "AI 学习资料",
  "description": null,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/knowledge-bases/{libraryId}` · 读取知识库详情

**用途与权限**　知识库深链取得库标题和描述。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getLibrary`。`knowledge_bases`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `KnowledgeBase`。

```json
{
  "id": "00000000-0000-4000-8000-000000000002",
  "name": "AI 学习资料",
  "description": null,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/knowledge-bases/{libraryId}` · 修改知识库（候选）

**用途与权限**　资料库维护库名及描述，显式 null 用于清空描述。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateLibrary`。`knowledge_bases`。

**待确认**　`P1-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `LibraryUpdate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `name` | `string` | 否 | 裁剪后非空的知识库名称。匹配 `\S`。至少 1 字符，最多 80 字符 |
| `description` | `string 或 null` | 否 | 见 Schema |

至少提交一个修改字段。

**响应 200**　请求成功。 Schema 为 `KnowledgeBase`。

```json
{
  "id": "00000000-0000-4000-8000-000000000002",
  "name": "AI 学习资料",
  "description": null,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### DELETE `/api/knowledge-bases/{libraryId}` · 删除知识库（候选）

**用途与权限**　知识库所有者清理资源。候选操作对非空库提示冲突。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`deleteLibrary`。`knowledge_bases`、`folders`、`files`。

**待确认**　`P1-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 204**　操作成功，响应体为空。

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `NOT_EMPTY` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/knowledge-bases/{libraryId}/entries` · 列出目录条目

**用途与权限**　按当前目录加载树、表格与面包屑。parentId 省略为库根层。q 在当前层按名称匹配，kind 再按类型过滤，条目共享一套分页。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listEntries`。`knowledge_bases`、`folders`、`files`、`file_index_versions`、`tasks`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |
| query | `parentId` | `Id` | 否 | 可选父目录 ID。见 Schema |
| query | `q` | `string` | 否 | 按名称子串匹配，去首尾空白。匹配 `\S`。至少 1 字符 |
| query | `kind` | `string` | 否 | 条目类型。`folder`、`file` |
| query | `sort` | `string` | 否 | 目录排序。`updatedAt`、`-updatedAt`、`name`、`-name`。默认 `"-updatedAt"` |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `DirectoryPage`。

```json
{
  "items": [
    {
      "kind": "file",
      "file": {
        "id": "00000000-0000-4000-8000-000000000005",
        "libraryId": "00000000-0000-4000-8000-000000000002",
        "folderId": "00000000-0000-4000-8000-000000000003",
        "name": "混合检索.pdf",
        "mediaKind": "pdf",
        "mimeType": "application/pdf",
        "sizeBytes": 24576,
        "sourceKind": "upload",
        "uploadedAt": "2026-11-27T06:00:00Z",
        "updatedAt": "2026-11-27T06:00:00Z",
        "indexStatus": "queued",
        "taskId": "00000000-0000-4000-8000-000000000006"
      }
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false,
  "breadcrumbs": [
    {
      "id": "00000000-0000-4000-8000-000000000003",
      "libraryId": "00000000-0000-4000-8000-000000000002",
      "parentId": null,
      "name": "RAG 资料",
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    }
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/knowledge-bases/{libraryId}/folders` · 创建目录

**用途与权限**　当前知识库下创建根目录或子目录。parentId 若提供，必须是当前库内有效目录。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`createFolder`。`knowledge_bases`、`folders`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `FolderCreate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `name` | `string` | 是 | 裁剪后非空的目录名称。匹配 `\S`。至少 1 字符，最多 80 字符 |
| `parentId` | `Id 或 null` | 否 | 见 Schema |

**响应 201**　请求成功。 Schema 为 `Folder`。

```json
{
  "id": "00000000-0000-4000-8000-000000000003",
  "libraryId": "00000000-0000-4000-8000-000000000002",
  "parentId": null,
  "name": "RAG 资料",
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/folders/{folderId}` · 重命名或移动目录（候选）

**用途与权限**　目录维护候选操作。同库移动时校验父目录有效且不会形成循环。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateFolder`。`knowledge_bases`、`folders`。

**待确认**　`P1-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `folderId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `FolderUpdate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `name` | `string` | 否 | 裁剪后非空的目录名称。匹配 `\S`。至少 1 字符，最多 80 字符 |
| `parentId` | `Id 或 null` | 否 | 显式 null 表示移动到根层 |

至少提交一个修改字段。

**响应 200**　请求成功。 Schema 为 `Folder`。

```json
{
  "id": "00000000-0000-4000-8000-000000000003",
  "libraryId": "00000000-0000-4000-8000-000000000002",
  "parentId": null,
  "name": "RAG 资料",
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### DELETE `/api/folders/{folderId}` · 删除目录（候选）

**用途与权限**　目录维护候选操作。按空目录策略设计，存在有效子资源时提示冲突。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`deleteFolder`。`knowledge_bases`、`folders`、`files`。

**待确认**　`P1-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `folderId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 204**　操作成功，响应体为空。

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `NOT_EMPTY` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/knowledge-bases/{libraryId}/files` · 上传文件并排队索引

**用途与权限**　知识库上传与全局任务抽屉。每次请求一个文件，前端多选时逐个提交。校验实际文件类型、库及目录归属。进度由任务接口提供。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`uploadFile`。`knowledge_bases`、`folders`、`files`、`storage_objects`、`file_index_versions`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P1-03`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `libraryId` | `Id` | 是 | 见 Schema |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`multipart/form-data`，必填。Schema 为 `FileUpload`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `file` | `binary` | 是 | 单个文件的二进制内容 |
| `folderId` | `Id` | 否 | 省略时上传到库根层 |

**响应 202**　文件已入库，后台索引已排队。 Schema 为 `FileQueued`。

```json
{
  "file": {
    "id": "00000000-0000-4000-8000-000000000005",
    "libraryId": "00000000-0000-4000-8000-000000000002",
    "folderId": "00000000-0000-4000-8000-000000000003",
    "name": "混合检索.pdf",
    "mediaKind": "pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 24576,
    "sourceKind": "upload",
    "uploadedAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "indexStatus": "queued",
    "taskId": "00000000-0000-4000-8000-000000000006"
  },
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "file-index",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "file",
      "id": "00000000-0000-4000-8000-000000000005"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null,
    "file": {
      "id": "00000000-0000-4000-8000-000000000005",
      "libraryId": "00000000-0000-4000-8000-000000000002",
      "folderId": "00000000-0000-4000-8000-000000000003",
      "name": "混合检索.pdf",
      "mediaKind": "pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 24576,
      "sourceKind": "upload",
      "uploadedAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z",
      "indexStatus": "queued",
      "taskId": "00000000-0000-4000-8000-000000000006"
    }
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/files/{fileId}` · 读取文件详情

**用途与权限**　资料表格与预览需要媒体类型、大小、索引状态和可定位方式。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getFile`。`files`、`storage_objects`、`file_index_versions`、`tasks`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `fileId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `FileDetail`。

```json
{
  "id": "00000000-0000-4000-8000-000000000005",
  "libraryId": "00000000-0000-4000-8000-000000000002",
  "folderId": "00000000-0000-4000-8000-000000000003",
  "name": "混合检索.pdf",
  "mediaKind": "pdf",
  "mimeType": "application/pdf",
  "sizeBytes": 24576,
  "sourceKind": "upload",
  "uploadedAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "indexStatus": "ready",
  "taskId": "00000000-0000-4000-8000-000000000006",
  "previewKind": "pdf",
  "locatorKinds": [
    "page"
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/files/{fileId}/content` · 取得授权文件地址

**用途与权限**　下载、预览或引用定位前获取临时地址。客户端随后向对象地址读取数据，媒体是否可 Range 播放取决于所存对象。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getFileContent`。`files`、`storage_objects`。

**待确认**　`P1-03`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `fileId` | `Id` | 是 | 见 Schema |
| query | `disposition` | `string` | 否 | 显示方式。`inline`、`download`。默认 `"inline"` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `SignedContent`。

```json
{"url":"https://objects.example.org/asset?signature=example","expiresAt":"2026-11-27T06:05:00Z"}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/files/{fileId}` · 重命名或移动文件（候选）

**用途与权限**　文件维护候选操作。支持同一库移动，根层用 null。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateFile`。`files`、`folders`、`knowledge_bases`。

**待确认**　`P1-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `fileId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `FileUpdate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `name` | `string` | 否 | 显示文件名，实际媒体类型由服务端检测。匹配 `\S`。至少 1 字符 |
| `folderId` | `Id 或 null` | 否 | 显式 null 表示移动到根层 |

至少提交一个修改字段。

**响应 200**　请求成功。 Schema 为 `FileSummary`。

```json
{
  "id": "00000000-0000-4000-8000-000000000005",
  "libraryId": "00000000-0000-4000-8000-000000000002",
  "folderId": "00000000-0000-4000-8000-000000000003",
  "name": "混合检索.pdf",
  "mediaKind": "pdf",
  "mimeType": "application/pdf",
  "sizeBytes": 24576,
  "sourceKind": "upload",
  "uploadedAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "indexStatus": "queued",
  "taskId": "00000000-0000-4000-8000-000000000006"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### DELETE `/api/files/{fileId}` · 删除文件（候选）

**用途与权限**　文件维护候选操作。撤销索引和新下载访问，后台清理对象及派生索引。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`deleteFile`。`files`、`storage_objects`、`file_index_versions`、`document_chunks`、`chunk_embeddings`。

**待确认**　`P1-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `fileId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 204**　操作成功，响应体为空。

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

### 知识库问答

依据 PRD §5.2。技术架构「知识库问答」。页面清单「智能问答」

#### GET `/api/qa/conversations` · 列出历史会话

**用途与权限**　历史侧栏按最近活动倒序，q 匹配标题。libraryId 过滤会话默认范围的知识库。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listConversations`。`qa_conversations`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `libraryId` | `Id` | 否 | 见 Schema |
| query | `q` | `string` | 否 | 会话标题子串。匹配 `\S`。至少 1 字符 |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `ConversationPage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "title": "混合检索如何工作？",
      "scope": {
        "kind": "library",
        "libraryId": "00000000-0000-4000-8000-000000000002"
      },
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/qa/conversations` · 创建会话

**用途与权限**　问答的新对话，写入已授权的默认库、目录或文件范围。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`createConversation`。`qa_conversations`、`knowledge_bases`、`folders`、`files`。

**请求体**　`application/json`，必填。Schema 为 `ConversationCreate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `scope` | `Scope` | 是 | 见 Schema |
| `title` | `string` | 否 | 可选会话标题。匹配 `\S`。至少 1 字符 |

**响应 201**　请求成功。 Schema 为 `Conversation`。

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "title": "混合检索如何工作？",
  "scope": {
    "kind": "library",
    "libraryId": "00000000-0000-4000-8000-000000000002"
  },
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/qa/conversations/{conversationId}/messages` · 读取会话消息

**用途与权限**　对话切换、刷新和断线恢复。limit 按轮次计数，最新一页优先，页内从旧到新，同轮用户消息在前。before 必须是此会话上次返回的游标。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listMessages`。`qa_conversations`、`qa_turns`、`qa_messages`、`qa_citations`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `conversationId` | `Id` | 是 | 见 Schema |
| query | `before` | `string` | 否 | 较早轮次游标。至少 1 字符 |
| query | `limit` | `integer` | 否 | 每页轮次数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `MessagePage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000020",
      "turnId": "00000000-0000-4000-8000-000000000007",
      "role": "user",
      "content": "混合检索如何工作？",
      "status": "completed",
      "scope": {
        "kind": "library",
        "libraryId": "00000000-0000-4000-8000-000000000002"
      },
      "answerOutcome": null,
      "citations": [],
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    },
    {
      "id": "00000000-0000-4000-8000-000000000008",
      "turnId": "00000000-0000-4000-8000-000000000007",
      "role": "assistant",
      "content": "混合检索结合关键词和向量召回。",
      "status": "completed",
      "scope": {
        "kind": "library",
        "libraryId": "00000000-0000-4000-8000-000000000002"
      },
      "answerOutcome": "answered",
      "citations": [
        {
          "id": "00000000-0000-4000-8000-000000000017",
          "status": "available",
          "fileId": "00000000-0000-4000-8000-000000000005",
          "fileName": "混合检索.pdf",
          "excerpt": "结合关键词检索和向量检索。",
          "locator": {
            "kind": "page",
            "pageNumber": 2
          }
        }
      ],
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    }
  ],
  "nextCursor": null
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/qa/conversations/{conversationId}/messages` · 提交问题并流式返回回答

**用途与权限**　用 POST + fetch 读取 SSE。目录范围含子目录。相同 clientMessageId 和同一请求内容复用原轮次，异内容返回 409。断线后先查历史，重连可订阅后续分片或接收终态，最终正文以 complete 为准。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`askQuestion`。`qa_conversations`、`qa_turns`、`qa_messages`、`qa_citations`、`files`、`file_index_versions`、`document_chunks`、`chunk_embeddings`。

**待确认**　`P1-04`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `conversationId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `QaAsk`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `question` | `string` | 是 | 去首尾空白后非空的问题。匹配 `\S`。至少 1 字符，最多 500 字符 |
| `clientMessageId` | `string` | 是 | 本会话内唯一的客户端消息键。匹配 `\S`。至少 1 字符 |
| `scope` | `Scope` | 否 | 每轮覆盖范围，规则待 P1-04 确认 |

**响应 200**　SSE 流，数据以 UTF-8 编码。

事件包括 `accepted`（`SseAccepted`）、`delta`（`SseDelta`）、`complete`（`SseComplete`）、`error`（`SseError`）。第一条事件为 accepted，终态为 complete 或 error。

成功流

```text
event: accepted
data: {"turnId":"00000000-0000-4000-8000-000000000007","userMessage":{"id":"00000000-0000-4000-8000-000000000020","turnId":"00000000-0000-4000-8000-000000000007","role":"user","content":"混合检索如何工作？","status":"completed","scope":{"kind":"library","libraryId":"00000000-0000-4000-8000-000000000002"},"answerOutcome":null,"citations":[],"createdAt":"2026-11-27T06:00:00Z","updatedAt":"2026-11-27T06:00:00Z"},"assistantMessageId":"00000000-0000-4000-8000-000000000008","scope":{"kind":"library","libraryId":"00000000-0000-4000-8000-000000000002"}}

event: delta
data: {"messageId":"00000000-0000-4000-8000-000000000008","text":"混合检索结合两种召回方式。"}

event: complete
data: {"message":{"id":"00000000-0000-4000-8000-000000000008","turnId":"00000000-0000-4000-8000-000000000007","role":"assistant","content":"混合检索结合关键词和向量召回。","status":"completed","scope":{"kind":"library","libraryId":"00000000-0000-4000-8000-000000000002"},"answerOutcome":"answered","citations":[{"id":"00000000-0000-4000-8000-000000000017","status":"available","fileId":"00000000-0000-4000-8000-000000000005","fileName":"混合检索.pdf","excerpt":"结合关键词检索和向量检索。","locator":{"kind":"page","pageNumber":2}}],"createdAt":"2026-11-27T06:00:00Z","updatedAt":"2026-11-27T06:00:00Z"}}
```

失败流

```text
event: accepted
data: {"turnId":"00000000-0000-4000-8000-000000000007","userMessage":{"id":"00000000-0000-4000-8000-000000000020","turnId":"00000000-0000-4000-8000-000000000007","role":"user","content":"混合检索如何工作？","status":"completed","scope":{"kind":"library","libraryId":"00000000-0000-4000-8000-000000000002"},"answerOutcome":null,"citations":[],"createdAt":"2026-11-27T06:00:00Z","updatedAt":"2026-11-27T06:00:00Z"},"assistantMessageId":"00000000-0000-4000-8000-000000000008","scope":{"kind":"library","libraryId":"00000000-0000-4000-8000-000000000002"}}

event: error
data: {"messageId":"00000000-0000-4000-8000-000000000008","code":"QA_GENERATION_FAILED","message":"暂时无法生成回答。","retryable":true,"requestId":"req-001"}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `IDEMPOTENCY_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/qa/citations/{citationId}` · 取得引用与定位

**用途与权限**　取得可用原文路径、片段和页码、章节或时间段。源文件不可见时返回 unavailable，隐藏原文与地址。引用自身不可见时返回 404。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getCitation`。`qa_citations`、`qa_messages`、`files`、`file_index_versions`、`document_chunks`、`folders`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `citationId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `CitationDetail`。

来源可用

```json
{
  "id": "00000000-0000-4000-8000-000000000017",
  "status": "available",
  "fileId": "00000000-0000-4000-8000-000000000005",
  "fileName": "混合检索.pdf",
  "excerpt": "结合关键词检索和向量检索。",
  "locator": {
    "kind": "page",
    "pageNumber": 2
  },
  "libraryId": "00000000-0000-4000-8000-000000000002",
  "folderId": "00000000-0000-4000-8000-000000000003"
}
```

来源不可用

```json
{"id":"00000000-0000-4000-8000-000000000017","status":"unavailable"}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

### 网页采集与文章整理

依据 PRD §5.3–5.6、§10 P2。页面清单「资料采集、整理与编辑」

#### POST `/api/collection-jobs` · 发起网页采集

**用途与权限**　采集页提交 URL、关键词或目标，成功结果通过批次 jobId 筛选素材。部分成功时保留已成功的素材。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`startCollection`。`collection_runs`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P2-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `CollectionCreate`。

**CollectUrl**

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `inputType` | `string` | 是 | 固定为 `"url"` |
| `input` | `string` | 是 | 待采集 HTTP(S) URL，由服务端校验目标和重定向。匹配 `^https?://`。`uri` |
| `limit` | `integer` | 否 | 请求的候选数量，上限待确认。最小 1 |

**CollectKeywords**

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `inputType` | `string` | 是 | 固定为 `"keywords"` |
| `input` | `string` | 是 | 检索关键词。匹配 `\S`。至少 1 字符 |
| `limit` | `integer` | 否 | 请求的候选数量，上限待确认。最小 1 |

**CollectGoal**

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `inputType` | `string` | 是 | 固定为 `"goal"` |
| `input` | `string` | 是 | 自然语言采集目标。匹配 `\S`。至少 1 字符 |
| `limit` | `integer` | 否 | 请求的候选数量，上限待确认。最小 1 |

**响应 202**　请求成功。 Schema 为 `TaskEnvelope`。

```json
{
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "collection",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "collection-run",
      "id": "00000000-0000-4000-8000-000000000021"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 409 `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/collected-articles` · 列出采集素材

**用途与权限**　采集卡片和整理多选列表读取摘要。jobId 是批次 ID，对应任务 resourceRef.id，按批次顺序排列。省略时按最近采集倒序。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listCollectedArticles`。`collection_runs`、`collected_articles`、`collection_run_articles`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `jobId` | `Id` | 否 | 见 Schema |
| query | `q` | `string` | 否 | 按标题或摘要匹配。匹配 `\S`。至少 1 字符 |
| query | `favorite` | `boolean` | 否 | 筛选收藏状态 |
| query | `tag` | `string` | 否 | 精确匹配一个标签。匹配 `\S`。至少 1 字符 |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `ArticlePage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000014",
      "canonicalUrl": "https://example.org/retrieval",
      "source": "示例站点",
      "title": "混合检索实践",
      "summary": "介绍混合检索流程。",
      "publishedAt": null,
      "tags": [
        "RAG",
        "检索"
      ],
      "isFavorite": false,
      "collectedAt": "2026-11-27T06:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/collected-articles/{articleId}` · 读取素材正文

**用途与权限**　采集卡片预览、查看原文和从采集带素材 ID 进入整理。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getCollectedArticle`。`collected_articles`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `articleId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `ArticleDetail`。

```json
{
  "id": "00000000-0000-4000-8000-000000000014",
  "canonicalUrl": "https://example.org/retrieval",
  "source": "示例站点",
  "title": "混合检索实践",
  "summary": "介绍混合检索流程。",
  "publishedAt": null,
  "tags": [
    "RAG",
    "检索"
  ],
  "isFavorite": false,
  "collectedAt": "2026-11-27T06:00:00Z",
  "bodyMarkdown": "## 混合检索\n组合关键词和向量检索。"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/collected-articles/{articleId}` · 修改素材收藏

**用途与权限**　按当前用户素材设置或取消收藏。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateCollectedArticle`。`collected_articles`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `articleId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `FavoriteUpdate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `isFavorite` | `boolean` | 是 | 是否收藏 |

**响应 200**　请求成功。 Schema 为 `ArticleSummary`。

```json
{
  "id": "00000000-0000-4000-8000-000000000014",
  "canonicalUrl": "https://example.org/retrieval",
  "source": "示例站点",
  "title": "混合检索实践",
  "summary": "介绍混合检索流程。",
  "publishedAt": null,
  "tags": [
    "RAG",
    "检索"
  ],
  "isFavorite": false,
  "collectedAt": "2026-11-27T06:00:00Z"
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/markdown-generation-jobs` · 发起 Markdown 整理

**用途与权限**　整理页选择至少一篇当前用户素材。处理完成取得唯一稿件 ID，后续编辑沿用该 ID。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`startMarkdownGeneration`。`collected_articles`、`markdown_generation_runs`、`markdown_documents`、`markdown_document_versions`、`markdown_document_sources`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P2-01`、`P2-04`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `MarkdownStart`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `sourceArticleIds` | `Id[]` | 是 | 至少 1 项。元素唯一 |
| `title` | `string` | 否 | 指定标题。匹配 `\S`。至少 1 字符，最多 120 字符 |
| `instructions` | `string` | 否 | 整理要求。匹配 `\S`。至少 1 字符 |
| `focus` | `string` | 否 | 写作重点。匹配 `\S`。至少 1 字符 |
| `outline` | `string` | 否 | 输出结构。匹配 `\S`。至少 1 字符 |

**响应 202**　请求成功。 Schema 为 `TaskEnvelope`。

```json
{
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "markdown-generation",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "markdown-generation-run",
      "id": "00000000-0000-4000-8000-000000000022"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/markdown-documents` · 列出稿件

**用途与权限**　所有文章页按标题搜索，按更新时间倒序，列表摘要提供素材、版本及更新时间。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listMarkdownDocuments`。`markdown_documents`、`markdown_document_versions`、`markdown_document_sources`、`collected_articles`。

**待确认**　`P2-04`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `q` | `string` | 否 | 按标题子串匹配。匹配 `\S`。至少 1 字符 |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `MarkdownPage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "title": "混合检索实践",
      "sourceArticles": [
        {
          "id": "00000000-0000-4000-8000-000000000014",
          "title": "混合检索实践",
          "url": "https://example.org/retrieval"
        }
      ],
      "version": 1,
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/markdown-documents/{documentId}` · 读取稿件

**用途与权限**　编辑器加载标题、Markdown、引文和当前版本。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getMarkdownDocument`。`markdown_documents`、`markdown_document_versions`、`markdown_document_sources`、`collected_articles`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `MarkdownDocument`。

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "title": "混合检索实践",
  "sourceArticles": [
    {
      "id": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval"
    }
  ],
  "version": 1,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "bodyMarkdown": "## 混合检索\n组合关键词和向量检索。",
  "summary": "介绍混合检索流程。",
  "citations": [
    {
      "sourceArticleId": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval",
      "excerpt": "结合关键词检索和向量检索。",
      "paragraph": 1
    }
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/markdown-documents/{documentId}` · 保存稿件

**用途与权限**　手动保存和自动保存共用此接口。version 必须等于当前版本，至少提交一个修改字段。成功返回完整新版本。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateMarkdownDocument`。`markdown_documents`、`markdown_document_versions`、`markdown_document_sources`、`collected_articles`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `MarkdownUpdate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `version` | `integer` | 是 | 客户端当前版本。最小 1 |
| `title` | `string` | 否 | 裁剪后非空的标题。匹配 `\S`。至少 1 字符，最多 120 字符 |
| `bodyMarkdown` | `string` | 否 | 完整稿件正文，可以为空 |

除 `version` 外，至少提交一个修改字段。

**响应 200**　请求成功。 Schema 为 `MarkdownDocument`。

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "title": "混合检索实践",
  "sourceArticles": [
    {
      "id": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval"
    }
  ],
  "version": 1,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "bodyMarkdown": "## 混合检索\n组合关键词和向量检索。",
  "summary": "介绍混合检索流程。",
  "citations": [
    {
      "sourceArticleId": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval",
      "excerpt": "结合关键词检索和向量检索。",
      "paragraph": 1
    }
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `VERSION_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### DELETE `/api/markdown-documents/{documentId}` · 删除单篇稿件

**用途与权限**　文章列表在用户确认后删除稿件。删除不影响素材及其它引用同一素材的稿件。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`deleteMarkdownDocument`。`markdown_documents`、`markdown_document_versions`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 204**　操作成功，响应体为空。

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/markdown-documents/bulk-delete` · 批量删除稿件

**用途与权限**　文章列表确认删除。selected 按 ID 处理。all 候选分支待确认，前端暂不以此契约启用全部删除。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`bulkDeleteMarkdownDocuments`。`markdown_documents`、`markdown_document_versions`。

**待确认**　`P2-03`。

**请求体**　`application/json`，必填。Schema 为 `ArticleBulkDelete`。

**DeleteSelected**

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `mode` | `string` | 是 | 固定为 `"selected"` |
| `ids` | `Id[]` | 是 | 至少 1 项。元素唯一 |

**DeleteAll**

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `mode` | `string` | 是 | 固定为 `"all"` |

**响应 200**　请求成功。 Schema 为 `BulkDeleteResult`。

```json
{"deletedCount":0,"skippedIds":[]}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 409 `STATE_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/markdown-documents/{documentId}/versions` · 列出稿件版本（候选）

**用途与权限**　PRD P2 的稿件版本管理候选操作，按版本降序。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listMarkdownVersions`。`markdown_documents`、`markdown_document_versions`。

**待确认**　`P2-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `DocumentVersionPage`。

```json
{
  "items": [
    {
      "version": 1,
      "title": "混合检索实践",
      "createdAt": "2026-11-27T06:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/markdown-documents/{documentId}/versions/{version}/restore` · 恢复稿件版本（候选）

**用途与权限**　稿件版本管理候选操作，读取指定快照并写入新的当前版本。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`restoreMarkdownVersion`。`markdown_documents`、`markdown_document_versions`。

**待确认**　`P2-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |
| path | `version` | `integer` | 是 | 稿件历史版本号。最小 1 |

**请求体**　`application/json`，必填。Schema 为 `VersionRestore`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `expectedVersion` | `integer` | 是 | 发起恢复时看到的当前版本。最小 1 |

**响应 200**　请求成功。 Schema 为 `MarkdownDocument`。

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "title": "混合检索实践",
  "sourceArticles": [
    {
      "id": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval"
    }
  ],
  "version": 1,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "bodyMarkdown": "## 混合检索\n组合关键词和向量检索。",
  "summary": "介绍混合检索流程。",
  "citations": [
    {
      "sourceArticleId": "00000000-0000-4000-8000-000000000014",
      "title": "混合检索实践",
      "url": "https://example.org/retrieval",
      "excerpt": "结合关键词检索和向量检索。",
      "paragraph": 1
    }
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `VERSION_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/markdown-documents/{documentId}/publish-to-library` · 将稿件导入知识库（候选）

**用途与权限**　PRD 核心链路中的整理资料入库候选操作。以指定有效版本生成 Markdown 文件并排队索引。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`publishMarkdownDocument`。`markdown_documents`、`markdown_document_versions`、`knowledge_bases`、`folders`、`storage_objects`、`files`、`file_index_versions`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P2-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `documentId` | `Id` | 是 | 见 Schema |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `PublishDocument`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `libraryId` | `Id` | 是 | 见 Schema |
| `folderId` | `Id 或 null` | 否 | 见 Schema |
| `version` | `integer` | 是 | 要入库的稿件版本。最小 1 |

**响应 202**　请求成功。 Schema 为 `FileQueued`。

```json
{
  "file": {
    "id": "00000000-0000-4000-8000-000000000005",
    "libraryId": "00000000-0000-4000-8000-000000000002",
    "folderId": "00000000-0000-4000-8000-000000000003",
    "name": "混合检索.pdf",
    "mediaKind": "pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 24576,
    "sourceKind": "upload",
    "uploadedAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "indexStatus": "queued",
    "taskId": "00000000-0000-4000-8000-000000000006"
  },
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "file-index",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "file",
      "id": "00000000-0000-4000-8000-000000000005"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null,
    "file": {
      "id": "00000000-0000-4000-8000-000000000005",
      "libraryId": "00000000-0000-4000-8000-000000000002",
      "folderId": "00000000-0000-4000-8000-000000000003",
      "name": "混合检索.pdf",
      "mediaKind": "pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 24576,
      "sourceKind": "upload",
      "uploadedAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z",
      "indexStatus": "queued",
      "taskId": "00000000-0000-4000-8000-000000000006"
    }
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `VERSION_CONFLICT` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

### 题单、面试与报告

依据 PRD §5.7–5.9、§10 P3。技术架构「模拟面试与录音 ASR」

#### POST `/api/question-generation-jobs` · 发起 AI 出题

**用途与权限**　出题界面提交范围、题型、难度和题量。知识范围须属于本人且可检索。任务完成后从 resultRef.id 打开题单预览。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`startQuestionGeneration`。`question_generation_runs`、`question_sets`、`questions`、`knowledge_bases`、`folders`、`files`、`file_index_versions`、`document_chunks`、`chunk_embeddings`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P3-01`、`P3-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `QuestionGeneration`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `source` | `QuestionSource` | 是 | 见 Schema |
| `questionTypes` | `string[]` | 是 | 至少 1 项，最多 2 项。元素唯一。元素取值 `short-answer`、`single-choice` |
| `count` | `integer` | 是 | 当前前端出题数设计，生产范围见 P3-02。最小 1，最大 8 |
| `difficulty` | `Difficulty` | 是 | `basic`、`advanced`、`challenge` |
| `role` | `string` | 否 | 岗位方向。匹配 `\S`。至少 1 字符 |
| `focus` | `string` | 否 | 面试重点。匹配 `\S`。至少 1 字符 |
| `instructions` | `string` | 否 | 出题要求。匹配 `\S`。至少 1 字符 |
| `context` | `string` | 否 | 现有前端的面试背景。匹配 `\S`。至少 1 字符，最多 80 字符 |

同时选择简答题与单选题时，`count` 至少为 2。题量生产规则待 P3-02 确认。

**响应 202**　请求成功。 Schema 为 `TaskEnvelope`。

```json
{
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "question-generation",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "question-generation-run",
      "id": "00000000-0000-4000-8000-000000000023"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `SOURCE_NOT_READY` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/question-sets` · 列出已保存题单

**用途与权限**　题单卡片显示名称、来源、时间、难度和题数。按 savedAt 倒序，resume 为最近可续练的未交卷场次或 null。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listQuestionSets`。`question_sets`、`question_generation_runs`、`interview_sessions`、`interview_answers`。

**待确认**　`P3-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `q` | `string` | 否 | 按题单标题匹配。匹配 `\S`。至少 1 字符 |
| query | `difficulty` | `Difficulty` | 否 | `basic`、`advanced`、`challenge` |
| query | `libraryId` | `Id` | 否 | 见 Schema |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `QuestionSetPage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000011",
      "title": "混合检索实践",
      "source": {
        "kind": "library",
        "libraryId": "00000000-0000-4000-8000-000000000002"
      },
      "sourceLabel": "AI 学习资料",
      "questionCount": 2,
      "difficulty": "advanced",
      "createdAt": "2026-11-27T06:00:00Z",
      "savedAt": "2026-11-27T06:00:00Z",
      "resume": null
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/question-sets/{questionSetId}` · 读取题单

**用途与权限**　出题或题单页预览题干与选项。savedAt 为空时表示尚未保存。评分答案保留在服务端。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getQuestionSet`。`question_sets`、`questions`、`interview_sessions`、`interview_answers`。

**待确认**　`P3-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `questionSetId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `QuestionSetDetail`。

```json
{
  "id": "00000000-0000-4000-8000-000000000011",
  "title": "混合检索实践",
  "source": {
    "kind": "library",
    "libraryId": "00000000-0000-4000-8000-000000000002"
  },
  "sourceLabel": "AI 学习资料",
  "questionCount": 2,
  "difficulty": "advanced",
  "createdAt": "2026-11-27T06:00:00Z",
  "savedAt": "2026-11-27T06:00:00Z",
  "resume": null,
  "questions": [
    {
      "id": "00000000-0000-4000-8000-000000000009",
      "order": 1,
      "prompt": "请说明混合检索的原理。",
      "type": "short-answer"
    },
    {
      "id": "00000000-0000-4000-8000-000000000018",
      "order": 2,
      "prompt": "请说明混合检索的原理。",
      "type": "single-choice",
      "options": [
        {
          "id": "00000000-0000-4000-8000-000000000013",
          "text": "BM25 与向量检索"
        },
        {
          "id": "00000000-0000-4000-8000-000000000019",
          "text": "仅全文下载"
        }
      ]
    }
  ]
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PUT `/api/question-sets/{questionSetId}/saved` · 保存题单（候选）

**用途与权限**　若产品选择手动保存，题单预览页通过此候选接口保存，已保存题单复用原保存时间。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`saveQuestionSet`。`question_sets`。

**待确认**　`P3-01`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `questionSetId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `QuestionSetSave`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `saved` | `boolean` | 是 | 固定为 `true` |

**响应 200**　请求成功。 Schema 为 `SavedQuestionSet`。

```json
{
  "id": "00000000-0000-4000-8000-000000000011",
  "title": "混合检索实践",
  "source": {
    "kind": "library",
    "libraryId": "00000000-0000-4000-8000-000000000002"
  },
  "sourceLabel": "AI 学习资料",
  "questionCount": 2,
  "difficulty": "advanced",
  "createdAt": "2026-11-27T06:00:00Z",
  "savedAt": "2026-11-27T06:00:00Z",
  "resume": null
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/interview-sessions` · 开始面试

**用途与权限**　出题页和题单页使用题单 ID 创建场次，冻结题干、选项和顺序，返回独立 sessionId。用该 ID 打开面试路由。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`createInterview`。`question_sets`、`questions`、`interview_sessions`、`interview_questions`、`idempotency_requests`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `InterviewCreate`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `questionSetId` | `Id` | 是 | 见 Schema |

**响应 201**　请求成功。 Schema 为 `InterviewSession`。

```json
{
  "sessionId": "00000000-0000-4000-8000-000000000010",
  "questionSetId": "00000000-0000-4000-8000-000000000011",
  "title": "混合检索实践",
  "sourceLabel": "AI 学习资料",
  "difficulty": "advanced",
  "status": "in_progress",
  "currentQuestionId": "00000000-0000-4000-8000-000000000009",
  "answeredCount": 0,
  "total": 2,
  "startedAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "completedAt": null
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/interview-sessions` · 列出面试场次

**用途与权限**　题单与记录页按状态区分历史与续练，按更新时间倒序。进度由有效答案计数。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listInterviews`。`interview_sessions`、`interview_answers`、`interview_reports`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `status` | `InterviewStatus` | 否 | `in_progress`、`submitted` |
| query | `questionSetId` | `Id` | 否 | 见 Schema |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `InterviewPage`。

```json
{
  "items": [
    {
      "sessionId": "00000000-0000-4000-8000-000000000010",
      "questionSetId": "00000000-0000-4000-8000-000000000011",
      "title": "混合检索实践",
      "sourceLabel": "AI 学习资料",
      "difficulty": "advanced",
      "status": "in_progress",
      "currentQuestionId": "00000000-0000-4000-8000-000000000009",
      "answeredCount": 0,
      "total": 2,
      "startedAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z",
      "completedAt": null
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/interview-sessions/{sessionId}` · 读取面试场次

**用途与权限**　单题面试刷新恢复和记录详情。按 order 返回快照，附当前已提交答案、转写及报告状态。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getInterview`。`question_sets`、`interview_sessions`、`interview_questions`、`interview_answers`、`interview_answer_versions`、`answer_transcripts`、`interview_reports`、`tasks`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `InterviewDetail`。

```json
{
  "sessionId": "00000000-0000-4000-8000-000000000010",
  "questionSetId": "00000000-0000-4000-8000-000000000011",
  "title": "混合检索实践",
  "sourceLabel": "AI 学习资料",
  "difficulty": "advanced",
  "status": "in_progress",
  "currentQuestionId": "00000000-0000-4000-8000-000000000009",
  "answeredCount": 1,
  "total": 2,
  "startedAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "completedAt": null,
  "questions": [
    {
      "id": "00000000-0000-4000-8000-000000000009",
      "order": 1,
      "prompt": "请说明混合检索的原理。",
      "type": "short-answer"
    },
    {
      "id": "00000000-0000-4000-8000-000000000018",
      "order": 2,
      "prompt": "请说明混合检索的原理。",
      "type": "single-choice",
      "options": [
        {
          "id": "00000000-0000-4000-8000-000000000013",
          "text": "BM25 与向量检索"
        },
        {
          "id": "00000000-0000-4000-8000-000000000019",
          "text": "仅全文下载"
        }
      ]
    }
  ],
  "answers": [
    {
      "answerId": "00000000-0000-4000-8000-000000000012",
      "questionId": "00000000-0000-4000-8000-000000000018",
      "version": 1,
      "submittedAt": "2026-11-27T06:00:00Z",
      "hasAudio": false,
      "selectedOptionId": "00000000-0000-4000-8000-000000000013"
    }
  ],
  "reportStatus": null,
  "reportTaskId": null
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PATCH `/api/interview-sessions/{sessionId}` · 保存当前题位置

**用途与权限**　面试上一题和下一题更新续练位置，只接受该场次的快照题 ID，已交卷场次禁止更新。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`updateInterviewPosition`。`interview_sessions`、`interview_questions`、`interview_answers`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |

**请求体**　`application/json`，必填。Schema 为 `InterviewPosition`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `currentQuestionId` | `Id` | 是 | 见 Schema |

**响应 200**　请求成功。 Schema 为 `InterviewSession`。

```json
{
  "sessionId": "00000000-0000-4000-8000-000000000010",
  "questionSetId": "00000000-0000-4000-8000-000000000011",
  "title": "混合检索实践",
  "sourceLabel": "AI 学习资料",
  "difficulty": "advanced",
  "status": "in_progress",
  "currentQuestionId": "00000000-0000-4000-8000-000000000009",
  "answeredCount": 0,
  "total": 2,
  "startedAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:00:00Z",
  "completedAt": null
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### PUT `/api/interview-sessions/{sessionId}/answers/{questionId}` · 提交单选或录音回答

**用途与权限**　单选请求须匹配该题选项。简答录音接受 multipart，音频写入并提交后即可继续答题。重录激活新答案版本，转写只回写自己的版本。已交卷场次禁止写入。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`saveInterviewAnswer`。`interview_sessions`、`interview_questions`、`interview_answers`、`interview_answer_versions`、`answer_transcripts`、`storage_objects`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P1-03`、`P3-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |
| path | `questionId` | `Id` | 是 | 见 Schema |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，必填。Schema 为 `ChoiceAnswerBody`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `selectedOptionId` | `Id` | 是 | 见 Schema |

**请求体**　`multipart/form-data`，必填。Schema 为 `AudioAnswerBody`。

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `audio` | `binary` | 是 | 简答题录音二进制内容 |
| `durationMs` | `integer` | 否 | 可选的录音时长，毫秒。最小 1 |

**响应 200**　单选答案已保存。 Schema 为 `ChoiceAnswerEnvelope`。

```json
{
  "answer": {
    "answerId": "00000000-0000-4000-8000-000000000012",
    "questionId": "00000000-0000-4000-8000-000000000018",
    "version": 1,
    "submittedAt": "2026-11-27T06:00:00Z",
    "hasAudio": false,
    "selectedOptionId": "00000000-0000-4000-8000-000000000013"
  }
}
```

**响应 202**　音频已保存，转写已排队。 Schema 为 `AudioAnswerQueued`。

```json
{
  "answer": {
    "answerId": "00000000-0000-4000-8000-000000000012",
    "questionId": "00000000-0000-4000-8000-000000000009",
    "version": 1,
    "submittedAt": "2026-11-27T06:00:00Z",
    "hasAudio": true,
    "durationMs": null,
    "transcriptStatus": "queued",
    "transcriptText": null,
    "taskId": "00000000-0000-4000-8000-000000000006"
  },
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "audio-transcription",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "interview-answer-version",
      "id": "00000000-0000-4000-8000-000000000024"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/interview-sessions/{sessionId}/answers/{questionId}/audio` · 取得授权录音地址

**用途与权限**　播放当前有效或交卷冻结版本的录音。原对象不在可访问范围或已过期时返回 404。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getAnswerAudio`。`interview_sessions`、`interview_questions`、`interview_answers`、`interview_answer_versions`、`storage_objects`。

**待确认**　`P1-03`、`P3-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |
| path | `questionId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `SignedContent`。

```json
{"url":"https://objects.example.org/asset?signature=example","expiresAt":"2026-11-27T06:05:00Z"}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/interview-sessions/{sessionId}/complete` · 交卷

**用途与权限**　支持部分答题的提前交卷。冻结有效答案版本，重复交卷复用原报告任务。零题场景见待确认规则。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`completeInterview`。`interview_sessions`、`interview_questions`、`interview_answers`、`interview_answer_versions`、`answer_transcripts`、`interview_reports`、`tasks`、`outbox_events`、`idempotency_requests`。

**待确认**　`P3-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　`application/json`，可省略。Schema 为 `EmptyBody`。

请求体可省略，提供时使用空对象 `{}`。

**响应 200**　请求成功。 Schema 为 `InterviewCompletion`。

```json
{
  "session": {
    "sessionId": "00000000-0000-4000-8000-000000000010",
    "questionSetId": "00000000-0000-4000-8000-000000000011",
    "title": "混合检索实践",
    "sourceLabel": "AI 学习资料",
    "difficulty": "advanced",
    "status": "submitted",
    "currentQuestionId": "00000000-0000-4000-8000-000000000009",
    "answeredCount": 1,
    "total": 2,
    "startedAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:05:00Z",
    "completedAt": "2026-11-27T06:05:00Z"
  },
  "analysisTask": {
    "id": "00000000-0000-4000-8000-000000000015",
    "type": "interview-report",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "interview-session",
      "id": "00000000-0000-4000-8000-000000000010"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 415 `UNSUPPORTED_MEDIA_TYPE` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/interview-sessions/{sessionId}/report` · 读取报告

**用途与权限**　记录详情查询报告。等待相关转写终态后生成逐题结果，区分未答与转写失败。未交卷返回 409。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getInterviewReport`。`interview_sessions`、`interview_questions`、`interview_answers`、`interview_answer_versions`、`answer_transcripts`、`interview_reports`、`tasks`。

**待确认**　`P3-02`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `sessionId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `InterviewReport`。

```json
{
  "status": "queued",
  "score": null,
  "feedback": null,
  "perQuestion": [],
  "task": {
    "id": "00000000-0000-4000-8000-000000000015",
    "type": "interview-report",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "interview-session",
      "id": "00000000-0000-4000-8000-000000000010"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 1,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 409 `STATE_CONFLICT` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

### 任务查询与重试

依据 PRD §5.1.3、§8.2–8.3。技术架构上传、采集、整理与录音链路

#### GET `/api/tasks` · 列出用户任务

**用途与权限**　全局上传抽屉用 type=file-index，页面恢复可按业务资源或库过滤。resourceId 对应 resourceRef.id，libraryId 解析文件索引任务的知识库。按 createdAt 倒序。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`listTasks`。`tasks`、`task_attempts`、`files`、`file_index_versions`、`collection_runs`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| query | `type` | `TaskType` | 否 | `file-index`、`collection`、`markdown-generation`、`question-generation`、`audio-transcription`、`interview-report` |
| query | `status` | `TaskStatus` | 否 | `queued`、`running`、`succeeded`、`failed` |
| query | `resourceId` | `Id` | 否 | 见 Schema |
| query | `libraryId` | `Id` | 否 | 见 Schema |
| query | `page` | `integer` | 否 | 页码。最小 1。默认 `1` |
| query | `pageSize` | `integer` | 否 | 每页条数。最小 1，最大 100。默认 `20` |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `TaskPage`。

```json
{
  "items": [
    {
      "id": "00000000-0000-4000-8000-000000000006",
      "type": "file-index",
      "status": "queued",
      "stage": "queued",
      "progress": 0,
      "resourceRef": {
        "type": "file",
        "id": "00000000-0000-4000-8000-000000000005"
      },
      "resultRef": null,
      "error": null,
      "retryable": false,
      "attempt": 1,
      "createdAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z",
      "finishedAt": null,
      "file": {
        "id": "00000000-0000-4000-8000-000000000005",
        "libraryId": "00000000-0000-4000-8000-000000000002",
        "folderId": "00000000-0000-4000-8000-000000000003",
        "name": "混合检索.pdf",
        "mediaKind": "pdf",
        "mimeType": "application/pdf",
        "sizeBytes": 24576,
        "sourceKind": "upload",
        "uploadedAt": "2026-11-27T06:00:00Z",
        "updatedAt": "2026-11-27T06:00:00Z",
        "indexStatus": "queued",
        "taskId": "00000000-0000-4000-8000-000000000006"
      }
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "hasNextPage": false
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### GET `/api/tasks/{taskId}` · 查询任务进度

**用途与权限**　上传与异步业务页面轮询，终态按 resultRef 读取业务结果。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`getTask`。`tasks`、`task_attempts`、`files`、`collection_runs`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `taskId` | `Id` | 是 | 见 Schema |

**请求体**　无。

**响应 200**　请求成功。 Schema 为 `Task`。

成功结果

```json
{
  "id": "00000000-0000-4000-8000-000000000006",
  "type": "collection",
  "status": "succeeded",
  "stage": "save",
  "progress": 100,
  "resourceRef": {
    "type": "collection-run",
    "id": "00000000-0000-4000-8000-000000000021"
  },
  "resultRef": {
    "type": "collection-run",
    "id": "00000000-0000-4000-8000-000000000021"
  },
  "error": null,
  "retryable": false,
  "attempt": 1,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:05:00Z",
  "finishedAt": "2026-11-27T06:05:00Z",
  "collectionStats": {
    "successCount": 2,
    "failureCount": 1
  }
}
```

任务失败

```json
{
  "id": "00000000-0000-4000-8000-000000000006",
  "type": "file-index",
  "status": "failed",
  "stage": "parse",
  "progress": 0,
  "resourceRef": {
    "type": "file",
    "id": "00000000-0000-4000-8000-000000000005"
  },
  "resultRef": null,
  "error": {
    "code": "TASK_PROCESSING_FAILED",
    "message": "文件解析未完成。"
  },
  "retryable": true,
  "attempt": 1,
  "createdAt": "2026-11-27T06:00:00Z",
  "updatedAt": "2026-11-27T06:05:00Z",
  "finishedAt": "2026-11-27T06:05:00Z",
  "file": {
    "id": "00000000-0000-4000-8000-000000000005",
    "libraryId": "00000000-0000-4000-8000-000000000002",
    "folderId": "00000000-0000-4000-8000-000000000003",
    "name": "混合检索.pdf",
    "mediaKind": "pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 24576,
    "sourceKind": "upload",
    "uploadedAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "indexStatus": "failed",
    "taskId": "00000000-0000-4000-8000-000000000006"
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

#### POST `/api/tasks/{taskId}/retry` · 重试失败任务

**用途与权限**　仅当前可重试的失败任务进入新尝试。保留任务 ID，递增 attempt。已失效的底层资源不会开启新的尝试。 访问 Cookie。当前账号须拥有相关资源，运维角色同样校验归属。

**操作与数据**　`retryTask`。`tasks`、`task_attempts`、`outbox_events`、`idempotency_requests`。

| 位置 | 参数 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- | --- |
| path | `taskId` | `Id` | 是 | 见 Schema |
| header | `Idempotency-Key` | `string` | 是 | 每次业务操作使用独立键，同一操作重试使用原键。匹配 `\S`。至少 1 字符，最多 255 字符 |

**请求体**　无。

**响应 202**　请求成功。 Schema 为 `TaskEnvelope`。

```json
{
  "task": {
    "id": "00000000-0000-4000-8000-000000000006",
    "type": "file-index",
    "status": "queued",
    "stage": "queued",
    "progress": 0,
    "resourceRef": {
      "type": "file",
      "id": "00000000-0000-4000-8000-000000000005"
    },
    "resultRef": null,
    "error": null,
    "retryable": false,
    "attempt": 2,
    "createdAt": "2026-11-27T06:00:00Z",
    "updatedAt": "2026-11-27T06:00:00Z",
    "finishedAt": null,
    "file": {
      "id": "00000000-0000-4000-8000-000000000005",
      "libraryId": "00000000-0000-4000-8000-000000000002",
      "folderId": "00000000-0000-4000-8000-000000000003",
      "name": "混合检索.pdf",
      "mediaKind": "pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 24576,
      "sourceKind": "upload",
      "uploadedAt": "2026-11-27T06:00:00Z",
      "updatedAt": "2026-11-27T06:00:00Z",
      "indexStatus": "queued",
      "taskId": "00000000-0000-4000-8000-000000000006"
    }
  }
}
```

**错误**　400 `MALFORMED_REQUEST` · 401 `SESSION_REQUIRED` / `ACCESS_EXPIRED` · 403 `FORBIDDEN` / `INVALID_ORIGIN` · 404 `NOT_FOUND` · 409 `TASK_NOT_RETRYABLE` / `IDEMPOTENCY_CONFLICT` / `REQUEST_IN_PROGRESS` · 422 `VALIDATION_ERROR` · 429 `RATE_LIMITED` · 500 `INTERNAL_ERROR` · 503 `SERVICE_UNAVAILABLE`。

## 5. 可复用请求类型与特殊返回

| Schema | 字段和条件 |
| --- | --- |
| `Scope` | `kind=library` 必填 `libraryId`。 `kind=folder` 另必填 `folderId`。 `kind=file` 另必填 `fileId`。三种 ID 均为字符串，关联须属于同一知识库和用户 |
| `QuestionSource` | 接受 `Scope` 的三种变体，或 `{kind:"topic",text:string}`。text 裁剪后必填 |
| `Locator` | `page` 使用正整数 `pageNumber`，可选 4 个坐标值。 `slide` 使用正整数 `slideNumber`。 `section` 至少有非空 `heading` 或正整数 `paragraph`。 `time` 使用非负整数 `startMs,endMs`，结尾须大于起点 |
| `CitationDetail` | 可用引用返回 `id,status,fileId,fileName,excerpt,locator,libraryId,folderId`。不可用时仅返回 `id,status` |
| `Answer` | 单选有 `selectedOptionId`，录音有 `durationMs,transcriptStatus,transcriptText,taskId`。两种都返回答案 ID、快照题 ID、版本和提交时间 |
| `QuestionSet` | `savedAt` 为 null 时未保存，已保存列表中时间非空。`resume` 在无可恢复场次时为 null |
| `InterviewReport` | 报告生成完成前返回任务状态，评分和反馈为空。逐题 `status` 为 `evaluated/unanswered/transcription_failed`，分数、转写或反馈缺失时为 null |

问答 SSE 用 `QA_GENERATION_FAILED`、`QA_SOURCE_UNAVAILABLE`、`QA_UPSTREAM_UNAVAILABLE` 表示流内失败，前端从当前轮次错误及历史恢复。后端把授权范围内实际使用的文件和索引版本写入引用。稿件在版本冲突时重新读取文档。面试交卷冻结已生效答案版本，报告仅使用这些版本。 [技术架构](technical-architecture.md) · [数据库设计](database-design.md)

## 6. 文件上传与异步任务

上传顺序为对象入库、业务记录和 Outbox 同事务提交、派发处理。任务状态为 `queued/running/succeeded/failed`。进度未知时为 `null`，完成时返回 `resultRef`，失败时返回 `error` 和 `retryable`。任务错误码为 `TASK_INPUT_UNAVAILABLE`、`TASK_PROCESSING_FAILED`、`TASK_UPSTREAM_UNAVAILABLE`。客户端用任务 ID 轮询，刷新可按业务资源找回任务。文件摘要仅在文件仍可读时提供，采集结果可包含成功和失败数量。

| 类型 | 阶段值（均允许 queued） | resourceRef → resultRef | 成功结果读取 |
| --- | --- | --- | --- |
| `file-index` | parse, segment, chunk, embed, index | file → file-index-version | 用 `resourceRef.id` 读取文件详情。文件活动索引可用时 `indexStatus=ready` |
| `collection` | interpret, search, extract, clean, save | collection-run → collection-run | 用批次 ID 调用 `listCollectedArticles` 的 `jobId` |
| `markdown-generation` | generate, save | markdown-generation-run → markdown-document | 用 `resultRef.id` 读取稿件 |
| `question-generation` | generate, validate, save | question-generation-run → question-set | 用 `resultRef.id` 读取题单 |
| `audio-transcription` | submit-asr, poll-asr, save | interview-answer-version → answer-transcript | 回查原场次详情，使用快照题 ID 和答案版本取得当前转写 |
| `interview-report` | wait-transcripts, score, generate, save | interview-session → interview-report | 用 `resourceRef.id` 读取场次报告 |

## 7. 待确认规则

| 编号 | 议题 | 对接边界 |
| --- | --- | --- |
| `P0-01` | 账号名称唯一性和历史迁移 | 确认用户名大小写归一与存量重名处置。线协议允许 409 USERNAME_TAKEN，归一规则待迁移评审。 |
| `P1-01` | 知识库和目录删除 | 确认非空资源是否支持级联以及回收策略。已有的删除路径草案只覆盖空库、空目录，相关操作标记待确认。归属和引用撤销要求适用于任一策略。 |
| `P1-02` | 目录与文件更多操作 | 确认编辑知识库、重命名、移动和文件删除是否进入当前版本，跨库移动是否需要单独设计。候选契约只定义同库移动。 |
| `P1-03` | 上传及媒体配置 | 确认具体 Office、视频与录音 MIME 白名单、文件和录音大小或时长、对象保留时间和签名有效期。OpenAPI 对文件字段保留二进制类型，服务端须识别实际格式。 |
| `P1-04` | 问答范围切换 | 确认同一会话何时允许切换默认范围，是否允许跨库覆盖。每轮保存实际授权范围。客户端在确认前使用会话默认范围。 |
| `P2-01` | 采集和整理限制 | 确认候选数量默认值及上限、超长文本和批量素材限制、采集 URL 支持范围。当前契约只定义可从资料确认的结构校验。 |
| `P2-02` | 文章版本管理与入库 | 稿件版本历史、恢复与直接入库的 UI 范围和覆盖规则待定。核心契约含版本检查和保存，只在候选接口定案后启用对应操作。 |
| `P2-03` | 文章删除全部口径 | 资料显示体验模式删除全部独立于搜索。需确认生产是否采用全部有效稿件范围，含筛选结果时另行定义。选中删除的 ID 语义可直接对接。 |
| `P2-04` | 生成稿件公开到列表的时机 | PRD 要求生成稿件可编辑并进入管理流程。沿用现有草案的同一稿件 ID，列表是在 AI 生成后出现还是首次显式保存后出现待确认。 |
| `P3-01` | 题单保存时机及独立来源 | PRD 要求保存题单，体验生成即保存。确认生产生成后自动保存还是由用户保存，以及网页、单篇、视频是否需要独立选择类型。首版业务范围由库、目录、文件和主题承载。 |
| `P3-02` | 出题限制和面试保留 | 1–8 题、双题型至少 2 道和三档难度来自当前前端设计。生产题量是否调整，零题能否交卷、退出是否显式放弃、录音留存和评分量表待确认。 |
| `GEN-01` | 对接配置值 | Cookie 名称、幂等键和记录保留期、分页默认值等协议参数需在联调中核对。OpenAPI 采用既有分页草案值并给出 Cookie 集成命名，变更须双方同步相同契约。 |

手动保存题单若获确认，数据库需允许生成后的 `saved_at` 为空，待保存成功后写入。知识库和目录删除、文件维护、稿件版本与入库，以及手动保存题单在 OpenAPI 中保留候选契约。最终评审将决定这些操作何时纳入可交付接口。 [页面清单](page-inventory.md) · [数据库设计](database-design.md)
