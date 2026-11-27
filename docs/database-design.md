# 知屿数据库设计

目标数据层沿用技术架构的 PostgreSQL、SQLAlchemy 2.x、Alembic 和 pgvector。PostgreSQL 保存账号、所有权、业务历史及任务状态。RustFS 保存私有文件与音频，Elasticsearch 提供派生的全文索引，Redis 用作 Celery broker。表、字段和约束为设计基线。 [技术架构](technical-architecture.md) · [页面清单](page-inventory.md) · [API 设计](api-design.md)

## 1. 现有数据与迁移边界

| 来源 | 已核对的数据 | 目标处理 |
| --- | --- | --- |
| 归档 Payload `users`、`knowledge-bases` | 用户名认证、姓名、库名/描述和用户 owner。应用用户与 Admins 分离 | 核查目标环境实际存量后，迁移有效账号与其知识库，保留源到目标的 ID 对照 |
| 归档 Payload `media`、`folders`、`tags` | 模板集合，Media 配置公开读取，缺少目标业务目录和附件所需的租户关系 | 仅在完成内容类型和归属确认后纳入迁移 |
| Vite 本地体验 | 知识库、目录和 Blob 在 IndexedDB。问答、文章、题单和交卷摘要在 localStorage。录音和逐题答案在组件内存 | 首版由用户重新上传需要的资料。浏览器数据导入属于独立评审项 |

[Payload 集合配置](../backend/figma-make/src/payload.config.ts) · [本地知识库](../frontend/src/features/knowledge/services/local-knowledge.ts) · [前端工程分析](frontend-analysis.md)

## 2. 字段与关系约定

- 自有业务资源使用 UUID，事件排序使用时间和 ID 或领域内序号。时间使用 `timestamptz`，API 输出 ISO 8601。默认字段非空，带 `?` 的字段允许为空。
- 当前版本、活动答案等双向引用可先创建主记录及版本，再于同一事务更新指针。非空循环外键在提交时校验。
- `owner_id` 指向 `users.id`。客户端提交业务关联，服务端从会话写入 owner。所有带 owner 的子资源通过组合外键核对父资源 owner。文件与目录进一步核对 `library_id`。组合外键的被引用列建立对应唯一键，例如 `(owner_id,library_id,id)`。
- 表格里的 `timestamps` 代表 `created_at, updated_at`。不可变版本用 `created_at`。软删除表使用 `deleted_at?`，默认读取仅返回有效记录。
- 结构化字段可用 JSONB 存放版本快照、原文定位和 AI 输出。名称、状态与正文用文本，版本、序号、题量和任务进度用整数，文件字节数和媒体时长用 bigint，收藏及可重试标记用布尔值。用户、可见性、可排序状态和多对多关系使用列与关联表。前台 DTO 与表字段逐域对应，凭据、存储键、评分标准和队列内部字段由服务端保留。

| 聚合 | 关系 |
| --- | --- |
| 用户 → 知识库 → 目录/文件 | 用户与库一对多。目录通过父目录递归，文件所在目录可空。文件有多个索引版本和切片 |
| 问答会话 → 消息 → 引用 | 会话一对多轮。每轮绑定用户消息、助手消息和本轮范围，回答可引用多个切片 |
| 采集批次 ↔ 素材 → 稿件 | 一次采集产出多个素材，同一素材可参与多次采集和多篇稿件。稿件有多个版本 |
| 题单 → 场次 → 逐题答案 | 一个题单可开多次面试。场次冻结题目，题目可提交多个答案版本，交卷冻结报告输入 |
| 任务 → 尝试、Outbox | 每项异步业务绑定稳定任务 ID，每次执行单独记录。业务状态与待投递事件同事务 |

## 3. 账号与会话

| 表 | 主要字段 | 唯一性和使用约束 |
| --- | --- | --- |
| `users` | `id, username, username_key, name, password_hash, role, status, timestamps` | `username_key` 唯一。草案按用户名裁剪后小写去重，展示保留原样。Argon2id 密码哈希。角色为 `user/ops_admin`，状态为 `active/disabled` |
| `auth_sessions` | `id, user_id, expires_at, revoked_at?, last_seen_at?, created_at` | 会话索引 `(user_id,expires_at)`，JWT 携带会话 ID。每次鉴权复核会话和当前用户状态 |
| `auth_refresh_tokens` | `id, session_id, token_digest, expires_at, consumed_at?, replaced_by_id?, created_at` | 摘要唯一。刷新事务锁定会话并消耗当前令牌、写入替代令牌。退出撤销整个会话 |

