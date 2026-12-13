# KANON — 落地路线图（2026-12 → 2027-03）

> 起草：2026-12-06 · 方向见 [STRATEGY.md](STRATEGY.md) · 本文是执行手册：每个工作包（WP）都能在一个新会话里独立开工、独立交付。

## 0. 精华

1. **卡农只做两件事**：创始人自用的研究与纪律系统；邀请制小圈子试用，作为进入券商 AI 产品 / 量化岗位、以及远期机构销售的作品。
2. **永远不做**：面向大陆公众收费、公开荐股、代客下单、杠杆策略、在没有机构需求前做 A 股管线。
3. **真实使用驱动开发**：摩擦日志 → 每周修复，不凭想象加功能。
4. **每个能力都要留证据**：测试、评测、文档，能在 10 分钟演示里讲清楚。

## 1. 每个工作包的执行规则

- 开工前读 [AGENTS.md](../AGENTS.md) 和 [CODEBASE_MAP.md](CODEBASE_MAP.md)；完工后执行 AGENTS.md 第 4 节的完整交付循环（check → test → eval → build → test:api → test:e2e → 推送 → 部署 → 验证 `/api/health`）。
- 新表、新路由、新埋点：按 [AGENTS.md](../AGENTS.md) 第 4 节「Change Recipes」执行；下一个迁移编号看 [CODEBASE_MAP.md](CODEBASE_MAP.md) 里的 latest。
- 新 API 路由：会被 `pnpm test:api` 动态盘点；README、AGENTS.md、PRD 中的路由数与表数要同步更新。
- 合同放在 `packages/core/src/contracts/`，纯数学放在 `packages/core/src/math/`，客户端请求一律走 `kanonFetch`。
- 一个 WP 一次提交（或一组相关提交），提交后直接推送 main。

## 2. 里程碑

| 周次       | 里程碑          | 工作包                              |
| :--------- | :-------------- | :---------------------------------- |
| 第 1–2 周  | M1 可以邀请朋友 | WP1 邀请制注册 · WP2 摩擦日志       |
| 第 3–4 周  | M2 可以演示     | WP3 纪律提醒扩展 · WP4 演示套件     |
| 第 5–8 周  | M3 量化能力证明 | WP5 策略法证实验室（5a → 5b → 5c）  |
| 第 9–12 周 | M4 机构就绪     | WP6 自部署与国产模型 · WP7 职业材料 |
| 每周       | 持续            | 摩擦日志分诊与修复（第 4 节）       |

## 3. 工作包

### WP1 邀请制注册（已交付 2026-12-06）

- **现状**：`apps/web/src/app/api/auth/register/route.ts` 开放注册（+86 手机号）。`org_invitations` 只管组织邀请，不管注册。
- **改动**：
  - 新表 `signup_invites`：`code_hash`、`created_by`、`max_uses`、`used_count`、`expires_at`、`revoked_at`、`note`。只存哈希，不存明文。只能在 `withSystemDb("auth_bootstrap")` 上下文读写。
  - 环境变量 `KANON_SIGNUP_MODE=invite|open`，**未设置时按 invite 处理**（fail-closed）。
  - `RegisterRequestSchema` 增加 `inviteCode`。注册路由在 `registerUser` 的同一事务内校验邀请码，并原子递增 `used_count`。
  - 注册表单增加邀请码字段，支持从 `?invite=` 预填。没有邀请码时显示「仅限邀请」，不做多余说明。
  - 脚本 `pnpm invite:create --uses 1 --days 14 --note "<备注>"`：通过 `DATABASE_URL_MIGRATE` 写库，只打印一次明文邀请码和完整注册链接。
  - 官网 `marketing/` 的注册入口改为登录入口。
- **验收**：
  - 生产环境下，不带邀请码返回 403 `INVITE_REQUIRED`；过期、作废、用尽的邀请码都会被拒绝。
  - 并发测试：一个单次邀请码同时发起两个注册，只有一个成功。
  - e2e 的注册路径改为使用测试邀请码，或在测试环境设置 `KANON_SIGNUP_MODE=open`。

### WP2 摩擦日志（应用内反馈，已交付 2026-12-06）

- **目的**：创始人自用的摩擦记录和朋友试用的反馈，汇入同一个地方。
- **改动**：
  - 命令面板增加「记一笔」，配一个全局快捷键（与现有快捷键不冲突）。点开是一个只有单个文本框的小面板，自动附带上下文：路由、标的 ID、所在步骤、构建号、视口尺寸。
  - 新表 `feedback_notes`：`user_id`、`route`、`context_json`、`body`、`status`（open / fixed / wontfix）、`created_at`。RLS 按用户隔离。
  - 新路由 `POST /api/feedback`，做 CSRF、限流、4 KB 正文上限。
  - 脚本 `pnpm feedback:export`：在系统上下文下导出全部 open 状态的条目，生成 Markdown，供每周分诊使用。
