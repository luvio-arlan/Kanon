# KANON 能力证据：五个案例

> 每页写问题、做法，以及可以点开的代码与测试证据。演示主线见 [DEMO_SCRIPT.md](DEMO_SCRIPT.md)。所有测试都在 `pnpm check` / `pnpm test` / `pnpm eval` / `pnpm test:api` / `pnpm test:e2e` 中强制运行，任何一项失败都不能推送。

## 1. 幻觉控制

**问题**：投研场景里，模型编造一个数字就足以让整份结论失效；模型不可用时，系统也不能悄悄拿占位数据充数。

**做法**

- 投委会 Agent 先跑确定性工具（财务质量、法证评分、估值一致性、指引兑现率等），每条发现带出处坐标；模型只在这些证据之上综合辩论。
- 模型产出的提案逐句做数值溯源：数字在证据语料中找不到，提案就被丢弃，回落为确定性提案。
- Ask IC 追问对未核验数值静默预警；外部文本一律包在 `<untrusted_evidence_*>` 标签里，按数据而不是指令处理。
- 没有模型密钥或模型超时时，走同一流程的本地确定性引擎，并在记录里标明 `grounded-local` 与降级原因；`pnpm demo:seed` 的 IC 记录、备忘录与反向质询都来自这个引擎。
- 机械门禁禁止「捏造兜底」：G21 零伪造回退，G44 禁止用 `price / 22` 之类的方式反推 EPS。

**证据**

- 代码：[`claim-verifier.ts`](../../packages/ai/src/verification/claim-verifier.ts) · [`proposal-grounding.ts`](../../packages/ai/src/agent/proposal-grounding.ts) · [`run-research-agent.ts`](../../packages/ai/src/agent/run-research-agent.ts) · [`grounded-fallback.ts`](../../packages/ai/src/copilot/grounded-fallback.ts)
- 测试：[`verification.test.ts`](../../packages/ai/src/verification/verification.test.ts) · [`golden-eval.test.ts`](../../packages/ai/src/retrieval/golden-eval.test.ts) · [`seed-demo.test.ts`](../../packages/ai/src/demo/seed-demo.test.ts)（环境里放了托管密钥，断言演示记录仍由本地引擎生成、无降级原因）
- 评测：[`run-evals.mjs`](../../packages/ai/evals/run-evals.mjs)（`pnpm eval` 28 例对抗评测：中英检索、逐句溯源、拒答；`pnpm eval:live` 用真实模型，缺密钥或零用量即失败）

## 2. 合规与权限

**问题**：多租户研究数据必须在数据库层隔离，不能只靠应用层的 `where user_id = ?`；关键记录要能证明事后没有被改过。

**做法**

- 53 张业务表全部启用 Postgres RLS；每个请求在事务内绑定 `kanon.current_user_id`，系统任务必须声明审计理由（如 `auth_bootstrap`、`demo_seed`）。本地与 e2e 以非超级用户角色 fail-closed 运行。
- 每个写接口逐 Handler 做同源 CSRF 校验（AST 门禁），并有持久化限流。
- 组织 RBAC、IC 审批、合规限制名单（限制名单内的标的禁止买入）、只读观察员。
- 邀请制注册：只存邀请码哈希，邀请在建号同一事务内原子扣减；纪律决策记录由触发器拒绝 UPDATE / DELETE / TRUNCATE，包括属主角色。
- 买入必须确认零杠杆；系统不连接券商、不代客下单。

**证据**

- 代码：[`rls-policies.ts`](../../packages/core/src/db/repositories/security/rls-policies.ts) · [`tenant-context.ts`](../../packages/core/src/db/repositories/security/tenant-context.ts) · [`api-security-guards.mjs`](../../scripts/api-security-guards.mjs) · [`ic-and-compliance-store.ts`](../../packages/core/src/db/repositories/enterprise/ic-and-compliance-store.ts) · [`signup-invites-store.ts`](../../packages/core/src/db/repositories/security/signup-invites-store.ts) · [`rls-provision-app-role.sql`](../../deploy/rls-provision-app-role.sql)
- 测试：[`rls-fail-closed.test.ts`](../../packages/core/src/db/repositories/security/rls-fail-closed.test.ts) · [`discipline-decisions.test.ts`](../../packages/core/src/db/repositories/discipline/discipline-decisions.test.ts) · [`repository.test.ts`](../../packages/core/src/db/repository.test.ts)（53/53 表 RLS 反射校验）· e2e [`08-org-invites-rbac`](../../apps/web/e2e/golden/08-org-invites-rbac.spec.ts) · [`10-viewer-readonly`](../../apps/web/e2e/golden/10-viewer-readonly.spec.ts)

## 3. 金融数据工程

**问题**：财报数据有重述、拆股、多币种和口径差异；回测和组合分析一旦用了「事后知道」的数据就失去意义。

**做法**

- 直接解析 SEC EDGAR XBRL（10-K / 10-Q / 20-F / 8-K），事实按申报时点入库（PIT），重述单独识别，不覆盖历史值。
- 文档导入逐页抽取候选数字，标出页码、原句、口径（GAAP / IFRS / 非 GAAP）与币种，用户确认后才写入。
- 交易台账按 FIFO 确定性重放：拆股调整成本、FX 按交易日汇率换算且偏差需确认，缺汇率时不猜。
- 行情按「未复权收盘价」口径存储，复权在计算层显式处理。

