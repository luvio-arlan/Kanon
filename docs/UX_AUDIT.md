# 走查待办（UX / Bug / 交互）— 2026-12-18

只列**尚未解决**的问题。前四轮走查的 142 项已全部修复、验证或判定无需改动，细节见 git 历史（`ae93a2d`、`24b962c`、`a6b6fef`），不再保留。已固化的防线在 `scripts/guards/gates-ux.mjs` 与 `pnpm ux:sweep`（40 个页面状态，0 findings）。

**方法**：第 5 轮（浏览器 + 代码）的 105 项在本轮抽查复核，`localStorage` 清理、`AbortSignal.any`、行情刷新、IME、`type="number"`、`tabIndex={-1}`、robots/sitemap、忘记密码、`themeColor` 等均仍存在；其余按原结论保留。第 6 轮新增 17 项，来自对 API 路由、遥测、同步、定时任务和排序比较器的静态走查。

**标记**：**[V]** 已复现，**[C]** 读代码确认、未跑运行时，**[?]** 需先复现。**P0** 数据错误或安全，**P1** 流程受阻，**P2** 打磨。

**未覆盖**（需要带种子数据的登录态跑 `pnpm build && pnpm ux:sweep`）：登录后的总览、五步画布、账本、收件箱、设置、实验室、IBKR 导入、Agent 流、768/1280 px、Safari/Firefox、2FA 注册、读屏。

## 一、认证与入口

1. [V][P1] 登录/注册按钮 `disabled` 且不说明原因；`onSubmit` 里的提示因此永远触发不了（`login-form.tsx:91`、`use-register-state.ts:39`）。
2. [V][P1] 无邀请码时注册是死路：只有浅色「仅限邀请」，没有获取方式、候补名单或联系入口。
3. [C][P2] 服务端错误是未关联字段的 `<p role="alert">`（无 `aria-describedby`/`aria-invalid`），编辑后不清除。
4. [C][P1] `TOTP_REQUIRED` 后两步验证码输入框滑出但未聚焦，说明文字在按钮下方（`login-form.tsx:104`）。
5. [C][P2] 两步验证码 `inputMode="text"`，手机弹字母键盘；应先用数字键盘。
6. [V][P1] 登录页没有「忘记密码」。
7. [V][P2] 375 px 登录页脚：`创建新账号`与`免登录看示例档案`基线不一致。
8. [C][P2] 登录/注册成功后 `toast.success` 紧接 `window.location.assign`，欢迎提示被刷新吞掉。
9. [C][P2] Caps Lock 提示只在按键后出现，聚焦时不出现（`password-field.tsx`）。
10. [C][P2] 手机号、密码内联错误缺 `aria-describedby`，读屏只听到「无效」。
11. [C][P1] 清空手机号、显示密码两个按钮 `tabIndex={-1}`，键盘用户无法使用（`phone-field.tsx:39`、`password-field.tsx:88`）。
12. [C][P0] 退出登录不清 `localStorage`：BYOK AI 密钥（`kanon-byok-config`）、行情源密钥、所有自动保存草稿都留在浏览器里，下一个人会继承，`useByokPresence` 对另一个账号也显示「已有密钥」。退出与切换用户时清理。
13. [C][P1] 服务商密钥明文存 `localStorage`，任何注入脚本可读。提供「仅本次会话」（`sessionStorage`）选项，并在输入框旁说明存放位置。
14. [C][P1] `writeStoredDraft` 配额/隐私模式失败返回 `false`，自动保存引擎忽略它，界面仍承诺草稿已保留。提示「本地草稿无法保存」。
15. [C][P1] 已登录用户打开 `/login?next=/thesis/x` 被送到 `/` 而不是 `next`（`use-auth-entry.ts`）。
16. [C][P2] 切到 `/register` 丢掉 `next`；`?invite=` 用完后仍留在地址栏和历史里，应 `replaceState` 清除。
17. [C][P2] `inviteRequired` 在 `/api/auth/me` 返回后才替换，邀请码字段首屏后出现或消失（布局跳动）。改由服务端决定。
18. [C][P2] 手机号改变后 `needsTotp` 不重置，上一个账号的两步验证提示留在屏幕上。
19. [?][P2] 邀请码未做 trim/大写/连字符归一，粘贴带空格或小写可能被拒。

