# KANON — 全球基本面投资逻辑操作系统（PRD v7.0）

> 版本：v7.0（机构买方级深度投研操作系统） | 日期：2026-11-25 | 定位：Linear 级全球基本面深度研究、财务法证与交易纪律操作系统 | 形态：桌面优先 Web 应用

## 1. 品牌定稿、视觉标识与产品定位

- **品牌名称**：`KANON`（中文名：**卡农**）
- **英文 Slogan**：`Conviction, composed.` / `Quiet precision for long-term minds.`
- **中文宣传语**：**在噪音里，谱出自己的确定性。**
- **产品定位**：面向严肃个人价值投资者与买方投研团队的 **基本面投资逻辑操作系统（Investment Thesis OS）**——把听来的观点，炼成自己算出来的底气。
- **视觉气质**：Swiss Editorial（瑞士编辑级极简）+ Apple Natural Titanium（苹果原色钛金属）工业克制，95% 单色中性画布 + 暖珊瑚橙唯一焦点强调色，支持暖白纸面（Light）与暗夜黑曜石（Dark）双主题。

### 硬边界（Non-Goals — 坚决不做什么）

1. 不做实时盯盘 K 线终端或券商下单通道（仅提供按需收盘参考价校准，拒绝盘中噪音）。
2. 不做「直接给买卖建议」的算命聊天框（所有 AI 能力均证据优先、人机共审）。
3. 不做打卡徽章或连击分数游戏化（拒绝虚假安全感）。
4. 不做社交喊单社区（保持独立思考的安静空间）。
5. 不提供杠杆策略回测执行：策略实验室的配置中不存在杠杆、融资、保证金或做空参数（L1 守卫 G52），2× 杠杆仅作为只读的历史回撤与强平概率警示镜像。

### 访问方式

- **仅限邀请注册**：`KANON_SIGNUP_MODE` 未设置时按 `invite` 处理（fail-closed）。注册须携带单次或限次邀请码（`signup_invites` 只存 SHA-256 哈希，过期、作废、用尽一律拒绝），邀请码在创建账号的同一事务内原子扣减；无邀请码返回 `403 INVITE_REQUIRED`。邀请由 `pnpm invite:create --uses --days --note` 生成，链接 `/register?invite=` 自动预填。
- **摩擦日志（记一笔）**：命令面板「记一笔」或全局快捷键 `⌘⇧E` 打开单文本框面板，自动附带路由、标的 ID、所在步骤、构建号与视口尺寸，经 `POST /api/feedback`（CSRF、按用户限流、正文 4 KB 上限）写入 `feedback_notes`（open / fixed / wontfix，RLS 按用户隔离）。每周用 `pnpm feedback:export` 在系统上下文导出全部 open 条目，按路由分组生成 Markdown 供分诊。
- **使用计数**：登录后的页面访问（路由模板，画布带 `?step=`）与命令面板选择在客户端合并，每分钟及页面隐藏时经 `POST /api/telemetry/usage`（CSRF、按用户限流、单批 ≤ 40 条、单条 ≤ 500 次）写入 `usage_counters`（主键 用户 × UTC 日 × 类型 × 名称，原地累加，RLS 按用户隔离）。名称在服务端重新模板化，ID 一律折叠为 `[id]`，不存任何内容。`pnpm feedback:export` 在摩擦日志之后附上近 28 天按名称汇总的次数、人数、活跃天数与最近日期，用于决定下线哪些功能。
- **演示套件**：`pnpm demo:seed [--phone] [--password] [--json]` 创建普通成员演示账号（手机号已注册即失败，不覆盖），写入 MU / NVDA / TSM 三份五步完整档案，并补齐估值、一手资料与指引、文档核验、季度复盘、开放预测、零杠杆台账、纪律规则（仅对该账号评估一次）；IC Agent 记录、一页纸备忘录与反向质询由 `localOnly` 本地确定性引擎生成，不调用外部模型。演示脚本与能力证据见 `docs/demo/`。
- **自部署（WP6）**：`docker compose up` 拉起 `postgres:16` → 库属主执行 expand-only 迁移 → 以 `NOBYPASSRLS` 的 `kanon_app` 启动应用；`KANON_ENV=production` 与 Vercel 生产同等强制主密钥、禁用开发密钥回退、RLS 健康从严。DeepSeek / 通义千问经 OpenAI 兼容网关接入，DeepSeek 通过 `pnpm eval:live`。见 `deploy/SELF_HOST.md`。