访问 JWT 首版 15 分钟，刷新会话首版 7 天。注册默认 `user`，管理员由部署侧授予。禁用账号、退出或撤销会话后，后续请求失去访问能力。身份检查失败可清除浏览器会话。 [技术架构](technical-architecture.md)

## 4. 知识库、私有对象与检索

| 表 | 主要字段 | 约束 |
| --- | --- | --- |
| `knowledge_bases` | `id, owner_id, name, description?, timestamps, deleted_at?` | 名称裁剪后 1–80，描述最多 240。保留展示名 |
| `folders` | `id, owner_id, library_id, parent_id?, name, timestamps, deleted_at?` | 父目录与子目录同库同 owner，根层父 ID 为空。移动在库级串行校验以阻止直接或间接成环 |
| `storage_objects` | `id, owner_id, bucket, object_key, mime_type, size_bytes, checksum?, state, created_at, deleted_at?` | `(bucket,object_key)` 唯一。状态 `ready/deleting/deleted`。业务事务只绑定可用对象 |
| `files` | `id, owner_id, library_id, folder_id?, original_object_id, name, media_kind, mime_type, size_bytes, source_kind, uploaded_at, updated_at, active_version_id?, deleted_at?` | 库、目录和对象归属一致。活动版本必须属于本文件。文件允许同名。文件字节按私有对象 ID 下载或预览 |
| `file_index_versions` | `id, owner_id, file_id, version, status, parser_name, parser_version, embedding_model, embedding_dimension, markdown_object_id?, structured_object_id?, activated_at?, created_at` | `(file_id,version)` 唯一。记录解析器和 Embedding 版本。状态 `queued/processing/ready/failed/retired` |
| `file_video_segments` | `id, owner_id, index_version_id, ordinal, start_ms, end_ms, segment_object_id?, markdown?, provider_task_id?, status` | `(index_version_id,ordinal)` 唯一，`0 ≤ start_ms < end_ms`。按片段恢复和重试 |
| `document_chunks` | `id, owner_id, library_id, file_id, index_version_id, ordinal, text, locator, created_at` | `(index_version_id,ordinal)` 唯一。定位按 `page/slide/section/time` 区分，可附坐标、段落或起止时间 |
| `chunk_embeddings` | `chunk_id, owner_id, library_id, embedding, created_at` | `chunk_id` 一对一，首版 1024 维。全文库使用相同 chunk ID 和文件/版本标识，索引可从主数据重建 |

- 目录列表按 owner、库和父目录读取。面包屑可用递归查询。目录检索包含子目录，移动文件后以 PostgreSQL 当前目录关系复核检索候选。
- 上传先把原文件写入 RustFS，数据库事务创建对象元数据、文件、待处理版本、任务和 Outbox。回滚遗留对象由过期清理回收。上传任务跟踪解析、切片、向量化和双索引确认。
- 两路索引可查询后切换活动版本。重建失败期间继续提供上一活动版本。检索在返回内容前复查文件可见性和活动版本。库和目录首版按空才允许删除的草案处理，文件先撤销可见性，再清理对象和派生索引。历史引用仍可显示来源失效状态。
- 授权时从资源关系反查对象，签发短期地址。对象删除可延迟到已签地址过期和保留窗口之后。上传业务格式以接口白名单为准。

[技术架构](technical-architecture.md) · [归档知识库结构](../backend/figma-make/src/collections/KnowledgeBases.ts)

## 5. 问答

| 表 | 主要字段 | 约束 |
| --- | --- | --- |
| `qa_conversations` | `id, owner_id, title, scope_kind, library_id, scope_folder_id?, scope_file_id?, timestamps` | 三选一范围。库级两个细分 ID 均空。目录、文件级只填对应 ID，必须属于当前 owner 和库 |
| `qa_turns` | `id, owner_id, conversation_id, ordinal, client_message_id, request_hash, scope_kind, library_id, scope_folder_id?, scope_file_id?, created_at` | `(conversation_id,ordinal)` 与 `(conversation_id,client_message_id)` 唯一。保存本轮实际授权范围 |
| `qa_messages` | `id, owner_id, turn_id, role, content, status, answer_outcome?, model_key?, timestamps` | `(turn_id,role)` 唯一。角色 `user/assistant`，状态 `pending/streaming/completed/failed`。助手结果可为 `answered/insufficient_evidence` |
| `qa_citations` | `id, owner_id, message_id, ordinal, file_id?, index_version_id?, chunk_id?, file_name_snapshot, excerpt, locator, created_at` | `(message_id,ordinal)` 唯一，仅绑定助手消息。保留引用快照和定位类型，展示原文前重新鉴权 |