## 二、键盘、输入法与交互

20. [C][P1] 演示模式 Space/方向键无条件 `preventDefault`，焦点在 `打印`、`退出`、页码按钮上时无法用空格触发（`present-keyboard.ts`）。
21. [C][P2] `/thesis/:id/present?slide=3` 先画第 1 页再跳转，查询参数在 hydration 后的 `useEffect` 里读取（`present-deck.tsx`）。
22. [C][P2] 演示模式没有触摸滑动，平板是最常见的演示设备。
23. [C][P2] 页码按钮用 `aria-current="page"` 但无 `tablist`，翻页不播报（`aria-live`）也不移动焦点。
24. [C][P2] 驾驶舱快捷键无 `event.repeat` 保护：按住 `t` 主题闪烁，按住 `v` 视图来回切（`use-cockpit-shortcuts.ts`）。
25. [C][P2] 画布快捷键 `1`–`5`、`f`、`[`、`]` 在菜单、气泡、抽屉打开时不暂停（只看 `disabled`），`[`/`]` 也没 `preventDefault`。
26. [C][P2] ⌘S 在没有未保存内容或 `canSave` 为假时仍被 `useDirtyGuard` 吞掉，没有「已是最新 / 无法保存的原因」反馈。
27. [C][P2] `useDirtyGuard` 只拦关闭标签与刷新，不拦站内导航（Next 链接、步骤切换）。
28. [?][P2] 每个挂载的 `useDirtyGuard` 都加一个 window 监听，⌘S 会触发全部；确认每步只挂载一个编辑器。
29. [C][P1] Enter 处理不看输入法组合态：确认拼音候选的那一下 Enter 会提交写了一半的驳回理由（`inbox-decision-actions.tsx:42`）并触发识别（`new-thesis-modal.tsx:63`）。检查 `event.nativeEvent.isComposing`。
30. [?][P2] 驳回理由输入框里的 Esc 取消字段但不阻止冒泡，整张收件箱抽屉可能一起关闭。
31. [C][P1] 收件箱 `已执行` 一次点击、无确认、无撤销，印章不显示时间（`DecisionStamp`）。
32. [C][P2] 已驳回印章整段打印理由（最长 500 字）在一行里，应截断并加提示。
33. [C][P2] 账号头像用 `displayName.slice(0, 1)`：emoji 被劈成乱码，空名显示空白（`account-menu.tsx:51`）。
34. [C][P2] 退出登录无确认，也不等待挂起的自动保存。
35. [C][P2] 「选中文字提问」只监听 `mouseup`/`keyup`，触屏设备永远不出现（`use-selection-ask.ts`）。
36. [C][P2] 同一 hook 在任何捕获阶段滚动时关闭（含嵌套容器与程序滚动），指针还在上面时按钮就消失。
37. [?][P2] Agent 抽屉用 `f` 全屏、画布用 `f` 专注，同时挂载时两个监听都会触发。
38. [?][P2] 使用遥测（`trackUsage` 的 scope 含档案 id）在设置里没有披露或关闭入口。
39. [C][P2] `flushUsage` 先从队列删事件再发请求，非 401 的失败静默丢事件；一次 401/403 让遥测关到下次整页刷新。

## 三、网络、错误与离线