- **验收**：用户只能读写自己的反馈；导出脚本按路由分组，并附带上下文。

### WP3 纪律提醒扩展（自用，已交付 2026-12-06）

- **现状**：`alert_rules.kind` 已支持 `price_hurdle`、`pe_band_breach`、`forecast_due`、`form8k_redflag`，配有收件箱（`/api/inbox`）、日历订阅和定时任务（`/api/internal/jobs/tick`）。`kind` 是 text 列，确认没有 CHECK 约束后，新增类型不需要迁移。
- **新增四类规则**：
  - `irr_ladder_entry`：价格进入 Step 4 的 IRR 买点阶梯（复用 `math/hurdle-ladder.ts`）。
  - `kpi_falsified`：Step 2 的机读 KPI 证伪规则翻转为「削弱」。
  - `position_limit_breach`：单票权重超过仓位上限。
  - `review_overdue`：财报发布后 N 天仍未完成季度复盘。
- **决策闭环**：
  - 收件箱的每条提醒提供两个操作：
    - 「已执行」：跳转到预填好的交易台账表单，用户仍然自己去券商下单。
    - 「忽略」：必须填写理由。
  - 两种选择都写入不可篡改的决策记录（新表 `discipline_decisions`），供认知校准模块统计「忽略纪律」的事后结果。
- **约束**：同一规则同一天只触发一次；提醒文案只陈述事实（「价格进入 20% IRR 区间」），不出现「建议买入」。
- **验收**：每类规则有单元测试和一条 tick 集成测试；决策记录不可修改。

### WP4 演示套件（已交付 2026-12-06）

- **改动**：
  - 脚本 `pnpm demo:seed`：创建一个演示账号，内含 3 份完整研究档案（复用公开样本数据），覆盖五步画布、估值、IC Agent 记录、交易台账和季度复盘。
  - `docs/demo/DEMO_SCRIPT.md`：10 分钟演示脚本。一条主线讲完一个标的：建档 → 预期差 → 财务法证 → Reverse-DCF → IC 质询 → 纪律与 IC Memo。每一步写清「点哪里、说什么、证明了什么」。
  - `docs/demo/CASES.md`：五项能力各一页，分别是幻觉控制、合规权限、金融数据工程、量化素养、工程纪律。每页写问题、做法，以及可以点开的代码和测试证据链接。
- **验收**：在干净的数据库上运行 `pnpm demo:seed` 后，可以完整走完演示脚本，不出现空态或报错。

### WP5 策略法证实验室（已交付 2026-12-07）

- **现状**：
  - 日线数据 `packages/ai/src/market/daily-bars.ts`（Yahoo / Polygon，含拆股和分红）。
  - 时点一致的 SEC 数据抽取 `packages/ai/src/sec/pit/pit-facts-extractor.ts`。
  - 可复用的数学模块：`math/performance/`（TWR、回撤）、`math/simulation/`（可复现随机数）、`math/sensitivity-matrix.ts`。
- **5a 纯数学**（`packages/core/src/math/backtest/`）：
  - 日频事件循环：现金、佣金（bps）、滑点（bps）、分红再投、拆股调整。
  - 策略：
    - `dca`：定投。
    - `value_averaging`：价值平均。
    - `periodic_rebalance`：定期再平衡。
    - `valuation_band`：按时点一致的 PE / FCF 收益率区间加减仓。
    - `thesis_rule`：按用户自己的 IRR 阶梯买卖。
  - 指标：CAGR、波动率、最大回撤、Sharpe、Sortino、换手率。
  - 诚实性检验：
    - walk-forward 滚动切分。
    - Deflated Sharpe Ratio（Bailey & López de Prado, 2014）。
    - 回测过拟合概率 PBO（CSCV 方法）。
    - 试验次数计数：同一组实验里跑过的每一组参数都计入。
  - 杠杆镜像：只展示「同一策略加 2 倍杠杆的历史回撤和爆仓概率」作为警示，配置里不存在任何杠杆、融资或做空参数。
  - Golden 测试：
    - 定投结果与手算一致。
    - DSR 与论文算例一致。
    - 对纯噪声策略族，PBO 显著偏高。
    - 无前视属性测试：基本面在申报日 `filed` 之前不可见。
- **5b 数据与 API**：
  - ~~新表 `price_bars_cache`~~：改为复用已有共享仓库 `price_bars_daily`（拆股调整收盘价 + `corporate_actions` 分红），每次运行在 `backtest_runs.price_source` 记录数据来源。
  - 新表 `backtest_runs`：配置、实验组 ID、指标，RLS 按用户隔离。
  - 新路由 `POST /api/lab/backtests`（运行并保存）、`GET /api/lab/backtests/[id]`。
  - 合同放在 `contracts/backtest-contracts.ts`。
