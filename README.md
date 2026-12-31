# KANON 卡农 3.0

**研究，有自己的节奏。** 桌面优先的基本面研究工作台。看懂一家公司分五步，每一步都留下证据，判断由你来定。

[免登录看英伟达样例](https://app.kanon.hk/sample/nvda) · [打开工作台](https://app.kanon.hk) · [官网](https://kanon.hk) · [新手指南](docs/GUIDE.md) · [自部署](deploy/SELF_HOST.md)

[![官方影片：几万颗珠子聚成的 KANON 标志](docs/assets/film-poster.webp)](https://kanon.hk/#film)

<sub>点击画面看 50 秒官方影片。画面与配乐全部由代码生成，源文件在 [film](film/README.md)。</sub>

## 五个声部，五个问题

卡农是一种曲式：同一条旋律由几个声部先后进入，彼此追问。这里的五个声部是五个问题。

|     | 画布里的步骤     | 你要回答的问题                       | 留下的记录                      |
| --- | ---------------- | ------------------------------------ | ------------------------------- |
| 1   | 商业质量评估     | 客户为什么愿意一直付更多的钱？       | 商业模式与市场分歧              |
| 2   | 核心假设与催化剂 | 如果错了，最早会在哪里看到？         | 可检验的指标、期限和证伪条件    |
| 3   | 一阶资料印证     | 财报原文支持它，还是只是没有反驳它？ | 财报原文、期间、来源与证据缺口  |
| 4   | 三情景估值与赔率 | 现在的价格，预支了多少增长？         | 情景权重、反向 DCF 和敏感性分析 |
| 5   | 纪律与备忘录     | 哪个信号出现，你会重新评估？         | 仓位上限、退出条件与复盘记录    |

![第四步：估值画布与停靠在旁边的投研 Agent](docs/assets/valuation-agent.webp)

## 3.0 有什么

- **总谱**：所有公司的悲观、中性、乐观目标画在同一根轴上，零点是现价。待复核清单只列最需要重看的判断。
- **五种颜色**：每个步骤固定一种颜色，步骤号、诊断和当前页签一致。147 家公司有自己的图标，其余用代码字母。
- **两期对比** 支持单季同比、环比和年度对照。核对财报来源、期间与缺口后，可复制表格或带着选定的两期追问。
- **投研 Agent** 通过 `⌘J` 停靠在画布旁。按编号或关键词核对审计依据，展开待核验语句查看原因。修订逐条或批量确认后写回，目标字段过期时阻止整批覆盖。未配置模型时显示本地规则结果。
- **接入你自己账号的 MCP**：例如 Notion、Daloopa、Morningstar，支持账号授权或访问令牌。只读工具默认打开，其余逐个授权。查到的内容标为第三方资料，不当作财报。
- **让别的应用读 KANON**：Claude、Cursor 等可凭访问令牌读取你的档案，令牌默认只读，可随时撤销。
- **总账**：成交、出入金和股息按复式记账写入，借贷两边由数据库校验相等。更正只追加冲正分录，不改旧账。
- **交易日历**：休市、半日市和夏令时按美股日历判断，每个报价都写明来源与时间。
- **方案与用量**：个人、专业、团队三档额度由服务端统一校验，自带模型密钥的调用不占额度。目前由管理员开通，没有在线收款。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/home-dark.webp">
  <img src="docs/assets/home-light.webp" alt="研究总览：三家公司的情景区间画在以现价为零点的同一根轴上，下方是待复核清单">
</picture>

## 本地体验

准备 Node.js 24 和 pnpm 12.4.1。在新克隆的仓库根目录运行，确保未设置外部数据库连接。无需先申请行情或模型密钥。

```bash
pnpm install --frozen-lockfile
KANON_APP_URL=http://localhost:3000 KANON_DATA_DIR="$PWD/.data/kanon-pg" pnpm demo:seed
pnpm dev
```

保存终端仅显示一次的演示账号密码，打开 [localhost:3000](http://localhost:3000)，选择 MU、NVDA 或 TSM。演示数据是快照。以后只需运行 `pnpm dev`，不用重新建号。接着可以[跟着演示走一遍](docs/demo/DEMO_SCRIPT.md)。

- **自己的空工作台**：注册默认需要邀请。先停止本地服务，再运行下方命令，重启后打开打印的注册链接。PGlite 同一时间只能由一个进程打开。
- **已有环境**：`DATABASE_URL_MIGRATE` 优先于本地目录；不要在连接生产库的终端运行演示命令。

```bash
KANON_APP_URL=http://localhost:3000 KANON_DATA_DIR="$PWD/.data/kanon-pg" pnpm invite:create --uses 1 --days 14 --note local
```

## 数据与使用边界

卡农用于研究与记录。它不给买卖指令，不预测股价，不向券商发送订单。公开样例不代表当前行情或投资建议。

| 来源             | 用途与限制                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| SEC EDGAR / XBRL | 核对年报、季报与修订披露。配置符合 SEC 要求的 `KANON_SEC_USER_AGENT`。缺少可比期间时不要把缺失值当作零。            |
| 行情             | 支持 Yahoo、Polygon、FMP、Finnhub。覆盖范围、延迟和盘前盘后权限取决于提供方；报价不是成交确认。                     |
| 市场一致预期     | 填入 FMP 密钥后显示未来两个财年的营收与 EPS 预期、分析师人数。没有密钥时留空，不用推算值代替。                      |
| IBKR Flex        | 从 CSV 或 XML 导入台账，核对币种、拆股与现金流。                                                                    |
| MCP 服务         | 能查到什么取决于你在该服务的账号权限。Agent 只发送简短的查询词；接入前确认你有权使用这些资料。                      |
| 模型与存储       | 可使用自己的模型密钥。使用外部模型前确认有权发送相关研究材料。本地默认 PGlite，团队部署使用 PostgreSQL 与行级隔离。 |

公司图标与第三方服务名称属于各自的权利人，仅用于识别，不表示隶属或背书。

## 架构

```text
apps/web        Next.js 16：页面、API 路由、五步画布与 Agent 面板
packages/core   纯函数财务数学、Zod 契约、总账、数据库与行级隔离
packages/ai     只在服务端运行：取数、检索、Agent、MCP 客户端、离线评测
packages/ui     设计变量与基础组件，不依赖以上任何一个
film            官方影片的画面、配乐与渲染器
marketing       kanon.hk
```

从[代码地图](docs/CODEBASE_MAP.md)定位入口，从[工程约定](AGENTS.md)了解边界。想顺着一条请求读代码，从[诊断规则](packages/core/src/math/diagnosis/diagnose-thesis.ts)和[画布交互](apps/web/src/features/thesis/hooks/agent-sse-stream.ts)开始，到[请求与持久化](apps/web/src/app/api/ai/agent/route.ts)、[证据校验](packages/ai/src/agent/proposal-grounding.ts)，最后看[回归测试](packages/ai/src/agent/autonomous-ic.test.ts)。

| 命令                      | 验证范围                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm check`              | 格式、类型、依赖方向、架构与设计约束、未使用代码                                        |
| `pnpm test` · `pnpm eval` | 财务数学、数据库隔离、数据适配与离线 AI 评测                                            |
| `pnpm verify`             | 以上检查，加生产构建、API 契约及浏览器端到端测试。需 Chrome 或 Playwright Chromium。    |
| `pnpm eval:live`          | 单独调用已配置的真实模型，会产生外部请求与费用                                          |
| `pnpm ux:sweep`           | 生产构建后巡检 375 与 1440 宽度的明暗主题、财务编辑、期间对比与 Agent 面板              |
| `pnpm perf`               | 本地生产构建的加载、操作流畅度与首条可见证据耗时，参见[性能基线](docs/PERF_BASELINE.md) |

[产品规格](docs/PRD.md) · [路线图](docs/ROADMAP.md) · [研究质量与在线评测](docs/RESEARCH_QUALITY.md) · [案例与测试依据](docs/demo/CASES.md) · [配置项](.env.example) · [部署与迁移](deploy/README.md) · [视觉规范](.rules/editorial-craft.md) · [回归记录](.rules/postmortems.md)