40. [C][P1] `kanonFetch`/`kanonDownloadFile` 把原始 `err.message`（「Failed to fetch」「Load failed」）直接给中文界面（`kanon-fetch.ts:94,142`）。统一映射为「网络连接失败，请检查网络后重试」。
41. [C][P1] `triggerBlobDownload` 在 `click()` 后同步 revoke，Safari/Firefox 可能取消下载（`kanon-fetch.ts:115`）。延迟释放。
42. [C][P1] 文件名只解析 `filename="…"`，不解析 RFC 5987 `filename*=UTF-8''…`，中文导出名会回退或乱码（`kanon-fetch.ts:101`）。
43. [C][P0] `AbortSignal.any` 无特性检测（`kanon-fetch.ts:55,159`；服务端三处只在 Node 中安全）：Safari < 17.4、Chrome < 116 上，同时带超时与外部 signal 的请求和所有流直接抛错。
44. [C][P1] 无全局 401 处理：会话过期后每次调用提示「请先登录账号」，自动保存停在 `error`，只能手动刷新。先把草稿落盘，再跳 `/login?next=`。
45. [C][P1] 没有 `online`/`offline` 监听，普通 GET 无默认超时，挂起的请求永远转圈，失败的自动保存只在下一次按键时重试。
46. [C][P1] `executeSave` 吞掉异常（`void err`，`autosave-engine.ts:70`），「保存失败」说不出是离线、409 冲突还是 429。
47. [C][P2] 错误契约没有 `retryAfter`，429 无法告诉用户要等多久（服务端已设 `Retry-After` 头，客户端未读）。

## 四、行情与总览

48. [C][P0] 行情每次挂载只拉一次（外加 15 秒缓存），没有轮询，也不在 `visibilitychange`/`online` 时重取：总览开一整天仍显示早上的价格和赔率，标签却是「盘中」（`use-live-market-quotes.ts`）。
49. [C][P1] 行情请求失败被吞（`if (…|| !res.ok) return;`），hook 没有 `error` 字段，「行情失败」与「尚未加载」「无此标的」无法区分。
50. [C][P1] `mergeQuotes` 给更早取到的行情盖上 `fetchedAt = now`，「取价时间」可能比数据本身更新，违反「显示价格取自何时」。
51. [C][P2] 15 秒响应缓存只按 ticker 为键，在设置里换行情源密钥后仍显示旧来源，直到强制刷新。
52. [C][P1] 用 `?? 99` 表示「无下行、赔率无上限」共四处（`cockpit-state.ts:57`、`comparison-sort.ts:19`、`portfolio-stress.ts:80`、`peer-expectations-matrix.tsx:53`）：真实的 120× 排在无限之后，`≥2.5` 徽章把 null 当 99。改用明确的、识别 Infinity 的比较器。
53. [C][P1] j/k 选中以下标保存，按赔率/安全边际排序时实时重新定价会让高亮跳到另一只，`Enter` 打开错误的档案（`useCardSelection`）。改记 id。
54. [C][P2] 搜索词不在 URL 里（筛选、排序、视图在），刷新即丢。
55. [C][P2] 安全边际排序每次比较都调两次 `calculateImpliedExpectations`，应按档案预先计算一次。
56. [C][P2] 搜索只覆盖 ticker、名称、行业；不含假设、笔记、拼音首字母与 `BRK.B`/`BRK-B` 变体。

## 五、财务逻辑（缺失不是零）