## 2. 核心投研闭环（v7.0）

`Smart Ticker 智能建档 → Step 1 商业质量评估 & 预期差/逆向推演（支持直达财务事实/隐含预期） → Step 2 可证伪假设 & 机读 KPI 自动校验 & 反向质询 → Step 3 全球 10-K/20-F 财务法证（多币种/ADR/Q4 反推/Form 4 XML/实际有效税率与含或不含商誉 ROIC）/ 全球手动 5Y 录入 / 多季研究资料库 / 原文精读 / 双向产业链互证 → Step 4 四视角估值工作台（三情景严格校验 + 显式 D&A/维护 CapEx 联动经营模型/SOTP + RONIC Reverse-DCF + 同业倍数区间与历史外推） → Step 5 零杠杆硬闸门 / 交易↔持仓原子联动 / 季度复盘 / 演进 Diff / 一页纸 IC Memo → 离散对数效用半凯利、因子簇压力测试与情绪归因/SPY Alpha 校准`

## 3. 核心能力模块

### 3.1 全局驾驶舱与组合风控（Cockpit & Portfolio）

- **Bento 卡片与赔率矩阵双视图**：支持按默认编号、赔率比、CAGR、安全边际排序，并支持按需一键校准最新收盘参考价（无密钥降级适配）；拿到报价时，卡片、画布顶栏与 IC Agent 的上行空间、赔率与安全边际一律按最新价重算，参考价仅作为第 4 步工作台的可编辑输入；视图 / 筛选 / 排序静默同步为 `?view=&filter=&sort=`，刷新、分享链接或从画布返回都落在原视图。
- **零点击智能建档**：输入代码后失焦即自动识别公司、实时报价、最新 SEC EPS 与 6 个月走势；常用样本与空态一键建档同样先拉取实时报价，绝不使用过期预设价。
- **组合风控、因子簇压力测试与信号雷达（Attention Radar & Factor Stress）**：聚合已配仓位、现金缓冲、赛道集中度（>35% 提醒）、单票超上限提醒与 HHI 集中度，识别隐藏的**真实因子暴露簇**（AI 算力/半导体、云软件久期、利率敏感、消费周期、地缘/ADR 等）并运行宏观压力情景及**离散三情景对数效用半凯利**资金配置阶梯抽屉。
- **纪律提醒与不可修改决策记录（WP3）**：研究收件箱一键「开启纪律提醒」，由 `/api/internal/jobs/tick` 评估四类规则（纯函数位于 `math/discipline`）：`irr_ladder_entry` 价格进入 Step 4 IRR 买点阶梯更高一档、`kpi_falsified` Step 2 机读 KPI 证伪翻转为「削弱」、`position_limit_breach` 账本市值单票权重超过档案仓位上限（无汇率即不估算）、`review_overdue` 10-Q/10-K 发布 N 天（默认 14）后仍无季度复盘。规则可绑定单一标的或覆盖全部在研标的，同一规则对同一标的每日至多触发一次，状态持续不重复提醒；文案只陈述事实，不出现买卖建议。每条纪律提醒提供「已执行」（写入决策后打开预填代码与方向的台账表单，下单仍由用户在券商完成）与「忽略」（必须填写理由），经 `POST /api/inbox/decisions` 写入只增不改的 `discipline_decisions`（RLS 仅允许本人查询与插入，触发器拒绝任何角色的 UPDATE/DELETE/TRUNCATE，同一提醒仅一次决策并记录当时价格），供认知校准统计「忽略纪律」的事后结果。
- **策略法证实验室（WP5，`/lab`）**：`math/backtest` 纯函数日频事件循环（收盘成交、佣金与滑点 bps、拆股、分红可选再投；现金不足不买、无持仓不卖）回测五类零杠杆策略——定投、价值平均、定期再平衡、时点一致 P/E 或 FCF 收益率区间、按用户 IRR 阶梯（目标价 = 退出 P/E × 时点 TTM EPS × 增长，复用 `hurdleEntryPrice`）；基本面快照只在申报日之后可见。指标为现金流中性的 CAGR、波动率、最大回撤、Sharpe、Sortino 与年换手，并与同成本买入持有对照。每次运行同时跑两参数 5×5 邻域，诚实面板给出 Deflated Sharpe（按实验组全部试验计 N 与方差）、CSCV PBO、滚动 walk-forward 样本外 Sharpe 与敏感度热力图（与 Step 4 共用 `HeatGrid`）；2× 杠杆镜像只读展示历史回撤与 252 日强平概率。行情读共享仓库 `price_bars_daily`（缺失、不足或过期才按需同步，绝不合成），运行记录写入用户隔离的 `backtest_runs`（`GET/POST /api/lab/backtests`、`GET /api/lab/backtests/[id]`）。Yahoo 行情仅供个人研究使用，不向第三方再分发原始价格。
- **仓位纪律编辑器与交易台账联动**：在驾驶舱抽屉与 Step 5 画布内直接管理 `watchlist / starter / core / exited` 仓位角色、当前权重、单票上限与持仓成本；记录 `buy / add / trim` 交易动作时支持原子级自动重算持仓权重与加权成本。
- **2–3 只标的并排对比抽屉**：从赔率矩阵勾选 2–3 只标的，在宽幅抽屉中同屏对比买点、CAGR、安全边际、赔率比、成熟度、仓位、核心预期差与未来 18 个月争论。
- **去水分认知校准与 IC 投研周报（Honest Calibration & Weekly Digest）**：零杠杆作为 0/1 硬闸门（不充作虚假加分），基于真实决定的**情绪胜率归因**、**相对 SPY 基准超额 Alpha**、目标价漂移率与季度复盘强化率计算真实投资纪律评分（预测到期 Brier 计分待不可篡改预测账本上线后启用，不以当前价替代到期结局），并一键生成与复制 Markdown 格式周报（`GET /api/portfolio/calibration`）。
- **IBKR Flex 零杠杆导入、跨币种风险拆解与调仓预演**：支持 IBKR Flex CSV/XML 幂等导入与整批冲销（`POST /api/portfolio/import-ibkr`，零杠杆重放闸门与 2 MB 文件上限）；组合风控拆解本地证券波动与外汇波动（`GET /api/portfolio/risk`），并提供交易前调仓风险预演（`POST /api/portfolio/rebalance`，含跨币种 FX `-10d` 历史补齐与诚实覆盖率提示）。
- **数据可携带性与 MCP Server v3**：支持导出全量 `archive.json`（含 `catalysts / quarterlyReviews / copilotOutputs / agentRuns / researchNotes` lossless v3）与 `POST /api/import/thesis`；提供基于 `read` / `read_write` 分级 PAT 的 Streamable HTTP MCP Server v3（12 工具：8 只读 + 4 读写，含版本演进 Diff 与幂等版本化提案提交流程）。

