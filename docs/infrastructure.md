# 单机基础设施

在仓库根目录执行以下命令，使用支持 `--wait` 的 Docker Compose v2 或更高版本。常驻服务分别使用命名卷、就绪检查和 `unless-stopped` 重启策略。容器通过项目内部网络 `infra` 的服务名通信。宿主机入口通过 `local-access` 网络发布，仅绑定到 `127.0.0.1`。

| 服务 | 容器内地址 | 宿主机端口 | 卷内数据 |
| --- | --- | --- | --- |
| PostgreSQL 16 + pgvector | postgres:5432 | 15432 | 数据库、扩展和索引 |
| Redis 专用 Celery broker | redis-broker:6379 | 16379 | AOF 队列数据 |
| Elasticsearch 8.17 + IK | elasticsearch:9200 | 19200 | 全文索引及集群状态 |
| RustFS | rustfs:9000 | 19000 | 私有桶、对象及元数据 |
| Prometheus | prometheus:9090 | 仅内部网络 | 指标时间序列和 WAL |
| Grafana | grafana:3000 | 13000 | 账号、仪表盘及设置 |

## 可视化管理界面

| 界面 | 本机地址 | 登录与查看数据 |
| --- | --- | --- |
| Kibana 8.17 | http://127.0.0.1:15601 | 使用 `elastic` 和 `ELASTIC_PASSWORD`。在「堆栈管理 → 索引管理」查看索引。有业务索引后创建匹配名称的数据视图，在 Discover 中查看文档及字段。 |
| pgAdmin 4 | http://127.0.0.1:15050 | 使用 `PGADMIN_EMAIL` 和 `PGADMIN_PASSWORD` 登录。展开预置的 Zhiyu PostgreSQL，首次连接时输入 `POSTGRES_PASSWORD`。从数据库的 Schemas → public → Tables 查看表。 |
| RedisInsight | http://127.0.0.1:15540 | 首次打开时按界面提示确认使用设置，然后打开预配置的 Zhiyu Broker，从 Browser 浏览键。 |
| RustFS 控制台 | http://127.0.0.1:19001/rustfs/console/ | 使用 `RUSTFS_ACCESS_KEY` 和 `RUSTFS_SECRET_KEY` 登录，从 Buckets 查看桶及对象。 |
| Grafana | http://127.0.0.1:13000 | 使用 `GRAFANA_ADMIN_USER` 和 `GRAFANA_ADMIN_PASSWORD` 登录，在 Explore 中选择 Prometheus 查询指标。 |

表中的密码变量均位于根目录的本地 `.env`。Kibana、pgAdmin 和 RedisInsight 使用独立命名卷。一次性任务 `kibana-setup` 在 Elasticsearch 就绪后配置内置服务账号 `kibana_system`，正常完成时退出码为 0。

## 首次启动

在 PowerShell 执行 `Copy-Item .env.example .env`，填写 PostgreSQL、Redis、Elasticsearch、RustFS 和 Grafana 各自独立的随机密码，并填写模板中的 pgAdmin 登录密码、Kibana 服务密码和加密密钥、RedisInsight 加密密钥。各加密密钥使用独立的至少 32 字符随机值，重启时沿用原值。Redis 使用内置账号 `default`，Elasticsearch 使用内置账号 `elastic`。本地环境文件已加入 Git 忽略规则。宿主机端口可在该文件中修改。

```powershell
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T rustfs sh /opt/create-bucket.sh
docker compose ps
```

首次构建会下载与 Elasticsearch 同版本的 IK 插件。建桶脚本使用 S3 签名，可以重复执行；新桶使用默认私有访问权限。通过 `http://127.0.0.1:13000` 登录 Grafana，Prometheus 数据源已配置。Prometheus 采集自身指标，并通过 `http://prometheus:9090/api/v1/otlp/v1/metrics` 接收 OpenTelemetry 的 OTLP/HTTP 指标。

根目录的 `.env` 供 Compose 读取。宿主机运行 FastAPI 或 Alembic 时，将使用实际账号、密码和映射端口的 `DATABASE_URL` 配置到后端进程环境或 `backend/.env`。容器化客户端使用表中的服务名和容器端口。连接串中的密码需按 URI 规则编码。PostgreSQL、Elasticsearch 和 Grafana 在空卷初始化凭据。已有卷轮换密码时需同步更新服务内账号和客户端配置。

## 日常操作

| 操作 | 命令 |
| --- | --- |
| 启动或应用配置变更 | `docker compose up -d --build --wait` |
| 查看健康状态和端口 | `docker compose ps` |
| 跟踪全部日志 | `docker compose logs --tail 100 -f` |
| 跟踪单个服务 | `docker compose logs --tail 100 -f postgres` |
| 停止容器，保留数据 | `docker compose stop` |
| 移除容器和网络，保留数据 | `docker compose down` |

再次启动会复用同一 Compose 项目的命名卷。`down -v` 会删除这些卷及数据。

## 检查 pgvector

新卷首次启动时，PostgreSQL 在 `POSTGRES_DB` 指定的数据库中执行 `CREATE EXTENSION IF NOT EXISTS vector`。健康检查使用配置的账号经 TCP 登录目标库，执行向量距离运算。

```powershell
docker compose exec postgres sh -c 'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

在该会话中执行以下查询。第一条应显示扩展名和版本，第二条应返回 `5`。

```sql
SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';
SELECT '[0,0]'::vector <-> '[3,4]'::vector AS distance;
```

如果复用已有数据卷且目标库缺少扩展，以有权限的角色在上述会话中执行 `CREATE EXTENSION IF NOT EXISTS vector;`，再运行两条查询。操作保留已有数据。