57. [C][P1] `calculateImpliedExpectations` 对非正的基准目标、预期目标或 PE 返回 `0`（`implied-expectations.ts:62-68`），无效输入读作「安全边际 0%」。返回 `null`。
58. [C][P1] `calculateHurdleLadder` 把价格和目标钳到 `0.01`（`hurdle-ladder.ts:31-32`），缺价显示「$0.01」和编造的梯级。
59. [C][P2] `kellyBreakevenWinRatePct` 是 `1/(1+rr)`，是盈亏平衡胜率而非 Kelly 量；`rr === null` 返回 0 而 `rr === 0` 返回 null，读起来反了。
60. [C][P1] 敏感度分区用固定的 35% 与 0% 总回报阈值（`sensitivity-matrix.ts:42`），1 年与 5 年模型同色，但 35% 是年化 35% 还是年化 6% 差别巨大。
61. [C][P2] `calculatePriceMarkerPosition` 在 bull ≤ bear 时返回 50（`valuation-scenarios.ts:93`）：无效排序画出居中标记而不是警告。
62. [C][P1] HHI 只按已投资权重的份额算，一个 2% 仓位加 98% 现金读作「极高集中」（`portfolio-stress.ts`，`computeHhi`）。
63. [C][P1] −20% 冲击说明永远写「现金显著吸收组合净值波动」，哪怕现金是 0%（`portfolio-stress.ts:166`）；与已修的静态安抚页脚同类。
64. [C][P2] `overCap` 比较原始权重，表格显示四舍五入值且把 `targetMaxWeightPct` 下限定为 1，0.5% 的上限显示成 1% 并被标超限。
65. [C][P1] 两套行业分类：`portfolio-analytics.ts` 按 `·`、`/` 拆 `sectorTag` 做 35% 集中度，`portfolio-stress.ts` 用 `classifyEconomicFactor` 做「最大行业」与行业冲击，同一组合给出不同的最大行业与警告。
66. [C][P2] 同一分析面板混用分母：`inBuyZoneCount` 与就绪度用全部在研档案，安全边际、CAGR、赔率只用估值有效的。
67. [C][P1] `cashBufferPct` 下限钳在 0：总权重超 100% 显示现金 0% 而无超配警告（「零杠杆」产品）；`averageReadinessPct` 对空集返回 `0`。
68. [C][P2] Kelly 说明硬写「半凯利」而 `options.fraction` 可变；`targetMaxWeightPct` 悄悄封顶 25（`portfolio-analytics.ts`）。
69. [C][P2] `computeMaxDrawdown` 在全部点为 `null` 时返回最大/当前回撤 `0%`，应为 `null`。
70. [C][P2] `computeDailyTwr` 跳过不可算的日子，但 `cumSeries` 仍推入上一个因子，图上是一天平线而不是断点。
71. [?][P2] `calculateMurphyDecomposition` 对任意非空集合都算，确认 UI 在样本不足时隐藏 10 档分解。

## 六、API

72. [C][P1] `import-ibkr` 与 `rebalance` 的校验错误是英文「Invalid import request」「Invalid rebalance legs」，且无字段细节（`import-ibkr/route.ts:89`、`rebalance/route.ts:211`）。
73. [C][P2] 解析失败时返回原始异常文本或英文「Invalid report」（`import-ibkr/route.ts:61`）。
74. [C][P2] 预览与提交各自重新解析最多 2.5 MB，并各自在请求内等 `ensureFxCoverage`（外部 ECB 拉取）；两次调用之间缓存解析结果或汇率覆盖。
75. [C][P2] `checkPersistentRateLimit`（按 IP）在 `requireWorkspaceContext` 之前运行的路由超过 20 个：同一出口 IP 的用户互相限流，未登录流量也消耗写入。
76. [C][P1] `theses/[id]/forecasts` 与 `portfolio/ledger` 的兜底 `catch` 把任何异常的 `err.message` 以 400 返回（`forecasts/route.ts:80`、`ledger/route.ts:124`）：数据库错误文本外泄给客户端，真正的 5xx 被报成客户端错误。仅对已知的领域错误回传消息，其余记日志并返回 500。
77. [C][P1] 重计算的只读接口没有任何限流：`portfolio/risk`（400 天协方差）、`portfolio/performance`、`portfolio/attribution`、`portfolio/calibration`。
78. [C][P2] `theses/[id]/revisions` 与 `lab/backtests/[id]` 的 GET 同样无限流。
79. [C][P2] `auth/me` 无限流，且每个页面挂载都调用；至少按主体限频。

## 七、公开页与元数据

