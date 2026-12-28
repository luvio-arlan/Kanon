# KANON 卡农 · 项目一页纸

**一句话**：一个人从零搭建的基本面投研与交易纪律系统。大模型只负责综合，数字由代码对账；多租户隔离放在数据库层；回测按试验次数给 Sharpe 打折。

**形态**：桌面优先 Web 应用 · Next.js + Postgres（Neon / 自部署 Docker）· TypeScript monorepo · 邀请制试用。

## 证明了什么

| 能力         | 证据                                                                                    | 延伸阅读                                           |
| :----------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------- |
| 幻觉控制     | 逐句数值溯源（概念 + 期间 + 引用三重绑定），引用、反证与拒答回归                        | [让大模型不编数字](01-grounded-numbers.md)         |
| 合规与权限   | 54 张表 fail-closed RLS，`NOBYPASSRLS` 生产角色，反射测试锁定全覆盖，线上每小时巡检     | [54 张表的 fail-closed RLS](02-fail-closed-rls.md) |
| 量化素养     | 时点一致的 SEC 数据、Deflated Sharpe、CSCV PBO、walk-forward，配置层禁止杠杆            | [你的回测为什么在骗你](03-honest-backtests.md)     |
| 金融数据工程 | SEC XBRL 法证（10-K / 20-F / Form 4）、多币种与 ADR 换算、拆股口径、FIFO 台账重放       | [CASES.md §3](../demo/CASES.md)                    |
| 工程纪律     | G1–G52 机械门禁（每条带负样本测试）、只增不改迁移、全链路契约测试、自动生成的代码库地图 | [CASES.md §5](../demo/CASES.md)                    |

## 10 分钟演示

一条主线讲完一个标的：建档 → 预期差 → 财务法证 → Reverse-DCF → 诊断与 Agent → 纪律与 IC Memo。脚本见 [DEMO_SCRIPT.md](../demo/DEMO_SCRIPT.md)，`pnpm demo:seed` 在干净数据库上一键生成演示数据。

## 不做什么

不荐股，不代客下单，不做杠杆策略，不面向公众收费。卡农是自用的研究工具，也是工程能力的作品集。
