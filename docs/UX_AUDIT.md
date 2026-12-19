# 走查待办（UX / Bug / 交互）— 2026-12-18

只列**尚未解决**的问题。前四轮走查的 142 项已全部修复、验证或判定无需改动，细节见 git 历史（`ae93a2d`、`24b962c`、`a6b6fef`），不再保留。已固化的防线在 `scripts/guards/gates-ux.mjs` 与 `pnpm ux:sweep`（40 个页面状态，0 findings）。

**方法**：第 5 轮（浏览器 + 代码）与第 6 轮（API 路由、遥测、同步、定时任务、排序比较器的静态走查）。其中认证与本地存储、网络层、行情与总览、财务逻辑、API 与可靠性、同步与流程六批已修复并从本文件删除，回归测试与门禁见 `scripts/guards/`（`gates-ux.mjs`、`api-security.mjs`）；原「财务逻辑」第 71 项（Murphy 分解）无法复现——该函数没有任何界面或接口调用，已删除。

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
12. [C][P2] `inviteRequired` 在 `/api/auth/me` 返回后才替换，邀请码字段首屏后出现或消失（布局跳动）。改由服务端决定。
13. [C][P2] 手机号改变后 `needsTotp` 不重置，上一个账号的两步验证提示留在屏幕上。
14. [?][P2] 邀请码未做 trim/大写/连字符归一，粘贴带空格或小写可能被拒。

## 二、键盘、输入法与交互

15. [C][P1] 演示模式 Space/方向键无条件 `preventDefault`，焦点在 `打印`、`退出`、页码按钮上时无法用空格触发（`present-keyboard.ts`）。
16. [C][P2] `/thesis/:id/present?slide=3` 先画第 1 页再跳转，查询参数在 hydration 后的 `useEffect` 里读取（`present-deck.tsx`）。
17. [C][P2] 演示模式没有触摸滑动，平板是最常见的演示设备。
18. [C][P2] 页码按钮用 `aria-current="page"` 但无 `tablist`，翻页不播报（`aria-live`）也不移动焦点。
19. [C][P2] 驾驶舱快捷键无 `event.repeat` 保护：按住 `t` 主题闪烁，按住 `v` 视图来回切（`use-cockpit-shortcuts.ts`）。
20. [C][P2] 画布快捷键 `1`–`5`、`f`、`[`、`]` 在菜单、气泡、抽屉打开时不暂停（只看 `disabled`），`[`/`]` 也没 `preventDefault`。
21. [C][P2] ⌘S 在没有未保存内容或 `canSave` 为假时仍被 `useDirtyGuard` 吞掉，没有「已是最新 / 无法保存的原因」反馈。
22. [C][P2] `useDirtyGuard` 只拦关闭标签与刷新，不拦站内导航（Next 链接、步骤切换）。
23. [?][P2] 每个挂载的 `useDirtyGuard` 都加一个 window 监听，⌘S 会触发全部；确认每步只挂载一个编辑器。
24. [C][P1] Enter 处理不看输入法组合态：确认拼音候选的那一下 Enter 会提交写了一半的驳回理由（`inbox-decision-actions.tsx:42`）并触发识别（`new-thesis-modal.tsx:63`）。检查 `event.nativeEvent.isComposing`。
25. [?][P2] 驳回理由输入框里的 Esc 取消字段但不阻止冒泡，整张收件箱抽屉可能一起关闭。
26. [C][P1] 收件箱 `已执行` 一次点击、无确认、无撤销，印章不显示时间（`DecisionStamp`）。
27. [C][P2] 已驳回印章整段打印理由（最长 500 字）在一行里，应截断并加提示。
28. [C][P2] 账号头像用 `displayName.slice(0, 1)`：emoji 被劈成乱码，空名显示空白（`account-menu.tsx:51`）。
29. [C][P2] 退出登录无确认，也不等待挂起的自动保存。
30. [C][P2] 「选中文字提问」只监听 `mouseup`/`keyup`，触屏设备永远不出现（`use-selection-ask.ts`）。
31. [C][P2] 同一 hook 在任何捕获阶段滚动时关闭（含嵌套容器与程序滚动），指针还在上面时按钮就消失。
32. [?][P2] Agent 抽屉用 `f` 全屏、画布用 `f` 专注，同时挂载时两个监听都会触发。
33. [?][P2] 使用遥测（`trackUsage` 的 scope 含档案 id）在设置里没有披露或关闭入口。
34. [C][P2] `flushUsage` 先从队列删事件再发请求，非 401 的失败静默丢事件；一次 401/403 让遥测关到下次整页刷新。

## 三、行情与总览

35. [C][P2] 搜索已覆盖 ticker 变体（`BRK.B`/`BRK-B`）、假设与业务筛选文本，但仍不支持拼音首字母检索中文名称（需要引入拼音字典依赖）。

## 四、公开页与元数据