首问可产生历史标题。会话更新时间反映最近活动。终态正文和引用同事务提交。检索或生成失败时保留用户消息，助手消息进入失败状态。重连可读取消息详情，重复提交使用原有轮次。索引版本更新时可保留旧快照。删除或失权的来源在对外响应中收回跳转和片段，仅保留可识别的失效状态。 [PRD](PRD.md) · [技术架构](technical-architecture.md)

## 6. 采集、整理与稿件

| 表 | 主要字段 | 约束 |
| --- | --- | --- |
| `collection_runs` | `id, owner_id, input_type, input, requested_limit?, success_count, failure_count, timestamps` | `input_type` 为 `url/keywords/goal`，状态取关联任务 |
| `collected_articles` | `id, owner_id, canonical_url, url_key, source, title, summary, body_markdown, published_at?, tags, is_favorite, last_collected_at, timestamps` | `(owner_id,url_key)` 唯一。标签为当前素材的结构化文本数组。保留最近采集时间，按批次展示时取关联记录时间 |
| `collection_run_articles` | `owner_id, run_id, article_id, ordinal, collected_at` | `(run_id,article_id)` 唯一。保存素材与采集批次关系和展示顺序 |
| `markdown_generation_runs` | `id, owner_id, title?, instructions?, focus?, outline?, source_snapshot, document_id?, created_at` | 保存生成输入和生成时来源，任务重试复用同一 run。生成成功绑定单一稿件 |
| `markdown_documents` | `id, owner_id, current_version, generation_run_id?, timestamps, deleted_at?` | `generation_run_id` 非空时唯一。当前版本必须属于稿件 |
| `markdown_document_versions` | `id, owner_id, document_id, version, title, body_markdown, summary?, citations, created_at` | `(document_id,version)` 唯一。保留来源快照、URL 和引用定位。恢复旧版本时追加新版本 |
| `markdown_document_sources` | `owner_id, document_id, article_id, ordinal` | `(document_id,article_id)` 唯一，稿件与素材归属须一致 |

收藏存在个人素材上，列表按用户搜索和分页。自动/手动保存以当前版本为写入前提，成功时追加版本并更新稿件指针。删除稿件采用逻辑删除，素材和同一素材的其他稿件继续可用。批量删除限定当前账号，全部删除按确认时服务端事务中的有效稿件集合执行。 [PRD](PRD.md) · [前后端对接需求](frontend-backend-mapping.md)

## 7. 题单、面试、转写与报告

| 表 | 主要字段 | 约束 |
| --- | --- | --- |
| `question_generation_runs` | `id, owner_id, source_kind, library_id?, folder_id?, file_id?, topic?, question_types, question_count, difficulty, job_role?, focus?, instructions?, context?, question_set_id?, created_at` | 范围关联与 owner 一致。题型、数量及难度校验后入库。每次生成最多产生一个题单 |
| `question_sets` | `id, owner_id, generation_run_id, title, source_snapshot, difficulty, question_count, saved_at, timestamps` | `generation_run_id` 唯一。草案生成成功即进入题单列表 |
| `questions` | `id, owner_id, question_set_id, ordinal, type, prompt, options?, grading_spec?, created_at` | `(question_set_id,ordinal)` 唯一。题型 `short-answer/single-choice`，选项为带稳定 ID 的有序结构，评分标准仅服务端读取 |
| `interview_sessions` | `id, owner_id, question_set_id, title_snapshot, source_snapshot, difficulty, status, current_question_id?, total, started_at, updated_at, completed_at?` | 状态 `in_progress/submitted`。当前题必须属于该场次。未交卷场次可恢复 |
| `interview_questions` | `id, owner_id, session_id, question_id, ordinal, type, prompt, options?, grading_spec?` | `(session_id,ordinal)` 唯一。建立场次时冻结题目，作答接口使用快照题目 ID |
| `interview_answers` | `id, owner_id, session_id, interview_question_id, active_version, submitted_version?, timestamps` | `(session_id,interview_question_id)` 唯一。交卷时填写冻结版本 |
| `interview_answer_versions` | `id, owner_id, answer_id, version, option_id?, audio_object_id?, duration_ms?, created_at` | `(answer_id,version)` 唯一。选项或音频按题型互斥，单选校验快照选项 ID |
| `answer_transcripts` | `id, owner_id, answer_version_id, provider_task_id?, status, transcript_text?, error_code?, timestamps` | `answer_version_id` 唯一。状态 `queued/running/succeeded/failed` |
| `interview_reports` | `id, owner_id, session_id, status, score?, feedback?, per_question?, model_key?, timestamps` | `session_id` 唯一。逐题结果标记未答、转写失败或已评估 |

