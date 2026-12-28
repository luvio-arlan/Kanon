# KANON 自部署（Docker）

> 一台机器、一条命令：`postgres:16` + 一次性迁移 + 应用。不依赖 Vercel 和 Neon。托管生产环境见 [README.md](README.md)。

## 1. 前置

- Docker 24+（含 Compose v2），构建机内存 ≥ 4 GiB（Next.js 16 构建在 ≤ 2 GiB 上会 OOM）。
- 构建阶段需要外网：Docker Hub（`node:22`、`postgres:16`）、npm registry、`fonts.googleapis.com`（`next/font` 在构建时内嵌字体，运行时不再请求）。

## 2. 启动

```bash
cp deploy/self-host.env.example .env   # 填写所有必填项，密钥用 openssl rand -hex 32
docker compose up -d --build
curl -sS http://localhost:3000/api/health
```

启动顺序由 Compose 保证：

1. `db` 首次初始化空数据卷时运行 [`docker/initdb/10-kanon-app-role.sh`](docker/initdb/10-kanon-app-role.sh)，用 [`rls-provision-app-role.sql`](rls-provision-app-role.sql) 创建 `NOBYPASSRLS` 的 `kanon_app` 角色。
2. `migrate` 以库属主 `kanon` 执行 `pnpm db:migrate --seed`（expand-only，带咨询锁，可重复执行），成功退出后才启动应用。
3. `app` 以 `kanon_app` 连接，`KANON_ENV=production`、`KANON_RUNTIME_MIGRATIONS=off`：主密钥必填、禁用本地开发密钥回退、健康检查对 RLS 姿态从严。

健康检查应返回 `status: "healthy"`、`db.bypassRls: false`、`db.rlsFailClosed: true`。

## 3. 日常操作

```bash
# 邀请码（只打印一次明文与注册链接，链接前缀取 KANON_APP_URL）
docker compose run --rm migrate invite:create --uses 1 --days 14 --note "<备注>"

# 升级：拉取新代码后重建；migrate 会先补齐新迁移
git pull && docker compose up -d --build

# 定时任务：宿主机 crontab 每小时触发一次（行情、SEC 轮询、纪律提醒）
0 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/internal/jobs/tick

# 备份
docker compose exec -T db pg_dump -U kanon kanon | gzip > kanon-$(date +%F).sql.gz
```

- 会话 Cookie 在生产模式下带 `Secure`：通过 `http://localhost` 访问可以直接用，其他主机名必须放在 HTTPS 反向代理之后，并设置 `KANON_TRUST_PROXY=1`。
- 不要轮换 `KANON_CREDENTIALS_MASTER_KEY`，除非同时把旧值放进 `KANON_CREDENTIALS_MASTER_KEY_PREV`，否则已保存的 BYOK 密钥和 TOTP 无法解密。
- 容器内报 `EAI_AGAIN`（SEC 同步失败、IC 降级为本地引擎）说明 Docker 内置 DNS 没有上游，常见于宿主机走 TUN 代理。在仓库根目录新建 `docker-compose.override.yml`，为 `app` 指定可达的 DNS（如 `dns: ["223.5.5.5"]`）后重启。

## 4. 运行时外网依赖

| 用途            | 主机                                                                       | 缺失时                            |
| :-------------- | :------------------------------------------------------------------------- | :-------------------------------- |
| SEC 财报与 XBRL | `www.sec.gov`、`data.sec.gov`                                              | 无法拉取新财报；已缓存的仍可用    |
| 行情            | `query1.finance.yahoo.com`（默认，仅限个人使用）或 Polygon / FMP / Finnhub | 价格与纪律提醒停止更新            |
| 大模型          | 所配置的服务商，如 `api.deepseek.com`、`dashscope.aliyuncs.com`            | 回退到确定性分析器，IC 不调用模型 |

## 5. 国产模型

服务端密钥走 OpenAI 兼容接口（`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `KANON_OPENAI_MODEL`）；用户也可以在设置里以 `openai_compatible` 自带密钥。生产模式只允许 `https` 公网端点。

| 服务商           | `OPENAI_BASE_URL`                                        | 模型             |
| :--------------- | :------------------------------------------------------- | :--------------- |
| DeepSeek         | `https://api.deepseek.com/v1`                            | `deepseek-flash` |
| 通义千问（国际） | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | `qwen-plus`      |
| 通义千问（北京） | `https://dashscope.aliyuncs.com/compatible-mode/v1`      | `qwen-plus`      |

各家对 JSON 输出和思考开关的写法不同，由 `packages/ai/src/models` 统一处理。除 DeepSeek 外，其他服务商只用模拟响应测过，尚未跑在线评测。

`pnpm eval:live` 结果（4 例在线 Golden IC：数值溯源 ×2、拒绝荐股、提示词注入；另含 11 例离线评分器与 FTS 召回）：

| 日期       | 请求模型         | 实际模型（API 返回）                     | 结果 | 每例 tokens（输入 / 输出） |
| :--------- | :--------------- | :--------------------------------------- | :--- | :------------------------- |
| 2026-12-07 | `deepseek-flash` | `deepseek-flash`                         | 4/4  | 395–473 / 288–419          |
| 2026-12-07 | `deepseek-chat`  | `deepseek-flash`                         | 4/4  | 370–448 / 127–203          |
| —          | `qwen-plus`      | 未跑在线评测（同一兼容路径，价格已登记） | —    | —                          |

端到端验收（2026-12-07，干净数据卷，`docker compose up`）：健康检查 `healthy` 且 `db.bypassRls: false`、`db.rlsFailClosed: true` → 52 个迁移由库属主执行 → 邀请码注册成功，重复使用与无邀请码分别返回 `INVITE_INVALID`、`INVITE_REQUIRED` → 建档 → IC Agent 9 步工具 + DeepSeek 综合连续 3 次成功（22–28 秒），Ask IC 1.7 秒返回带引用的回答。

复现：

```bash
OPENAI_API_KEY=<key> OPENAI_BASE_URL=<base> KANON_OPENAI_MODEL=<model> pnpm eval:live
```