36. [?][P2] `/sample/zzz` 返回 HTTP 200 加 noindex 外壳（流式 `notFound()`），爬虫和探活看到软 404；`/thesis/<未知>` 同理需确认。
37. [V][P2] `/robots.txt`、`/sitemap.xml`、`/manifest.webmanifest`、`/favicon.ico` 都是 404（只有 `icon.svg`）。
38. [V][P2] `/sample/NVDA` 与 `/sample/nvda` 都 200 且内容相同，无 canonical 或重定向。
39. [V][P2] `/sample/*` 是静态快照却返回 `Cache-Control: no-store`。
40. [V][P2] 示例页没有 Open Graph/Twitter 卡片，分享预览很差。
41. [V][P1] 示例页情景行 `(-8.5%)`、`(+12.9%)`、`(+25.1%)` 是三年 CAGR（$198.4/$138 总回报 +43.8%，已核对），但没有标注，读者会当成总回报。
42. [V][P2] 示例假设标签（`> $1800 亿`、`> 72%`、`> 35%`）没有指标名与期间，第三个有歧义。
43. [V][P2] 375 px 示例页：统计标签`参考价 · 2026-11-20 快照`折成两行，把数值推到邻项下面。
44. [V][P2] 375 px 示例页：情景行是右对齐散文，`EPS × PE → 目标 (%)` 每行起点不同。改为固定列的网格。
45. [V][P2] 示例页导航显示小写 slug（`nvda`、`mu`），靠 CSS 转大写；复制与读屏得到小写。
46. [C][P2] viewport 导出没有 `themeColor`，移动浏览器外框不跟随应用主题（`layout.tsx`）。
47. [C][P2] 档案 `<title>` 五步相同，标签页与历史记录无法区分（`thesis/[id]/page.tsx:56`）。
48. [?][P2] 字体只加载 `latin` 子集，中文回落到系统字体，度量不同；检查混排基线与字重，并显式声明 CJK 字体栈。
49. [C][P2] `not-found.tsx` 对任何地址都写「未找到对应的研究档案」，CTA 对未登录访客指向登录页。
50. [C][P2] `RecoveryPanel` 只给标题与摘要：无原因、无「复制错误编号」，「返回驾驶舱」是整页刷新的 `<a>`。
51. [C][P1] `global-error.tsx` 内联主题脚本没有带 `layout.tsx` 传的 CSP nonce，nonce 策略下被拦截：错误页闪默认主题并记一条 CSP 违规。

## 五、共享 UI 包

52. [C][P1] Toaster 对所有 toast 一律 `duration={3200}`，含错误，且没有关闭按钮（`toaster.tsx:14`）；错误可能没读完就消失（WCAG 2.2.1）。
53. [?][P2] Toast 在 `bottom-left` 偏移 24，桌面上压在 276 px 侧栏的账号与 Agent 按钮上；确认实际落点。
54. [C][P1] `Tooltip` 包裹 `disabled` 按钮永远不会打开（禁用元素吞指针事件），`识别`（`new-thesis-modal.tsx:19`）与`导出活公式 Excel`的「为什么不可用」提示出不来。用 `aria-disabled` 或包一层 span。
55. [C][P2] `SegmentedTabs` 有 `role="tab"` 但无 `id`、`aria-controls` 与对应 `tabpanel`。
56. [?][P2] `DialogModal` 与 `Sheet` 点遮罩或 Esc 即关闭，不检查未保存内容，账本、摩擦日志、新建档案里输入的内容可能丢失。
57. [C][P2] `DialogModal` 的 `subtitle` 是普通 `<p>`，未接入 `aria-describedby`。
58. [C][P2] `MarketSessionBadge` 写「美股盘中」，无交易所、时区与节假日判断；节假日的`休市参考`像数据错误。

## 六、输入

59. [C][P1] 22 个文件用 `type="number"`：焦点在框内滚轮会静默改动 EPS、概率、权重，粘贴 `1,200` 也不行。改 `type="text" inputMode="decimal"`，统一用 `parseNumberField`。
60. [V][P1] 中文输入法下的全角数字与标点（`１２．５`、`12,5`）解析为 `NaN`（node 已验证）。解析前先归一化全角。

## 七、待加门禁（修复同时落地）

61. Guard：`<Tooltip>` 的唯一子节点是 `disabled` 按钮（第 54 项）。
62. Guard：`onKeyDown` 里 `key === "Enter"` 而无 `isComposing` 判断（第 24 项）。

## 先修的清单

- **数据与安全**：51。
- **流程**：1、6、11、24、41、52、54。
- 其余为打磨，或标 [?] 的需先复现。

## 复跑

```bash
pnpm build && pnpm ux:sweep
```

结果写入 `apps/web/test-results/ux-sweep.md`；`KANON_SWEEP_SHOTS=1` 每个页面状态存一张截图。P0/P1 令运行失败。修完一项就从本文件删除它，并补测试或门禁。