答案已答数以有效答案版本计数。录音对象入库后可下一题，转写按答案版本更新。重录仅在新对象成功提交时切换活动版本。答案写入和交卷均锁定场次，交卷后锁定答案指针，报告等待已选答案的转写进入终态。提前交卷允许零题或部分答题，重复交卷返回同一场次及报告任务。录音存留周期、删除与报告内容的业务策略待确认。 [技术架构](technical-architecture.md) · [演示面试页](../frontend/src/pages/Interview/index.tsx)

## 8. 任务、幂等与状态恢复

| 表 | 主要字段 | 约束与行为 |
| --- | --- | --- |
| `tasks` | `id, owner_id, type, status, stage, progress?, resource_ref, result_ref?, error_code?, error_message?, retryable, attempt_no, timestamps, finished_at?` | 状态 `queued/running/succeeded/failed`。进度可空或 0–100。多态引用只接受内部按任务类型定义的目标，任务与业务记录同事务绑定 |
| `task_attempts` | `id, task_id, attempt_no, status, provider_task_id?, error_detail?, started_at?, finished_at?` | `(task_id,attempt_no)` 唯一。执行器按尝试号领取和回写，过期尝试无法改变现行状态 |
| `outbox_events` | `id, task_id, attempt_no, event_type, payload, available_at, published_at?, created_at` | `(task_id,attempt_no,event_type)` 唯一。采用至少一次投递，执行器按业务键和版本幂等 |
| `idempotency_requests` | `id, owner_id, operation, key, request_hash, result_ref?, response_status?, expires_at, created_at` | `(owner_id,operation,key)` 唯一。同键不同请求冲突。响应存资源引用，避免持久化签名 URL |
| 工作流检查点 | 独立 checkpoint 表保存 `thread_id, checkpoint_id, checkpoint payload` 等工作流状态 | 协调采集和面试的恢复。前端只通过业务资源和任务查询进度 |

失败任务重试沿用任务 ID，递增尝试号。索引用文件/版本/切片，采集用批次/来源，稿件与题单用生成批次，转写用答案版本，报告用场次做幂等边界。人工重试复用原目标，产出和成功状态以事务提交为准。 [技术架构](technical-architecture.md)

## 9. 索引、迁移与验收

| 读取路径 | 首版索引 |
| --- | --- |
| 登录、会话撤销与刷新 | `users(username_key)`、`auth_sessions(user_id,expires_at)`、`auth_refresh_tokens(token_digest)` |
| 私有库、目录树与文件排行 | 知识库 `(owner_id,created_at,id)`，目录 `(owner_id,library_id,parent_id,updated_at,id)`，文件 `(owner_id,library_id,folder_id,updated_at,id)`，有效记录用部分索引 |
| 问答历史与消息游标 | 会话 `(owner_id,updated_at,id)`，轮次 `(conversation_id,ordinal)`，消息与引用用父 ID + 序号约束 |
| 素材、文章、题单、记录 | 素材 `(owner_id,created_at,id)`，稿件 `(owner_id,updated_at,id)`，题单 `(owner_id,saved_at,id)`，场次 `(owner_id,status,updated_at,id)`、`(owner_id,question_set_id,started_at,id)` |
| 任务、待发事件 | `(owner_id,type,created_at,id)`、有状态筛选时 `(owner_id,status,updated_at,id)`，未发布 Outbox 按 `(available_at,id)` 部分索引 |
| 混合检索 | SQL 范围 B-tree 和 pgvector HNSW 余弦距离，按租户/范围过滤并复核召回。Elasticsearch 按相同 chunk ID 建立全文索引，使用 IK 分词与 BM25 排序，并保留文件名和代码标识精确字段 |

1. P0 创建用户、会话和知识库结构。抽查旧用户名归一化冲突、空 owner 和历史 ID。保留 `source_system/source_id → target_id` 对照，无法验证密码哈希兼容时走密码重置，管理员身份单独初始化。
2. P1 加目录、文件、版本、搜索、问答和任务。验证跨用户、跨库关联，父目录循环，重复投递，索引失败回退与删除后不可见。
3. P2 增量加采集与稿件。验证同用户素材去重、多批次关联、编辑并发冲突、批量删除范围。
4. P3 加题单和面试。验证刷新续练、重录竞态、提前和重复交卷、报告恢复。逐步启用新约束，存量回填与校验后再收紧可空性和唯一性。
5. 切换前以双账号比较来源和目标记录数及关联，演练 PostgreSQL 与 RustFS 恢复，验证全文索引可重建。当前工作为文档静态设计，存量、性能、备份周期、录音留存和删除窗口需在部署与产品评审中核实。