### 3.2 五步引导式研究画布（零丢失草稿引擎）

五步名称（商业质量评估 · 核心假设与催化剂 · 一阶资料印证 · 三情景估值与赔率 · 纪律与备忘录）由 `@kanon/core` 的 `RESEARCH_STEP_META` 统一提供，侧栏、顶栏、翻页、卡片 CTA 与命令面板完全一致；画布内 `[` / `]` 切换标的保持当前步骤。

所有可编辑步骤共享统一的零丢失草稿引擎（`localStorage` 自动备份、12 步撤销、`⌘S` 快捷保存、远端版本同步及切换步骤未保存拦截）：

1. **Step 1 商业质量评估与买方脚手架**：四维商业质量评估 + 市场一致预期 / 核心预期差（Variant Perception）/ 18 个月核心分歧 / 逆向压力推演（Downside Scenario）+ 一键跳转「先看财务事实 → / 先看隐含预期 →」适应非线性的真实研究流。
2. **Step 2 弹性 3–5 条核心可证伪假设（活体 KPI 校验）**：支持增删、排序、绑定**机读 KPI 证伪规则**（按最新 SEC 财务事实自动计算实绩并一键同步强化/削弱状态），以及「反向质询（Counter-Thesis）」一键生成证伪路径并带入 Step 5 离场条件。
3. **Step 3 全球财务法证、多季研究资料库与双向产业链互证**：
   - 14 项法证年度财报解析（支持 10-K 与多币种外企 20-F 自动 FX 折算 + ADR 比例对齐、Q4 单季现金流 `FY - 9M` 反推、Form 4 XML 内部人买卖及 10b5-1 计划识别、ROIC/ROIIC/Rule of 40/Sloan 应计项/Owner FCF/净现金），并支持**全球非美股手动 5Y 财报录入**（`PUT /api/sec/[ticker]`，完整保留原币种精确回填与稀释股本/ADR 换算，按租户隔离写入 `user_sec_overrides`，全链路由 G43 强制租户读取）。
   - **持久研究资料库与指引账本（Research Notes & Guidance Ledger）**：按财报电话会 / 渠道调研 / 行业纪要 / 竞品备忘持续沉淀多季度研究笔记（`GET/POST/PATCH/DELETE /api/theses/[id]/notes`），并直接纳入 BM25 原文检索语料；指引账本支持行内「补齐口径」（含币种/单位与期间）与「录入实际值」（带原文锚点）。
   - **一阶原文精读器（Source Clipper，6 MB 预算 + 去目录噪声）**：支持按「资本开支 / 毛利定价 / 订单库存 / 现金流回购」分类筛选并高亮买方信号词，划词一键摘录至 Step 3 产业链互证或 Step 5 离场条件。
   - **可溯源文档导入（Document Intake）**：支持上传 PDF/Markdown/HTML/纯文本研报与法说会纪要（`GET/POST/PATCH /api/theses/[id]/intake`），解析结构化候选数据点与原始页段摘录，经人机审核一键采纳至研究资料库、管理层指引账本、产业链互证或核心假设。
   - **双向产业链互证与下游信号联动**：支持关联库内其他标的档案，在被关联标的画布中自动聚合「来自库内关联标的的双向互证」，并在关键结论变更时触发下游关联标的信号通知。
