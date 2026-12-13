# 54 张表的 fail-closed 多租户 RLS

> 草稿 · 2026-12-12 · 只谈工程与方法。代码引用均指向卡农仓库。

## 为什么不只靠 `WHERE user_id = ?`

应用层过滤只要漏一处，就是一次数据泄露。卡农的入口不止网页：MCP Server、个人访问令牌、定时任务、导出、日历订阅、IBKR 导入。每多一个入口，就多一处可能忘写过滤条件的地方。

所以隔离放在数据库里：**每一张表都启用 Postgres 行级安全（RLS），没有声明身份的连接，什么都看不到。**

## 请求如何带上身份

每个请求在一个事务里执行，开头写入事务级会话变量（[`tenant-context.ts`](../../packages/core/src/db/repositories/security/tenant-context.ts)）：

```sql
SELECT set_config('kanon.current_user_id', $1, true),
       set_config('kanon.system', 'off', true),
       set_config('kanon.request_id', $2, true);
```

第三个参数 `true` 表示只在本事务内有效。连接归还连接池时身份自动清空，PgBouncer 事务模式下也不会串号。

系统任务（定时任务、注册引导、每周导出）不是「关掉 RLS」，而是进入系统上下文，并且**必须给出一个类型化的理由**：`cron_tick`、`auth_bootstrap`、`feedback_export`、`usage_export`、`demo_seed` 等等。理由是 TypeScript 联合类型，新增一种系统访问就得改类型，代码评审时一眼可见。

## 三个函数，一次翻转

所有策略都建立在三个 SQL 函数上：

- `kanon_rls_uid()`：读取当前用户 ID。
- `kanon_rls_is_system()`：是否处于系统上下文。
- `kanon_rls_open()`：兜底开关。

迁移期间，`kanon_rls_open()` 的定义是「没有用户 ID 就放行」，好让旧代码路径逐步补齐身份。全部路径补齐之后，迁移 `0028` 只做了一件事：

```sql
CREATE OR REPLACE FUNCTION kanon_rls_open() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
```

一条语句，原子地从 fail-open 翻到 fail-closed。紧急回滚脚本 `deploy/rls-break-glass.sql` 放在迁移序列之外，需要库属主手动执行，不会被误跑。

## 四种策略模板

54 张表不是逐张手写策略，而是套用四个模板（[`rls-policies.ts`](../../packages/core/src/db/repositories/security/rls-policies.ts)）：

| 模板         | 规则                                                 | 例子                                     |
| :----------- | :--------------------------------------------------- | :--------------------------------------- |
| 用户私有     | `user_id = kanon_rls_uid()`                          | 会话、令牌、摩擦日志、回测记录、使用计数 |
| 研究档案子表 | 经 `kanon_thesis_readable / writable` 按组织角色判断 | 假设、催化剂、复盘、IC 记录              |
| 仅系统       | 只有系统上下文可读写                                 | 邀请码哈希、错误事件、限流桶             |
| 公共派生     | 所有人可读，仅系统可写                               | SEC 事实仓库、行情                       |

此外有几处特殊处理：纪律决策表只允许本人查询和插入，触发器拒绝任何角色（包括表属主）的 UPDATE、DELETE、TRUNCATE；用户表阻止角色自我提权。

## 让「强制」真的强制

RLS 有三个常见漏洞，逐一堵上：

1. **表属主默认绕过 RLS。** 每张表都执行 `FORCE ROW LEVEL SECURITY`。
2. **超级用户或 `BYPASSRLS` 角色绕过一切。** 生产应用用专门的 `kanon_app` 角色连接，属性是 `NOBYPASSRLS`，审计日志表收回了 UPDATE / DELETE 权限（[`rls-provision-app-role.sql`](../../deploy/rls-provision-app-role.sql)）。迁移用另一条直连 URL，以库属主身份执行。
3. **引导操作需要跨租户读取**，比如注册时检查手机号是否已存在。这类操作封装成少数几个 `SECURITY DEFINER` 函数，只返回必要的布尔值或 ID。

## 怎么证明它一直成立

规则写在文档里会腐化，所以每一条都由测试或门禁强制：

- **反射校验**：[`repository.test.ts`](../../packages/core/src/db/repository.test.ts) 枚举每一个 Drizzle `pgTable`，断言它启用了 RLS、策略与迁移 DDL 一致，并断言受保护的表正好 54 张。新表忘了加策略，测试直接失败。
- **以真实受限角色运行**：[`rls-fail-closed.test.ts`](../../packages/core/src/db/repositories/security/rls-fail-closed.test.ts) 在 PGlite 里以 `NOBYPASSRLS` 角色跑完整的跨租户矩阵，包括连接复用后身份是否残留。每个存储模块旁边还有自己的跨租户测试：看不见、改不了、不能冒名插入。
- **端到端**：Playwright 黄金路径在 `KANON_RLS_ENFORCE_LOCAL=1` 下运行，本地开发也是 fail-closed。
- **线上**：`/api/health` 报告 `db.bypassRls` 和 `db.rlsFailClosed`；GitHub Actions 每小时检查一次，任何回退都会让工作流失败（门禁 G32）。

## 代价

- 每个请求多一次 `set_config`，并且必须在事务里执行。更大的约束是所有数据库访问都必须走统一入口（`withDb` / `withSystemDb`），不能随手 `db.select()`，这一点由 AST 门禁 G6+ 强制。
- 写策略时要同时考虑 `USING` 和 `WITH CHECK`，否则会出现「能插入、看不见」或「看得见、能改别人的」这类半开状态。拆分命令级策略（select / insert / update / delete 分开写）比一条 `FOR ALL` 更容易推理。
- 调试变难了：查询返回空结果时，可能是数据真的没有，也可能是身份没带上。日志里的 `kanon.request_id` 能把数据库侧的现象对应回具体请求。

## 可以带走的三件事

1. 隔离放在数据库，应用层过滤只是第二道防线。
2. 用一个函数做兜底开关，让 fail-open 到 fail-closed 的翻转成为一条可回滚的迁移。
3. 用反射测试锁定「所有表都受保护」，而不是靠记忆。