- **5c 界面**：
  - 新 feature slice `apps/web/src/features/strategy-lab/`，页面 `/lab`。
  - 页面内容：策略配置、净值曲线、成本拆解，以及「诚实面板」：DSR、PBO、试验次数、参数敏感度热力图（复用 5×5 敏感度组件）。
- **守卫**：新增一条 L1 静态守卫，回测配置的 schema 中禁止出现 `leverage`、`margin`、`short` 等字段。同时把「不提供杠杆策略回测执行」写入 PRD 非目标。
- **数据授权**：Yahoo 仅限个人使用；Polygon 遵守所购套餐条款；不向第三方再分发原始价格数据。

### WP6 自部署与国产模型（已交付 2026-12-07）

- **交付说明**：
  - 生产姿态开关从 `VERCEL_ENV` 扩展为 `isProductionDeployment()`（`VERCEL_ENV=production` 或 `KANON_ENV=production`），自部署同样强制主密钥、禁用开发密钥回退、RLS 健康从严。
  - Compose 三个服务：`db`（首次初始化创建 `kanon_app`）→ `migrate`（库属主 `db:migrate --seed`）→ `app`（`kanon_app` + `KANON_RUNTIME_MIGRATIONS=off`）；同一 `tools` 镜像执行 `invite:create`。
  - 国产模型：DeepSeek 在线评测 4/4 通过；通义千问已登记价格与接入地址，按创始人决定暂不跑在线评测（同一 OpenAI 兼容路径）。
  - 验收中发现：IC Agent 综合在 DeepSeek 上被 2400 输出 token 上限截断（实测需 3.6–4.1k），且降级原因一律误报为「超时」。上限提到 6144、提示词限制每字段 200 字，降级原因区分超时 / 超长 / 结构校验失败；修复后连续 3 次成功。

- **自部署**：
  - `next.config` 在 `KANON_STANDALONE=1` 时输出 `standalone`，不影响 Vercel。
  - `Dockerfile`（多阶段构建）+ `docker-compose.yml`（postgres:16 + 应用）。启动时执行迁移，并运行 `deploy/rls-provision-app-role.sql` 配置 `kanon_app` 角色。
  - 提供 `.env.example`。
  - 文档 `deploy/SELF_HOST.md`，写明需要外网的部分（SEC EDGAR、行情源、大模型 API）。
- **国产模型**：
  - BYOK 已支持 `openai_compatible`，默认模型是 `deepseek-chat`。
  - 用 `pnpm eval:live` 分别跑通 DeepSeek 和通义千问（DashScope 兼容模式），把结果表写进 `deploy/SELF_HOST.md`。
  - 补齐模型价格注册表。
- **验收**：在一台干净的机器上执行 `docker compose up`，然后依次完成：健康检查通过 → 用邀请码注册 → 建档 → 用 DeepSeek 密钥跑完一次 IC。

### WP7 职业材料与公开写作（初稿已交付 2026-12-12）

- **交付说明**：三篇文章初稿与项目一页纸在 [`docs/writing/`](writing/PORTFOLIO.md)，素材全部来自仓库代码、测试与评测基线；待创始人修改后发布。演示视频与 Python notebook 尚未开始。

- **三篇技术文章**（Claude 起草，创始人修改并发布；只谈工程与方法，不谈个股观点）：
  1. 让大模型不编数字：逐句数值溯源 + 28 例对抗评测。
  2. 54 张表的 fail-closed 多租户 RLS。
  3. 你的回测为什么在骗你：时点一致数据与 Deflated Sharpe（WP5 完成后写）。
- **量化方向补充**（可选）：用 Python notebook 复现 WP5 的一个实验，作为统计与因子研究能力的辅证。
- **个人项目页**：一页纸，链接到演示视频、CASES.md 和文章。

## 4. 每周节奏

- **周一，新开一个会话**：运行 `pnpm feedback:export`，按严重程度和频率分诊，修复前 3 条，并把条目标记为 fixed 或 wontfix，然后走完交付循环。
- **重复出现两次以上的 bug**：按 AGENTS.md 升级为 L1–L3 守卫，并记录到 `.rules/postmortems.md`。

## 5. 朋友试用流程（创始人执行）

1. M1 完成后，邀请 3–5 位投行或券商的朋友，每人一个单次邀请码。
2. 发出邀请时说明：仅用于个人投资研究；不录入雇主的内幕信息、客户数据或未公开研究；免费，不收集研究内容用于其他用途。
3. 每人做一次 30 分钟屏幕共享，只观察，不讲解，最后问三个问题：
   - 哪一步让你想关掉？
   - 哪个能力你会想在工作里用？
   - 你们公司会怎么采购这类工具？
4. 当天把观察记录写进摩擦日志，问题 3 的回答汇总到 STRATEGY.md 第 5 节。

## 6. 新会话开工模板

> 读 `docs/ROADMAP.md` 的 WP<编号> 和 `AGENTS.md`，按其中的改动与验收标准实现，完成后执行完整交付循环并推送 main。