4. **Step 4 四视角估值、服务端活体模型与同业基准工作台**：
   - `三情景`：三情景估值滑块 + 单调性防错 + 5×5 EPS/PE 敏感度矩阵。
   - `驱动 / SOTP / 活体模型`：三情景联动经营模型（营收→EBIT→NOPAT + 显式 D&A − 维护性 CapEx − ΔNWC → Owner FCF，增长性 CapEx 单列，支持 SBC 现金成本口径开关与独立 PE / EV-FCF / EV-EBIT 倍数）+ **服务端重算活体 FCFF 模型快照与带活体公式的 `.xlsx` 工作簿导出**（`POST /api/theses/[id]/model-versions`、`GET /api/export/thesis/[id]?format=xlsx&versionId=`，保留冻结历史快照与并发版本号锁）+ 多业务线分部加总（SOTP + 净现金 + 控股折价）+ 自上而下 EPS 拆解一键回填。
   - `Reverse DCF`：引入 **RONIC（增量投资资本回报率）再投资率约束**的 Reverse-DCF，输出隐含再投资率、TSR 三因子归因、10%/15%/20%/25% IRR 买点阶梯与凯利盈亏平衡胜率 `p*`。
   - `同业与预期`：展示行业已映射可比公司估值/增长/毛利率横评、同业当前倍数区间与历史财报外推对照（`GET /api/market/benchmarks`）；未接入外部卖方预期源或日频价格历史时诚实标注「未接入」，不以推算值冒充真实卖方预期或 5 年历史分位。