80. [?][P2] `/sample/zzz` 返回 HTTP 200 加 noindex 外壳（流式 `notFound()`），爬虫和探活看到软 404；`/thesis/<未知>` 同理需确认。
81. [V][P2] `/robots.txt`、`/sitemap.xml`、`/manifest.webmanifest`、`/favicon.ico` 都是 404（只有 `icon.svg`）。
82. [V][P2] `/sample/NVDA` 与 `/sample/nvda` 都 200 且内容相同，无 canonical 或重定向。
83. [V][P2] `/sample/*` 是静态快照却返回 `Cache-Control: no-store`。
84. [V][P2] 示例页没有 Open Graph/Twitter 卡片，分享预览很差。
85. [V][P1] 示例页情景行 `(-8.5%)`、`(+12.9%)`、`(+25.1%)` 是三年 CAGR（$198.4/$138 总回报 +43.8%，已核对），但没有标注，读者会当成总回报。
86. [V][P2] 示例假设标签（`> $1800 亿`、`> 72%`、`> 35%`）没有指标名与期间，第三个有歧义。
87. [V][P2] 375 px 示例页：统计标签`参考价 · 2026-11-20 快照`折成两行，把数值推到邻项下面。
88. [V][P2] 375 px 示例页：情景行是右对齐散文，`EPS × PE → 目标 (%)` 每行起点不同。改为固定列的网格。
89. [V][P2] 示例页导航显示小写 slug（`nvda`、`mu`），靠 CSS 转大写；复制与读屏得到小写。
90. [C][P2] viewport 导出没有 `themeColor`，移动浏览器外框不跟随应用主题（`layout.tsx`）。
91. [C][P2] 档案 `<title>` 五步相同，标签页与历史记录无法区分（`thesis/[id]/page.tsx:56`）。
92. [?][P2] 字体只加载 `latin` 子集，中文回落到系统字体，度量不同；检查混排基线与字重，并显式声明 CJK 字体栈。
93. [C][P2] `not-found.tsx` 对任何地址都写「未找到对应的研究档案」，CTA 对未登录访客指向登录页。
94. [C][P2] `RecoveryPanel` 只给标题与摘要：无原因、无「复制错误编号」，「返回驾驶舱」是整页刷新的 `<a>`，每次重试重复上报同一错误。
95. [C][P1] `global-error.tsx` 内联主题脚本没有带 `layout.tsx` 传的 CSP nonce，nonce 策略下被拦截：错误页闪默认主题并记一条 CSP 违规。

## 八、共享 UI 包

96. [C][P1] Toaster 对所有 toast 一律 `duration={3200}`，含错误，且没有关闭按钮（`toaster.tsx:14`）；错误可能没读完就消失（WCAG 2.2.1）。
97. [?][P2] Toast 在 `bottom-left` 偏移 24，桌面上压在 276 px 侧栏的账号与 Agent 按钮上；确认实际落点。
98. [C][P1] `Tooltip` 包裹 `disabled` 按钮永远不会打开（禁用元素吞指针事件），`识别`（`new-thesis-modal.tsx:19`）与`导出活公式 Excel`的「为什么不可用」提示出不来。用 `aria-disabled` 或包一层 span。
99. [C][P2] `SegmentedTabs` 有 `role="tab"` 但无 `id`、`aria-controls` 与对应 `tabpanel`。
100. [?][P2] `DialogModal` 与 `Sheet` 点遮罩或 Esc 即关闭，不检查未保存内容，账本、摩擦日志、新建档案里输入的内容可能丢失。
101. [C][P2] `DialogModal` 的 `subtitle` 是普通 `<p>`，未接入 `aria-describedby`。
102. [C][P2] `MarketSessionBadge` 写「美股盘中」，无交易所、时区与节假日判断；节假日的`休市参考`像数据错误。

## 九、输入

103. [C][P1] 22 个文件用 `type="number"`：焦点在框内滚轮会静默改动 EPS、概率、权重，粘贴 `1,200` 也不行。改 `type="text" inputMode="decimal"`，统一用 `parseNumberField`。
104. [V][P1] 中文输入法下的全角数字与标点（`１２．５`、`12,5`）解析为 `NaN`（node 已验证）。解析前先归一化全角。

## 十、第 6 轮新增（可靠性、同步、遥测）