**证据**

- 代码：[`edgar-client.ts`](../../packages/ai/src/sec/edgar-client.ts) · [`pit-facts-extractor.ts`](../../packages/ai/src/sec/pit/pit-facts-extractor.ts) · [`facts-pit-store.ts`](../../packages/core/src/db/repositories/warehouse/facts-pit-store.ts) · [`split-basis.ts`](../../packages/core/src/math/performance/split-basis.ts) · [`ledger-replay.ts`](../../packages/core/src/math/performance/ledger-replay.ts)
- 测试：[`edgar-w0.test.ts`](../../packages/ai/src/sec/edgar-w0.test.ts) · [`intake.test.ts`](../../packages/ai/src/intake/intake.test.ts) · [`split-basis.test.ts`](../../packages/core/src/math/performance/split-basis.test.ts) · [`ledger-currency.test.ts`](../../packages/core/src/db/repositories/workflows/ledger-currency.test.ts) · [`fx-attribution.test.ts`](../../packages/core/src/math/performance/fx-attribution.test.ts)

## 4. 量化素养

**问题**：估值和仓位如果只给一个点数，就隐藏了假设和不确定性；仓位建议若无约束，会在高确信时放大杠杆冲动。

**做法**

- 三情景概率加权估值 + 5×5 敏感度矩阵；Reverse-DCF 求现价隐含的必须增速与竞争优势期，并与历史 SEC 复合增速对照。
- 三阶段 FCFF DCF 带蒙特卡洛 P10 / P50 / P90 区间（可复现 PRNG），可导出活公式 Excel。
- IRR 买点阶梯把 10%–25% 年化门槛换算成价格；离散 Kelly 与约束 Kelly 只给半凯利区间，且受仓位上限约束。
- 预测在下注时锁定哈希，到期用 Brier 等评分校准；组合 TWR、FX 归因与风险分解。

**证据**

- 代码：[`fcff-dcf.ts`](../../packages/core/src/math/dcf/fcff-dcf.ts) · [`reverse-dcf-cap.ts`](../../packages/core/src/math/dcf/reverse-dcf-cap.ts) · [`implied-expectations.ts`](../../packages/core/src/math/implied-expectations.ts) · [`sensitivity-matrix.ts`](../../packages/core/src/math/sensitivity-matrix.ts) · [`hurdle-ladder.ts`](../../packages/core/src/math/hurdle-ladder.ts) · [`monte-carlo.ts`](../../packages/core/src/math/simulation/monte-carlo.ts) · [`kelly-discrete.ts`](../../packages/core/src/math/sizing/kelly-discrete.ts) · [`forecast-scoring.ts`](../../packages/core/src/math/calibration/forecast-scoring.ts) · [`twr.ts`](../../packages/core/src/math/performance/twr.ts)
- 测试：[`dcf.test.ts`](../../packages/core/src/math/dcf/dcf.test.ts) · [`monte-carlo.test.ts`](../../packages/core/src/math/simulation/monte-carlo.test.ts) · [`kelly-discrete.test.ts`](../../packages/core/src/math/sizing/kelly-discrete.test.ts) · [`calibration.test.ts`](../../packages/core/src/math/calibration/calibration.test.ts) · [`performance.test.ts`](../../packages/core/src/math/performance/performance.test.ts) · [`scorecard.test.ts`](../../packages/core/src/math/forensics/scorecard.test.ts)（Beneish / Altman / Piotroski）

## 5. 工程纪律

**问题**：AI 辅助开发速度快，但重复出错、规则只写在文档里、结构逐渐腐化，是最常见的失败方式。

**做法**

- 所有规则都变成会失败的门禁：G1–G52 AST 与仓库守卫（文件 ≤ 250 行、函数 ≤ 50 行、嵌套 ≤ 3、单目录 ≤ 12 文件、逐 Handler CSRF、客户端禁止运行时导入 `@kanon/ai` 等），每条守卫都有负样本测试证明它真的会拦。
- 数据库只做扩展式迁移，并与每个 Drizzle 表 1:1 反射校验；代码库索引 `CODEBASE_MAP.md` 自动生成并逐字节校验（G42）。
- 重复两次以上的 bug 升级为 L1–L3 守卫，记入事后复盘。
- 每次交付走同一条循环：check → test → eval → build → test:api → test:e2e → 推送 → 部署 → 线上健康检查。WP4 的验收本身就是一条 e2e：干净数据库上 `pnpm demo:seed` 后，按演示脚本走完主线不出现空态。

**证据**

- 代码：[`check-design-and-limits.mjs`](../../scripts/check-design-and-limits.mjs) · [`garden-guards.mjs`](../../scripts/garden-guards.mjs) · [`CODEBASE_MAP.md`](../CODEBASE_MAP.md) · [`postmortems.md`](../../.rules/postmortems.md) · [`AGENTS.md`](../../AGENTS.md)
- 测试：[`repository.test.ts`](../../packages/core/src/db/repository.test.ts) · `scripts/wave-guards*.test.mjs`（门禁负样本）· e2e [`13-demo-walkthrough`](../../apps/web/e2e/golden/13-demo-walkthrough.spec.ts)