5. **Step 5 交易纪律、财报增量变更单、季度复盘与 IC Memo**：
   - 交易前强制零杠杆约束（未勾选零杠杆后端返回 400 拦截）；画布内直接集成仓位纪律编辑器，记录增/减仓时自动同步当前仓位与加权成本并记录同期 SPY 基准价。
   - **财报增量变更单（Earnings Delta Change Order）**：以「变化 · 依据 · 待决定」追踪单季财报从新闻稿 → 10-Q/10-K → 重述的演进（`GET/POST /api/theses/[id]/earnings-delta`），自动冻结事前预测快照（遵守组织共享隐私边界），提供「上调 / 下调 / 维持原判 / 保留少数异议」四态幂等签批与不可篡改签批回执，并配财报季零成本定时轮询工作流（`.github/workflows/earnings-poll.yml`）。
   - **季度财报复盘闭环**：逐条判定核心假设「强化 / 持平 / 削弱」并自动同步更新 Step 2 状态。
   - **跨季度认知演进 Diff**：基于不可篡改的版本快照，可视化对比任意历史节点与当前的现价、目标价、赔率、成熟度与假设状态迁移。
   - **一页纸 IC Memo & 印刷级 PDF**：支持 `@media print` 干净排版打印与多格式导出。

### 3.3 自主调工具多角色投委会 Agent（跨语言检索 + SSE 持久化 + 人机共审 Diff）

- 结合 9 项确定性底稿工具 + Vercel AI SDK **自主多步 Tool-Calling 循环（最多 4 步）**，Agent 可按需自主调用 `search_primary_filings`（支持中英金融同义词扩展与 `¶N` 段落坐标，同时检索 10-K/10-Q 与研究资料库）、`inspect_financial_history`、`audit_guidance_credibility` 与 `check_peers_and_consensus`，将完整研究档案与自主取证上下文送入四角色投委会辩论及 **Ask IC 多轮追问**（`POST /api/ai/agent/ask`，回答按句拆分逐句核验，未通过的句子以波浪线就地标出，严禁模型摘要自证数字；服务端密钥库支持 OpenAI 兼容网关与 Fail-Closed URL 校验，全阶段精准计量 Token 用量）。
- 审计结果持久化存储于 PostgreSQL（`agent_runs`，展示诚实的**材料完整度**而非虚拟概率分），通过事务级 `POST /api/ai/agent/apply` 支持单条或一键批量人机共审原子回写 Step 1 / Step 2 / Step 3 / Step 5（含数值溯源校核与 `expectedUpdatedAt` OCC 并发冲突保护）；团队 IC 审批快照覆盖情景概率与估值驱动参数，支持提交人撤回重提。

## 4. 视觉设计系统与唯一组件库契约

- **唯一组件体系**：`HeroUI v3` (`@heroui/react` + `@heroui/styles`) + `React Aria` + `NumberFlow` + `Recharts` + `Tabler Icons`（统一 `stroke={1.5}`），全部封装于 `packages/ui`。
- **色彩与排版**：语义 CSS 变量统一定义于 `packages/ui/src/styles/tokens.css` 与 `theme-bridge.css`（业务代码严禁硬编码 Hex）；数字、代码、比率强制 `JetBrains Mono` + `tabular-nums`；正文最低字号 `12px`。

## 5. 技术架构与 AI-Native Garden 代码库门禁