105. [C][P1] `reportClientError` 的 digest 取 `error.digest ?? error.name`：客户端错误没有 digest，全部哈希成同一个「Error」，上报里看不出是哪一类错误，也没有消息、组件或堆栈片段（`report-client-error.ts:27`）。
106. [C][P2] 同一函数没有去重和节流：渲染错误循环或重试会连续上报同一条，既淹没遥测也消耗 `/api/telemetry/client-errors` 的限额。
107. [C][P1] 跨标签同步在本标签有未保存草稿时直接丢弃别的标签的更新且永不重试（`use-thesis-broadcast.ts` 的 `hasPendingDraft?.()`），随后保存会撞上 409；每次发送还新建并关闭一个 `BroadcastChannel`，`catch` 里 `void err`。
108. [C][P1] `acquireSecGlobalSlot` 在 6 次尝试后静默放行，数据库出错时也直接 `return`（失败即放开），会突破 SEC 的公平访问频率（`request-guards.ts:213-230`）。耗尽时抛错或延后任务，并记日志。
109. [C][P2] 行情缓存与限流表的清理放在请求里按 `Math.random() < 0.05` / `0.02` 触发（`quote-cache-store.ts:68`、`rate-limit-store.ts:60`）：偶发请求要多付一次无上限的 `DELETE`，结果还不可复现。移到 `jobs/tick`。
110. [C][P2] `flattenCatalysts` 的比较器永不返回 0（最后一行 `a 高影响且 b 非高影响 ? -1 : 1`），同级条目比较不自洽，排序不稳定（`catalyst-calendar-board.tsx:117`）。
111. [?][P2] 催化剂状态点一下在 待验证 → 已兑现 → 未兑现 之间循环（`catalyst-editor-row.tsx` `STATUS_CYCLE`），误点即改写判断，没有确认或撤销提示。
112. [C][P2] 手动财务行默认财年取日历年 `FY${new Date().getFullYear()}`、默认三行为去年及前两年（`manual-financials-helpers.ts:60-70`）；与 NVDA 等非日历财年冲突，同第 101/102 项类。
113. [C][P2] SOTP 导入遇 `pending` 只固定等 1.5 秒再取一次，仍未好就提示「请稍后刷新」（`sotp-sec-import.tsx:140`）；条文核对页（`filing-redline-view.tsx`）已有 8 次轮询，两处应共用。
114. [C][P1] 条文核对页轮询 8 次后仍 `pending` 时 `loading` 置 false，但渲染分支 `p.loading || p.data?.status === "pending"` 仍显示骨架屏，永远转圈且无超时说明与重试（`filing-redline-view.tsx:58,120`）。
115. [?][P2] 市场基准卡的请求依赖 `currentPrice`：价格框每次改动或行情刷新都会重新请求 `/api/market/benchmarks`（450 ms 去抖），且 URL 带价格；失败时只剩一个无原因的重试按钮。
116. [C][P2] 服务端仍有 67 处 `toISOString().slice(0,10)` / `todayIsoUtc`，其中 `portfolio/risk` 把 UTC 日期作为用户可见的「截至」日，东八区早 8 点前显示昨天。
117. [C][P2] `portfolio-calibration.ts:224` 对传入的 `m.positionRows` 就地 `sort`，违反 `packages/core/src/math` 纯函数约定，调用方复用数组时被改动。

## 十一、待加门禁（修复同时落地）

118. Guard：`<Tooltip>` 的唯一子节点是 `disabled` 按钮（第 98 项）。
119. Guard：`onKeyDown` 里 `key === "Enter"` 而无 `isComposing` 判断（第 29 项）。
120. Guard：`packages/core` 与 `features` 里的 `?? 99` 等魔法无穷值（第 52 项）。
121. 回归测试：退出登录后 `localStorage` 不再有 `kanon-byok-config`、`kanon-market-provider-config` 与草稿（第 12 项）。
122. Guard：用户可见的 `err.message` 与 `jsonError(...)` 里的英文串（第 40、72、76 项）。

## 先修的清单

- **数据与安全**：12、13、43、48、49、50、57、58、62、65、67、76、95、108。
- **流程**：1、6、11、29、44、45、53、85、96、98、107、114。
- 其余为打磨，或标 [?] 的需先复现。

## 复跑

```bash
pnpm build && pnpm ux:sweep
```

结果写入 `apps/web/test-results/ux-sweep.md`；`KANON_SWEEP_SHOTS=1` 每个页面状态存一张截图。P0/P1 令运行失败。修完一项就从本文件删除它，并补测试或门禁。
