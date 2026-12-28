# KANON · 卡农

**Conviction, composed.** 桌面优先的基本面研究工作台，把一家公司从最初的判断、原始证据、估值假设到季度复盘放在同一份档案里。

[免登录看英伟达样例](https://app.kanon.hk/sample/nvda) · [新手指南](docs/GUIDE.md) · [打开工作台](https://app.kanon.hk) · [官网](https://kanon.hk) · [自部署](deploy/SELF_HOST.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/workbench-cockpit-dark.jpg">
  <img src="docs/assets/workbench-cockpit-light.jpg" alt="卡农首页总谱：所有公司的三情景目标画在同一根以现价为零点的轴上，旁边是待复核清单">
</picture>

## 从一个可能犯错的判断开始

假设你认为，一家公司的利润增长来自定价权。下次财报出来，什么证据会让你改变主意？

| 在画布里         | 你要回答的问题                                 | 留下的记录                      |
| ---------------- | ---------------------------------------------- | ------------------------------- |
| 商业质量评估     | 客户为什么愿意多付钱？                         | 商业模式与市场分歧              |
| 核心假设与催化剂 | 如果销量上升、平均售价却下降呢？               | 可检验的指标、期限和证伪条件    |
| 一阶资料印证     | 毛利率上升是提价、降本，还是产品结构变化？     | 财报原文、期间、来源与证据缺口  |
| 三情景估值与赔率 | 如果提价不可持续，现在的价格还要求多快的增长？ | 情景权重、反向 DCF 和敏感性分析 |
| 纪律与备忘录     | 哪个信号出现时要重新评估？                     | 仓位上限、退出条件与复盘记录    |

## 2.0 有什么不同

- **总谱**：所有公司的悲观、中性、乐观目标画在同一根轴上，零点是现价。旁边的「待复核」只列最需要重看的判断。
- **五维诊断**：从判断、证据、估值、会计、纪律检查一份档案。每条结论写明依据、来源和下一步核对。不打总分；缺数据写「未检查」。
- **投研 Agent**：`⌘J` 停靠在画布旁，`/` 调命令，`@` 引用假设。修订提案逐条对照，`⌘↵` 接受后才写回。

提案中的数字须与所引档案或工具步骤匹配。数字匹配不能证明因果关系。没有模型密钥时，系统运行本地规则分析，并在界面上标明。

[查看估值画布大图](docs/assets/workbench-canvas-valuation.jpg) · [跟着演示走一遍](docs/demo/DEMO_SCRIPT.md) · [查看案例与测试依据](docs/demo/CASES.md)

## 本地体验

准备 Node.js 24 和 pnpm 12.4.1。在新克隆的仓库根目录运行，确保未设置外部数据库连接。无需先申请行情或模型密钥。

```bash
pnpm install --frozen-lockfile
KANON_APP_URL=http://localhost:3000 KANON_DATA_DIR="$PWD/.data/kanon-pg" pnpm demo:seed
pnpm dev
```

保存终端仅显示一次的演示账号密码，打开 [localhost:3000](http://localhost:3000)，选择 MU、NVDA 或 TSM。演示数据是快照。以后只需运行 `pnpm dev`，不用重新建号。

- **自己的空工作台**：注册默认需要邀请。先停止本地服务，再运行下方命令，重启后打开打印的注册链接。PGlite 同一时间只能由一个进程打开。
- **已有环境**：`DATABASE_URL_MIGRATE` 优先于本地目录；不要在连接生产库的终端运行演示命令。

```bash
KANON_APP_URL=http://localhost:3000 KANON_DATA_DIR="$PWD/.data/kanon-pg" pnpm invite:create --uses 1 --days 14 --note local
```

## 数据与使用边界

| 来源             | 用途与限制                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| SEC EDGAR / XBRL | 核对年报、季报与修订披露。配置符合 SEC 要求的 `KANON_SEC_USER_AGENT`。缺少可比期间时不要把缺失值当作零。            |
| 行情             | 支持 Yahoo、Polygon、FMP、Finnhub。覆盖范围、延迟和盘前盘后权限取决于提供方；报价不是成交确认。                     |
| IBKR Flex        | 从 CSV 或 XML 导入台账，核对币种、拆股与现金流。策略实验室与组合预演不向券商发送订单。                              |
| 模型与存储       | 可使用自己的模型密钥。使用外部模型前确认有权发送相关研究材料。本地默认 PGlite，团队部署使用 PostgreSQL 与行级隔离。 |

卡农用于研究与记录，不提供买卖指令。公开样例不代表当前行情或投资建议。

## 开发与验证

从[研究回归用例](packages/ai/src/agent/research-review.test.ts)看同一条反证如何影响质询和下季清单。从[代码地图](docs/CODEBASE_MAP.md)定位入口，从[工程约定](AGENTS.md)了解边界。以 AI 修订为例，沿着[诊断规则](packages/core/src/math/diagnosis/diagnose-thesis.ts)、[画布交互](apps/web/src/features/thesis/hooks/agent-sse-stream.ts) → [请求与持久化](apps/web/src/app/api/ai/agent/route.ts) → [证据校验](packages/ai/src/agent/proposal-grounding.ts) → [回归测试](packages/ai/src/agent/autonomous-ic.test.ts)阅读。

| 命令                      | 验证范围                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm check`              | 格式、类型、依赖方向、架构与设计约束、未使用代码                                     |
| `pnpm test` · `pnpm eval` | 财务数学、数据库隔离、数据适配与离线 AI 评测                                         |
| `pnpm verify`             | 以上检查，加生产构建、API 契约及浏览器端到端测试。需 Chrome 或 Playwright Chromium。 |
| `pnpm eval:live`          | 单独调用已配置的真实模型，会产生外部请求与费用                                       |
| `pnpm perf`               | 本地生产构建的页面加载测量，参见[性能基线](docs/PERF_BASELINE.md)                    |

[产品规格](docs/PRD.md) · [路线图](docs/ROADMAP.md) · [配置项](.env.example) · [部署与迁移](deploy/README.md) · [视觉规范](.rules/editorial-craft.md) · [回归记录](.rules/postmortems.md)