- **Monorepo**：`Turborepo + pnpm`（`apps/web` + `packages/ui` + `packages/core` + `packages/ai`）
- **数据层**：PostgreSQL（支持外部 `DATABASE_URL` 或本地持久化 PGlite）+ Drizzle ORM + 严格 Expand-Only 版本化迁移 + 动态反射 1:1 DDL 校验。
- **全自动机械门禁（零豁免、零回退）**：
  - `pnpm check`：`Biome` + `tsc --noEmit` + `dependency-cruiser` + AST 规模/安全/数据完整性/审美守卫 **G1–G52**（`<= 250` 行/文件、`<= 50` 行/函数、嵌套 `<= 3`、单目录 `<= 12` 文件、逐 Handler AST CSRF 门禁、递归 Expand-Only 迁移检查、公开样本零 DB 访问、入口零无调用导出、零未校验 JSON 强转、零静默空 `catch`、零客户端 `@kanon/ai`（含子路径）运行时导入、自动代码库索引零漂移校验、租户隔离财务读取 G43、零 `price/22` 捏造 EPS G44、在线评测与 Agent 计量 G45、原始证据边界/IC 完整快照/MCP 安全默认 G46）+ `knip` 死代码清零。
  - `pnpm test`：Vitest 金融数学 Golden 测试、活体模型 `.xlsx`、文档解析、财报增量变更单、IBKR Flex 导入、跨币种风控与调仓预演、多币种账本/FX 归因/8-K 新闻稿指引候选测试、1:1 动态 DDL 与 54/54 表 RLS 反射校验、邀请码并发单次消费、摩擦日志租户隔离与按路由导出、四类纪律提醒纯函数与 tick 集成（同规则同标的每日至多一次）、决策记录不可修改（租户与系统上下文 0 行、属主触发器拒绝 UPDATE/DELETE/TRUNCATE）、演示账号播种（干净库上三份 5/5 档案、AI 记录仅来自本地确定性引擎、租户隔离）、零杠杆铁律与 AI/DB 契约测试。
  - `pnpm test:api`：动态盘点全部 59 个 API 路由与 12 个 MCP v3 工具并在隔离数据库实例（`KANON_RLS_ENFORCE_LOCAL=1`）中端到端校验 HTTP 契约、CSRF、`X-Request-Id`、OCC、MCP 作用域与幂等提案、文档导入、活体模型与冻结快照 `.xlsx`、财报增量变更单、IBKR 导入与调仓预演、跨标的信号联动、不可篡改预测账本、零杠杆多币种 FIFO 账本、IC 审批、邀请制注册（无码 403 / 并发单次邀请码仅一人成功 / 重复手机号回滚邀请用量）、摩擦日志（CSRF / 4 KB 上限 413 / 按用户限流 / `feedback:export` 按路由分组）、纪律决策（CSRF / 忽略无理由 400 / 跨租户 404 / 重复决策 409 / 已执行回填台账预填）与 SSR 渲染（含 `/sample/nvda` 免登录公开样本与 `/thesis/[id]/present` 全屏只读演示）。
  - `pnpm test:e2e`：16 组 Playwright 黄金路径端到端测试（`KANON_RLS_ENFORCE_LOCAL=1`），覆盖活体模型与 `.xlsx` 导出、手录多币种财报、零杠杆账本、组织 RBAC/IC 审批、「记一笔」与纪律提醒「已执行 / 忽略」决策闭环，以及 `pnpm demo:seed` 后按演示脚本走完 NVDA 主线不出现空态。
  - `pnpm eval`：离线确定性 AI 回归套件（混合 RRF 检索、PGlite GIN FTS 真实召回、逐句数值溯源校验、提示词注入隔离与 10-K 红线差异）。`pnpm eval:live` 额外以四道 Golden 题调用投委会问答，逐题校验答案、模型与 Token；缺少密钥、本地回退或零用量均失败。
  - `pnpm db:migrate`：基于 PostgreSQL 事务级咨询锁的幂等 Expand-Only 迁移 CLI（已覆盖 `0001`–`0053` 全 53 个版本）。
