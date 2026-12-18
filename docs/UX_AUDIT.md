# UX walkthrough audit — 2026-12-17

Scope: one pass as a first-time investor through overview, filter views, quick preview, thesis steps 1–5, IC Agent, new-thesis flow, ledger, present mode, lab, 404, mobile (375px) and dark theme. Run against `kanon-web` (demo workspace, live quotes).
Pass 2 (below, items 25+) covered inbox, ledger form, stress test, rebalance, IBKR import, calibration, weekly report, command palette, shortcuts, sort, workbench settings (all 6 tabs), account menu, step-4 sub-tabs, hypothesis/catalyst editing, decision form, new-thesis edge inputs, 375/800/1024px, dark theme, login/register redirect, sample page. Still not covered: a real ⌘S save round-trip, IBKR file import, MCP token generation, 2FA, password change, CSV export/JSON import, quarterly review writing, the 认知校准 / 投研备忘录 tabs of step 5, light theme at every width.
About 45 distinct flows were exercised across both passes; the "50 rounds" target is not fully met. Treat the lists as a backlog, not a complete one.

Priorities: **P0** wrong or contradictory numbers, **P1** confusing flow, **P2** polish.

## Status (2026-12-18, backlog closed)

Re-run the walkthrough with `pnpm build && pnpm ux:sweep` → `apps/web/test-results/ux-sweep.md` (all findings in `ux-sweep.json`; `KANON_SWEEP_SHOTS=1` saves a screenshot per page state). Last run: 40 page states, **0 findings**. P0 and P1 (now including `target-size`) fail the run.

- **Fixed**: 1–23, 25–51, 53–64, 66, 67. Notable: 1 (step 4 labels its odds 按参考价 … 计算, so it no longer reads as a second number for the same stock), 3 (odds pause once price drifts >50% from the modelled price), 39 (证伪预警 requires dated evidence, appended to the note), 47 (price ribbon sticks only on desktop), 55/56/62 (one base-layer rule: every button, link-button, tab and select is ≥24px, ≥40px on touch).
- **Verified, no change**: 12, 16, 34, 46 (see earlier notes).
- **Measured**: 65 on a production build (`pnpm perf`, 4× CPU and 10 Mbps throttling): LCP 0.30–0.71s, CLS ≤ 0.008, 290–495 KB JS (compressed), 25–41 requests, no console errors.
- **Locked by guards** (`scripts/guards/gates-ux.mjs`): ad-hoc odds formatting, empty sample shown as 100%, inputs without an accessible name, horizontal scroll without `kanon-scroll-x`, `title=` tooltips. The sweep blocks small touch targets.
- **Not actionable**: 24 is dev-only; 52 lists strengths to keep.

## Fixed in this pass

- Overview cards had different internal row heights (notice banner / 1- vs 2-line excerpt shifted dividers and footers). Cards now share rows through CSS subgrid (`row-span-4 grid-rows-subgrid` on wrapper, article and card; row gap moved to `mb-5`). Verified at 1400px (2 columns, 2 rows) and 375px.
- Excerpt block always renders (placeholder `尚未写下核心判断`) so the subgrid always has four rows. Its height is exactly two lines so `line-clamp` does not leak a third line.

## P0 — numbers that disagree

1. **Same thesis, four different odds.** NVDA: top bar `赔率 2.16×`, overview card `2.15×`, step 4 header `赔率 1.86×`, present mode `1.9×`. Reference prices also differ (`$134.96` live, `$135` sidebar, `$138` step-4 input / present). One price source (live quote vs stored reference) must be chosen per surface and labelled. Start at `repriceValuationSummary` and the step-4 `当前参考价` input.
2. **Stale seed numbers flash before live quotes.** SSR HTML shows MU `现价 $108 / 赔率 3.72× / 买点内`; after hydration it becomes `$831 / 赔率 0.00× / 溢价 375%`. Sidebar badges flip the same way. Render a skeleton or hold the numbers until the quote resolves, or mark them "上次保存价".
3. **Demo data is far from the market.** MU base target $175 vs live $831 gives `-79% · 赔率 0.00×`, `3 年复合年化 -40.5%`, notice "现价高于乐观目标 224.7%" on every first-run card. First impression is a broken product. Refresh seeds or scale scenarios from the live price.
4. **Odds `0.00×` vs `∞`.** Price above target shows `赔率 0.00×` (looks like missing data); new thesis shows `赔率 ∞` with a red `∞` in the sidebar. Use `—` with a reason ("现价已高于目标" / "尚未设定情景").

## P1 — flow and logic

5. **New thesis is born "alarmed".** AAPL right after creation: step 4 shows two warnings ("参考价低于悲观目标 0.0%" and "悲观目标价不低于中性基准"), `偏紧` badge and `∞` odds, because all three scenarios equal the price. Untouched defaults should show a neutral "先填写三情景假设" empty state, not warnings.
6. **Reference price input shows raw float** (`327.94080…`). Round to 2 decimals on display; keep precision internally.
7. **Create-thesis latency without feedback.** After "创建并开始研究" the button spins ~10s (dev) with the modal frozen. Navigate optimistically or show progress text ("正在建立研究档案…").
8. **Modal layout jumps** when ticker identify resolves (price chip row inserts, modal grows and re-centres). Reserve the row.
9. **Sample chips ignore existing theses.** `TSM · 台积电` is offered while TSM is already tracked. Hide or mark "已跟踪" and link to it.
10. **Auto-suggested sector tag is generic** (`美股深度跟踪`) for every identified ticker. Prefill from the identify response or leave empty with placeholder.
11. **IC Agent open feedback.** Clicking `IC Agent` shows nothing for ~1s (no skeleton); a second click risk. Open the drawer instantly with a loading state.
12. **Filter views with 0 results keep header stats** (`3 跟踪 · 30% 已配 · 1 预警`) while the body says empty; fine, but the sidebar highlight on `高赔率机会` also keeps `研究总览` visually active for a moment. Check active-state logic in `cockpit-sidebar-sections.tsx`.
13. **Navigating away with a typed draft** gave no prompt; draft was restored later (good), but nothing tells the user it was kept. Add a subtle "草稿已保留" indicator, or confirm autosave state in the step header.
14. **Overview has no "last updated" for quotes**, and no indication when a quote fails. Add a staleness cue.

## P2 — visual and copy polish

15. Cards without a breach notice leave an empty band under the range rail (side effect of equal rows). Consider moving the notice into the header row, or filling the slot with the `15% 安全买点` hint.
16. Sticky top bar on thesis pages is translucent; scrolling text bleeds through behind `NVDA · 盘中 · 赔率`. Raise opacity or add backdrop blur.
17. Quick preview sheet: content overlaps the page behind it during the slide-in (dark theme); check animation order and scrim opacity.
18. Header meta `3 跟踪 · 30% 已配 · 1 预警` mixes three unrelated facts with the same weight; `已配` is not self-explanatory (allocated?).
19. Ledger: `冲销` button label is ambiguous (reverse entry?); header `净值（按成本）` next to `TWR – / EPV – / 最大回撤 –` shows three dashes without explaining why.
20. Step pages end with large empty space (step 5 with one decision). Move the prev/next footer up or make it sticky.
21. Present mode `Esc 退出` control and `打印` are small and low-contrast on dark; reference price label should say where `$138` comes from.
22. `导出活公式 Excel` looks disabled on a new thesis without saying why.
23. Lab (`/lab`): ticker empty by default and start/end date fields use native pickers that clash with the dark theme; no sidebar, only a back arrow, so users lose context.
24. Dev-only: Next.js `N` badge overlaps bottom-left sidebar controls (not shipped).

## Next steps for whoever picks this up

1. Fix P0 #1 first: write a regression test that renders the same thesis through card, step header, top bar and present mode and expects one odds value for one price.
2. Add the missing walkthrough areas (settings, inbox, stress test, calibration, login/register, sample pages) and repeat at 1280, 1024 and 375px, light and dark.
3. Keep `pnpm check && pnpm verify` green; e2e matrix lives in `apps/web` (`pnpm test:e2e`, run outside the sandbox).

---

# Pass 2 — additional findings (2026-12-17)

Same priorities. Numbering continues. Items marked (verify) were seen once and need a second reproduction.

## P0 — wrong or misleading data

25. **Empty data shown as 100%.** Calibration drawer: `零杠杆守则率 / 冷静决策占比 / 顺向决策胜率` all read `100%` with 0 attributed trades (`判断正确·盈利 0` etc.). Missing must render `—` with "样本不足". Same drawer says `加权认知校准分 89`; the weekly report calls the same number `加权纪律分`. Pick one name.
26. **Return disagrees across surfaces.** Calibration lists TSM/NVDA/MU `总回报 +0.0%` while the stress-test drawer and calibration table show `浮盈 +16.9% / +19.2% / +12.5%` for the same holdings.
27. **Inbox alerts use stale prices.** `MU 价格进入 15% IRR 区间, 现价 $108.00` and `NVDA 现价 $138.00` while live prices are $830+ and $135. Alerts carry no timestamp or "已过期" state, and `已执行` (executed what? the product does not trade) / `忽略` have no explanation.
28. **Odds `0.00×` labelled `均衡`.** Stress drawer: `加权赔率 0.00× · 组合期望 均衡`, `集中度 HHI 3689 · 集中持仓`, yet the footer always says `当前零杠杆仓位与现金缓冲处于稳健抗压区间` (static green reassurance, also shown on the rebalance and IBKR tabs where it is irrelevant). A `共振熊市 -14.6%` scenario sits right above it. Make the footer data-driven or remove it.
29. **`NAV 覆盖率 0.0%` is a tiny grey caption** under the stress cards: the real warning ("账本持仓日频行情不足 60 个交易日") is easy to miss while all numbers above look authoritative. Promote it to a banner and grey out dependent metrics.
30. **Sparkline fakes a spike.** At live MU $835 the overview sparkline stays flat then shoots up on the last point (stale seed history stitched to the live price). Do not append the live quote to a series it does not belong to, or mark the join.
31. **Reverse DCF shows `历史 EPS 年化 196.2%`, `历史 − 隐含 +185.6pct`, `所需优势期 30 年`.** Technically computed from FY2023 EPS $0.17, but meaningless as a decision input. Cap/flag outliers ("基数过小，仅供参考").

## P1 — flow and feedback

32. **Toasts cover the drawer header.** Validation and success toasts appear top-centre of the drawer and sit on top of the title/tabs (ledger "请输入大于 0 的数量或金额", rebalance "请至少填写…", settings "已校准 4 只标的…" stays ~5s over the next tab's title). Move toasts to the bottom or inline field errors.
33. **Ledger/rebalance validation is toast-only**: no red field, no focus. Negative quantity `-5` is accepted into the field. Rebalance quick chips (`减 NVDA`, `加 AAPL`) fill the ticker but not the weight and do not focus it, then the submit fails.
34. **No pending state on `立即校准`** (≈2s, button looks idle). Add spinner/disabled.
35. **Autofocus missing.** `⌘K` palette and `N` new-thesis modal both open without focusing the input; fast typists lose the first characters (reproduced twice). Focus on open.
36. **Palette fuzzy match is noisy.** `nvda` returns `NVLink`, `EV/EBITDA`, `ROIC` glossary entries. Empty state `未找到匹配项` offers no next action (e.g. "新建标的 ZZZZ"). `,` shortcut for settings did not fire after closing a menu (verify).
37. **Step-4 sub-tabs (`情景/驱动/反向 DCF/模型/同业`) change content below a tall fixed hero**, so clicking a tab shows no visible change in the viewport. Scroll the panel into view or collapse the hero when a non-scenario tab is active.
38. **Stale tab count after delete.** Step 2: delete the only catalyst → body shows `暂无催化事件` but the tab still reads `催化剂日程 1`. Deletion has no confirm and no undo.
39. **Hypothesis title is a single-line input** clipped by the status control (`Apple Inc. 核心产品保持份…`); hover adds reorder arrows that squeeze it further. Use an auto-growing textarea. Changing a hypothesis to `证伪预警` saves instantly with no prompt for evidence, which is the point of the feature.
40. **Decision form pre-selects answers** (`耐心持有`, `冷静理性`). Emotion self-check defaults to the flattering option, which defeats it. Start unselected and gate signing on a choice.
41. **Identify keeps stale fields.** New-thesis modal: identify `ZZZZ9` (fills company name `ZZZZ9`, sector `美股深度跟踪`), then identify `NVDA`: price updates but company name stays `ZZZZ9`. Duplicate NVDA is only rejected at submit via a toast with no link to the existing thesis ("请直接进入原画布编辑").
42. **Header chip `30% 已配` opens the stress-test drawer**; nothing hints that it is clickable. `1 预警`/`1 买点` chips likewise act as filters without affordance. Add chevron/hover state or tooltips.
43. **Sort menu** (`默认/赔率/年化/安全边际`) has no direction toggle and no visible active-sort indicator after closing.
44. **Account/data gaps.** Data tab offers `导出 CSV` (赔率台账 only) and `导入 JSON 备份` — there is no JSON export to produce that backup. Settings rows `安全买点年化门槛 15%/20%` and `零杠杆风控约束 已启用` look like controls but are read-only badges.
45. **Weekly report rows are not links** (复核雷达, 待兑现催化剂, 证伪预警): the user must close the drawer and navigate manually. The report counts the brand-new empty AAPL thesis (`在研 4 标的`, discipline score 89).

## P2 — layout and polish

46. **800×600 viewport: thesis sidebar summary card collides with the pinned bottom buttons** (`安全边际 32%` then `15% 安全买点` hidden under `投研 Agent`). Make the middle region scroll or hide the summary below a height.
47. **Mobile (375px) thesis pages:** two sticky layers (header + price/odds bar) take ~110px, the price bar floats with a gap where content shows above it; wide tables clip the last column with only a thin scrollbar as affordance; `⌘J`/`⌘K` hints appear in the mobile drawer on a touch device; supplier trash icons are tiny and adjacent to `挂载假设`.
48. **First paint stale-then-live flicker is also visible on every cold load of the overview, mobile and desktop** (see item 2); the sidebar `赔率` column flips (`3.7×` → `0.0×`) with it.
49. **Settings ▸ 账号安全:** password placeholder truncates (`新密码（8–64 位，含字母、数字与符…`); phone shown masked but no change action; token config JSON keeps `kanon_pat_YOUR_TOKEN` (verify whether it fills after generating a token).
50. **Inbox `⋯` menu holds a single action** (`生成并复制 .ics 订阅`) — promote it to a visible button. Rule toggles show both a switch and `已开启` text (redundant), and `开启纪律提醒 / 开启预测到期` have no explanation.
51. **Sample page** (`/sample/nvda`) is dated 2026-11-20 with `参考价 $138 / 赔率 1.86×`: another number for the same stock. Fine for a snapshot, but label it as such near the numbers, not only in the byline.
52. Positive findings worth keeping: `/` filter focus and `Esc` clear, `j/k` + `Enter` card navigation, draft preserved across step switches, `已保存` indicator, gated `签字入账`, duplicate-ticker guard, unknown-ticker fallback message.

---

# Pass 3 — scripted sweep (2026-12-17)

Honest scope: 1000 hand-clicked rounds are not achievable in one session. Instead a DOM audit script (accessible names, target size, overflow, clipping, contrast via canvas colour parsing and ancestor compositing, heading order, input labels, fixed/sticky overlap, iOS input zoom) was injected into pages and run across a matrix: 16 routes/views at 375px dark, 11 at 375px light/dark mix, 8 at 1440px light, plus performance observers on 3 pages. That is roughly 45 page-state cells × ~14 check classes ≈ 600 individual checks; a static grep of `apps/web/src` and `packages/ui/src` added ~10 more. Drawer/modal sweeps were attempted by script but returned identical results for every drawer (the dialog root did not change), so treat drawer-level automation as **inconclusive**; the manual drawer findings in pass 2 stand.

The code base is already clean on several mechanical checks (no `div onClick`, no hex colours in TSX, no `window.confirm/alert`, no sub-12px text classes, no page-level horizontal overflow on any route, no duplicate ids, no broken images). Keep those guards.

## A11y

53. **12 inputs on step 2 have no accessible name** (placeholder only): hypothesis title (`核心前提陈述…`, `hypothesis-editor-card.tsx:149`), observation metric (`例如：数据中心营收增速`), threshold (`例如：连续两季低于 20%`), evidence textarea. Same for the transcript textarea on step 3 and one on step 1. Add `aria-label`.
54. **Heading order skips**: step 2 `h1→h3 反向质询`, step 3 `h1→h3 财报与披露档案`, step 4 `h1→h4 悲观 · 25%` (cards). Present mode has **zero `h1`** (`/thesis/:id/present`).
55. **Tiny click targets on desktop**: header chips `30% 已配` (61×16) and `N 预警` (46×16), brand link `KANON 官网` (97×20), step back link `返回研究工作台` (90×20), `编辑仓位` (77×20), `绑定财报自动核验红线` (139×16), glossary popovers (58×22), sortable table headers `年化 CAGR` (76×16). Pad to ≥24px high (≥32 preferred).
56. **Mobile targets under 40px**: menu button 36×36, `Agent` 90×36, `新建` 79×36, tabs 32px high, `先看财务事实 →` chips 26px high, `8-K 重大公告提醒` bell 28×28, supplier trash icons, 51 small targets on step 2/3/4 each.
57. **Inputs below 16px font on mobile** (iOS zooms the page on focus): overview filter, every hypothesis/step-1 textarea (6), step-2 inputs (12), lab form (10), step-4 number input.
58. **Scrollable tab bars hide items off-screen on mobile** with no affordance: step 5 tabs `投研备忘录` and `演进日志` sit past the right edge; step 4 weight chip `高确信 15/55/30` is off-screen; the next-step button on step 3 is clipped.

## Layout / data tables at 375px

59. **Table view, peer comps, sensitivity matrix** keep desktop column sets: 43–49 text nodes and 13–17 buttons (sortable headers, 5×5 matrix cells) sit beyond the viewport. They are inside scroll containers (no page overflow), but there is no scroll shadow/hint and sortable header buttons are unreachable without horizontal scroll. Consider a card layout or sticky first column + fade edge.
60. **Overview cards for NVDA/AAPL report a child clipped by the card** at 375px (`overflow-hidden` hides a child wider than the card; likely the rail legend or badge row). Check `ValuationAnchorPanel` legend and `TargetHeadline` badge wrap.
61. **Table header wraps CJK headings to two lines** (`财年`, `营业收入`, `毛利率`, `净利润` at 41px high) in step 1/3 financial tables at 375px; set `whitespace-nowrap` and shorten, or stack.
62. **Lab (`/lab`)**: 10 inputs under 16px, a clipped child, no `h1` check failure but back/theme buttons are 32×32.

## Contrast (light theme; threshold 4.5:1 for small text)

63. Status pills at 12px fall just under AA: `盘中` 4.35–4.37, `通过初筛` 3.99, `高现金流复利` 4.37, `口径一致` 4.37, `指引兑现` 4.38, `偏多催化` 4.37 (7 nodes on step 3). Darken the pill foreground tokens a few percent. Dark theme: no failures detected (verify muted greys manually; the script samples one node per text signature).

## Performance / timing

64. **Quotes request takes ~910ms** (`/api/market/quotes`) while LCP is ~270ms, which is the direct cause of the stale-then-live flash (items 2, 48): the user sees seeded prices for ~0.7s. Either block those numbers behind a skeleton or SSR the latest quote.
65. Everything else is healthy on the dev server: CLS 0.010 (overview) and 0.000 (steps 3/4), DCL 74–116ms, 50–58 requests, ~16KB transferred (dev cache). Note this is `next dev`, so re-measure on a production build before trusting absolute numbers.

## Static scan notes

66. Two `outline-none` usages have no `focus`/`focus-visible` companion in the same class string: audit them for keyboard focus visibility.
67. ~40 `title="…"` attributes provide tooltips that never show on touch and are unreliable for screen readers; prefer the existing `Tooltip` component plus `aria-label`.

## Pass 4 status (2026-12-17)

Fixed in code, with guards: 68–83 and 84 (every mutating route now calls `checkWriteRateLimit`/`check*RateLimit`; `api-mutation-rate-limit` guard; `tokens` DELETE was found by the guard), 85 (`proxy.ts` allow-lists static asset extensions), 86, 88 (CSP `img-src` is `'self' data: blob:`), 90, 91–92 (quotes: 60 tickers, rejected ones are reported in `missingTickers`, auth before rate limit), 93 (MCP origin via `useSyncExternalStore`; `metadataBase` from `KANON_APP_URL`), all date items except fiscal defaults (`input-values.ts` local-day helpers, `ux-local-day` guard; calendar quarters are now labelled `CY`), the `Number(x) || n` coercions in position editor, forecast probability and ledger cash (`parseNumberField`), the raw-float calibrate input, `formatPct` everywhere in `apps/web/src` (`ux-single-pct-format` guard; capital-allocation buyback no longer shows 0% when missing), `transition-all` (`ux-no-transition-all` guard), settings exports via `kanonDownloadFile` with an error toast, collision-free catalyst and SOTP ids, forensics `unavailableChecks`, equity bridge `undisclosedItems`.

Closed in the follow-up pass (same day): production CSP uses a per-request nonce with `'strict-dynamic'` on `/`, `/lab` and `/thesis/*` (set in `proxy.ts`, `csp-policy.ts`; static `/login`, `/register`, `/sample/*` and API keep the static policy; e2e runs against `next start` with it enforced); chart text alternatives (`chart-summaries.ts`, `role="img"` with a data summary on all three charts); type-scale tokens `text-control/reading/step-title/display*` replace every `text-[Npx]` (`ux-type-scale` guard); covariance aligns series on their latest observations, rejects non-finite returns and reports 0 correlation for flat series; share CAGR returns null when fiscal years cannot be parsed; a missing net-income year blocks the compounder grade; FCF conversion carries its period; forensics `unavailableChecks` and DCF `undisclosedItems` are shown in the UI; earnings-delta fiscal year follows the company's last recorded quarter (blank without history); quotes are cached client-side for 15 s; hard-coded `$` replaced with `formatMoney` (`ux-single-money-format` guard). Verified, no change: streaming (every dynamic route already has `loading.tsx`, which streams a skeleton before the bootstrap query), PIT beta (callers already mark `outcomeBasis: "unavailable"`). Known limit: `global-error.tsx`'s theme script cannot carry a nonce (client component), so a fatal error page on a nonce route renders in the light theme.

## Not done (explicitly)

Drawer-level automation, ⌘S round trip, real file imports, 2FA/password flows, 768px and 1280px matrices, Safari/Firefox, reduced-motion, high-contrast mode, RTL/long-text/pseudo-locale stress, 200% zoom, screen-reader walkthrough. Each of these is a likely source of further findings.

---

# Pass 4 — static code walkthrough (2026-12-17)

Method: no browser this time. Ripgrep scans over `apps/web/src`, `packages/{core,ai,ui}/src` for classes the guards do not cover (route guards, UTC dates, `?? 0`, `Number(x) || 0`, hand-rolled formatters, `transition-all`, timers), then each hit was opened and read. Everything below is a verified code location, not a guess; `(verify)` marks items whose user-visible effect still needs a browser check. The code is already clean on many mechanical checks (no `console.*`, no `as any`, no `key={index}` except one skeleton, no file over 250 lines, every `localStorage` use is guarded), so the yield is concentrated in a few classes. Tags: **[API]** route hygiene, **[DATE]** timezone, **[DATA]** missing-is-not-zero, **[FMT]** one-formatter rule, **[UX]**, **[PERF]**.

## Route hygiene (AGENTS.md requires `checkPrincipalRateLimit` on every route)

68. [API] `api/auth/ai-credentials` writes/deletes stored provider keys with no rate limit.
69. [API] `api/auth/sessions` (DELETE revokes sessions) has no rate limit.
70. [API] `api/auth/profile` PATCH has no rate limit.
71. [API] `api/auth/logout` has no rate limit (low risk, but a class member).
72. [API] `api/theses/[id]` PATCH/DELETE has no rate limit.
73. [API] `api/theses/[id]/forecasts` has no rate limit.
74. [API] `api/theses/[id]/reviews` has no rate limit.
75. [API] `api/theses/[id]/notes` has no rate limit.
76. [API] `api/theses/[id]/model-versions` has no rate limit.
77. [API] `api/theses/[id]/guidance` has no rate limit.
78. [API] `api/theses/[id]/ic` has no rate limit.
79. [API] `api/theses/[id]/discipline` has no rate limit.
80. [API] `api/theses/[id]/peers` has no rate limit.
81. [API] `api/theses/[id]/earnings-delta` has no rate limit.
82. [API] `api/inbox` has no rate limit.
83. [API] `api/inbox/decisions` has no rate limit.
84. [API] No guard enforces the route checklist: add a `scripts/guards` rule that every mutating handler under `app/api` calls a `*RateLimit` helper and `verifySameOrigin`, with a fixture (the 16 gaps above prove prose is not enough).
85. [API] `proxy.ts` treats any path ending in `.xxx` (2–6 chars) as public, so `/thesis/abc.json` skips the login redirect. Pages still authenticate server-side (verify), but the shortcut should be an allow-list of static assets.
86. [API] `proxy.ts` keeps `/welcome` public although `next.config.ts` redirects it to `/login`; dead entry.
87. [API] CSP ships `script-src 'unsafe-inline'` in production; use nonces/hashes so XSS in a rendered note cannot execute.
88. [API] CSP `img-src … https:` allows any remote image: a pasted note with an image URL beacons the reader's IP. Restrict to known hosts or proxy.
89. [API] CSP has no `report-to`, so violations never reach `telemetry/client-errors`.
90. [API] `/api/market/quotes` silently drops invalid tickers and truncates to 24 (`parseTickerList`). `missingTickers` does not include them, so the 25th+ tracked thesis never gets a live quote and the UI cannot say why.
91. [API] The quotes rate limit runs before auth and is keyed per IP (60/min): offices/NAT share it, and unauthenticated traffic spends DB writes. Authenticate first, key by principal.
92. [API] `mcp-tokens-pane.tsx:203` falls back to a hard-coded `https://app.kanon.hk` origin during SSR and uses `window.location.origin` on the client, so the rendered MCP config can differ between server and client (verify hydration warning); also `metadataBase` in `layout.tsx` hard-codes the domain: read it from env.

## Dates and time zones (36 sites use `toISOString().slice(0, 10)`, which is the UTC day)

93. [DATE] Ledger trade date default and `max` (`ledger-tx-draft.ts:33`, `ledger-tx-form.tsx:97`): before 08:00 in UTC+8 "today" is yesterday, so today's trade is rejected by `max`.
94. [DATE] Forecast due check (`forecast-ic-parts.tsx:67`) flips at UTC midnight, not the user's.
95. [DATE] Forecast default resolve date uses `setUTCFullYear(+1)`: from Feb 29 it lands on Mar 1.
96. [DATE] Falsification evidence date (`falsification-prompt.tsx:17`) stamps the UTC day on the evidence the gate is built around.
97. [DATE] Investment memo prints `new Date()` (`investment-memo-card.tsx:83,147`), i.e. the print date, not the memo's generation date; reprinting next week re-dates a signed record.
98. [DATE] Lab default start/end dates (`lab-defaults.ts:48`) use the UTC day.
99. [DATE] `isHistoricalBackfillTrade` compares the UTC day of `enteredAt` with a local `tradeDate` string, so a same-day entry near midnight can be classed as a backfill.
100. [DATE] `api/theses/route.ts:104` stamps new theses with the UTC day.
101. [DATE] `earnings-delta-open-form.tsx:39` defaults `fiscalYear` to the calendar year; NVDA's fiscal year ends in January, so the default is wrong for many tickers.
102. [DATE] `note-composer.tsx:23` derives `FY25 Q2` from the calendar date; same fiscal-calendar error, and the label is stored.
103. [DATE] `quarterly-review-composer.tsx:28` builds the review period from `now`, same assumption.
104. [DATE] Pick one `localDay()` helper in `shared/lib` (and one `utcDay()` for server jobs), then add a guard against the raw slice in `apps/web/src/features`.

## Missing is not zero

105. [DATA] `sec-forensics.ts:144,148,173`: missing SBC%, share CAGR or Sloan accrual read as 0, so "no red flag" and "not computable" look identical. Return an `unknown` state.
106. [DATA] `sec-forensics.ts:152` treats missing net income as 0 when testing owner-FCF contradictions.
107. [DATA] `computeShareCagr` returns `null` whenever any year-over-year change is ≥1.8× (splits), with no reason; the panel shows `—` and the user cannot tell split-distortion from missing data.
108. [DATA] `computeShareCagr` falls back to `rows.length - 1` as the span when a fiscal year cannot be parsed or years have gaps, silently mis-annualising.
109. [DATA] `equity-bridge.ts:49-52,66`: undisclosed leases, preferred, minority interest, non-operating assets and RSUs become 0, so the equity bridge looks complete when inputs were absent. Carry a `disclosed` flag per line.
110. [DATA] `classifyQuality` defaults capex intensity to 100 for the compounder test but 0 for the capital-intensive test; the same missing value pushes in opposite directions.
111. [DATA] `hasNegativeNetIncome` ignores `null` years, so a company with undisclosed losses can still grade as `compounder`.
112. [DATA] `computeCashMetrics` sums FCF/NI over every year that has both and labels the ratio without a period; AGENTS.md requires period attached ("FY19–FY24 累计").
113. [DATA] `betaPit` returns `null` under 60 common days with no reason surfaced; the card should say "样本不足 (N/60 天)".
114. [DATA] `covariance.ts` fills missing return observations with 0 (`s[k] ?? 0`), which shrinks variance and correlation for thin series (verify upstream guarantees equal lengths).
115. [DATA] `discipline-fields.tsx:107`: clearing the price field stores `0`, not "unset".
116. [DATA] `custom-probability-strip.tsx:19`: clearing a probability stores 0%, which silently re-weights the other scenarios.
117. [DATA] `position-editor-panel.tsx:198-199`: blank weight becomes 0%, an invalid cap becomes 15% without telling the user.
118. [DATA] `forecast-and-ic-panel.tsx:76`: an invalid or blank probability becomes 50%, i.e. a made-up forecast enters the calibration record.
119. [DATA] `ledger-sheet-parts.tsx:101`: blank cash text becomes `"0"`.
120. [DATA] `live-quote-panel.tsx:9` initialises with `String(thesis.currentPrice)` (raw float again, see item 6) and `useEffect(() => setPriceText(...))` overwrites what the user is typing whenever the quote refreshes.
121. [DATA] `apiCalibratePriceAnchor(...).finally(...)` has no `catch`: a rejected call leaves no toast and an unhandled rejection.

## One value, one formatter (the guard only catches odds)

122. [FMT] `valuation-signals.tsx:45` formats a gap with raw `toFixed`.
123. [FMT] `valuation-reverse-dcf-panel.tsx:74,81` format CAGR and `pct` gaps by hand.
124. [FMT] `sec-financial-chart.tsx:36,62,69` hand-roll `$…B`, gross margin and EPS formatting (negative sign handled three different ways).
125. [FMT] `live-odds-banner.tsx:110,207` show the base EPS CAGR and the reference price with raw `toFixed`, and the price has no fetched-at time next to it.
126. [FMT] `live-price-sync-chip.tsx:39` formats the drift percentage by hand.
127. [FMT] `sensitivity-matrix-card.tsx:17-21,101,122` format price, CAGR and return in five different ways inside one component.
128. [FMT] `scenario-editor-card.tsx:82,91` format EPS and P/E by hand.
129. [FMT] `hurdle-ladder-card.tsx:36,54` format the gap and Kelly break-even rate by hand.
130. [FMT] `canvas-commands.tsx:155` shows `$…toFixed(1)` in the command palette, a third precision for the same base target.
131. [FMT] `sample-sections.tsx:86` formats sample CAGR by hand.
132. [FMT] `valuation-sparkline.tsx:189` and `equity-curve-chart.tsx:43-44` format tooltips locally inside `@kanon/ui`; expose a formatter prop so `apps/web` passes the shared one.
133. [FMT] `$` is hard-coded in 10+ components; currency is not attached to the value (AGENTS.md: keep currency attached). Breaks as soon as an ADR or HK listing is tracked.
134. [FMT] Extend `gates-ux.mjs` to flag `.toFixed(` inside `features/**/*.tsx` outside `lib/format*`.

## Interaction, motion and performance

135. [UX] `settings-panes.tsx:69,109` start exports with `window.location.assign("/api/export/…")`: a 401/429/500 navigates the whole app to a JSON error page and loses unsaved drafts. Use `fetch` → blob → download with a toast on failure.
136. [UX] `sotp-sec-import.tsx` uses `setTimeout` with no `clearTimeout`; state is set after unmount when the drawer closes.
137. [UX] `Number(x) || fallback` appears in 8 inputs, none showing an inline error (see the DATA block); one `parseNumberField` helper returning `{ok, value}` would fix them together.
138. [PERF] `transition-all` in 5 places (`scenario-editor-card:67`, `strategy-lab-page:55`, `lab-config-panel:28`, `custom-probability-strip:86`, `earnings-delta-panel:78`) animates layout properties; list the properties and add a guard.
139. [PERF] 255 `"use client"` files and only 2 `<Suspense>` boundaries: server data on `/thesis/[id]` blocks the whole page instead of streaming step panels (verify with a production build trace).
140. [UX] Arbitrary type sizes bypass the scale: `text-[15px]` ×19, `text-[26px]` ×6, plus one each of 13/16/28/32/38px. Add `text-body-lg` / `text-display-sm` tokens.
141. [UX] Charts in `packages/ui/src/charts` carry only a handful of `aria-*` attributes for five SVG components; give each a `role="img"` with a one-sentence summary and a data-table fallback (verify per chart).
142. [UX] Quote freshness: the 910 ms `/api/market/quotes` call (item 64) has no stale-while-revalidate on the client, so every route change re-fetches. Cache the last response in memory for ~15 s and show its age.

---

# Pass 5 — browser + code walkthrough (2026-12-18)

Method: the dev server (`kanon-web`, port 3200) was driven for the public surface (`/login`, `/register`, `/sample/nvda`, 375 px and 1024 px, header/route probes via `fetch`). The authenticated app could not be entered because registration is invite-only and the PGlite dev database cannot be opened by a second process, so everything behind login was read from code (auth, shortcuts, fetch/autosave, quotes, `packages/core/src/math`, `packages/ui` overlays, selected API routes). Numbers 1–142 above are not repeated.

Tags: **[V]** reproduced in the browser or with node this session, **[C]** confirmed by reading the code but not reproduced at runtime, **[?]** plausible, needs a repro before fixing. Priorities as before; the P0/P1 shortlist is at the end.

## Auth and entry

143. [V][P1] Login/register submit buttons are `disabled` with no stated reason. The explanatory message in `onSubmit` (`login-form.tsx:91`, `use-register-state.ts:39`) is unreachable because a disabled default button blocks implicit submit. Keep the button enabled and validate on submit, or show the missing requirement under the button.
144. [V][P1] Register is a dead end without an invite: the field only carries a faint `仅限邀请` hint, with no "how do I get one" link, waitlist or contact.
145. [C][P2] Server errors render in a bare `<p role="alert">` that is not tied to a field (`aria-describedby`, `aria-invalid`) and is not cleared when the user edits.
146. [C][P1] After `TOTP_REQUIRED` the two-step field slides in but is not focused (`login-form.tsx:104`), and the explanation sits below the button.
147. [C][P2] The two-step field uses `inputMode="text"`; the common case is a 6-digit code, so phones show the alphabetic keyboard. Switch to numeric until a non-digit is typed.
148. [V][P1] No "forgot password" path on the login page.
149. [V][P2] 375 px login footer: `创建新账号` and `免登录看示例档案` sit on different baselines.
150. [C][P2] Login and register finish with `window.location.assign` right after `toast.success`, so the welcome toast is destroyed by the reload and never seen (`login-form.tsx:108`, `use-register-state.ts:58`).
151. [C][P2] The Caps Lock hint appears only after a key event, not when the field gets focus (`password-field.tsx`).
152. [C][P2] Phone and password inline errors have no `aria-describedby`; screen readers announce the field as invalid without the reason (`phone-field.tsx`, `password-field.tsx`).
153. [C][P1] The clear-phone and show-password buttons are `tabIndex={-1}`, so keyboard users cannot reveal a password or clear the phone field (`phone-field.tsx:34`, `password-field.tsx:80`).
154. [C][P0] Logout never clears `localStorage`: the BYOK AI key (`kanon-byok-config`), the market-provider key and every autosave draft survive sign-out, so the next person on that browser inherits them and `useByokPresence` reports "has key" for a different account. Clear on `handleSignOut` and on login of a different user id.
155. [C][P1] Provider API keys are stored in plaintext in `localStorage`; any script injection reads them. Offer a "this session only" option (`sessionStorage`) and say where the key lives next to the field.
156. [C][P1] `writeStoredDraft` returns `false` on quota or private-mode failures and the autosave engine ignores it, while the UI promises the draft is kept (`draft-storage.ts`, `autosave-engine.ts`). Surface "本地草稿无法保存".
157. [C][P1] A signed-in user opening `/login?next=/thesis/x` is sent to `/` (`use-auth-entry.ts`, `window.location.replace("/")`), not to `next`.
158. [C][P2] Switching to `/register` drops `next` (`syncBrowserAuthUrl`), and the `?invite=` code stays in the address bar and history after it is read. Strip it with `replaceState` once consumed.
159. [C][P2] `inviteRequired` is replaced after `/api/auth/me` returns, so the invite field can appear or disappear after first paint (layout shift). Decide it on the server.
160. [C][P2] `needsTotp` is never reset when the phone number changes, so the previous account's two-step prompt stays on screen.
161. [?][P2] The invite code is not trimmed, upper-cased or hyphen-normalised before submit; pasted codes with spaces or lower case may be rejected.

## Keyboard, IME and interaction

162. [C][P1] Present mode: Space (and arrows) call `preventDefault` even when focus is on a button or link, so `打印`, `退出` and the slide pills cannot be activated with Space (`present-keyboard.ts`).
163. [C][P2] `/thesis/:id/present?slide=3` first paints slide 1 and then jumps, because the query is read in a `useEffect` after hydration (`present-deck.tsx`).
164. [C][P2] No touch swipe in present mode; tablets are the usual presenting device.
165. [C][P2] The slide pills are plain buttons with `aria-current="page"`, no `tablist`, and the slide change is not announced (`aria-live`) or focused.
166. [C][P2] Cockpit shortcuts have no `event.repeat` guard: holding `t` flickers the theme, holding `v` flips the view (`use-cockpit-shortcuts.ts`).
167. [C][P2] Canvas shortcuts `1`–`5`, `f`, `[`, `]` are not suspended while a menu, popover or sheet is open (only the `disabled` flag), and `[`/`]` never `preventDefault` (`use-canvas-shortcuts.ts`).
168. [C][P2] ⌘S is swallowed by `useDirtyGuard` even when nothing is dirty or `canSave` is false, with no feedback ("已是最新" / reason it cannot save).
169. [C][P2] `useDirtyGuard` only covers tab close and reload, not in-app navigation (Next links, step switches).
170. [?][P2] Every mounted `useDirtyGuard` adds a window listener, so ⌘S fires all of them; verify that only one editor is mounted per step.
171. [C][P1] Enter handlers ignore IME composition: the Enter that confirms a Pinyin candidate submits the half-typed dismissal reason (`inbox-decision-actions.tsx:42`) and triggers identify (`new-thesis-modal.tsx:63`). Check `event.nativeEvent.isComposing`; add a guard.
172. [?][P2] Escape inside the dismiss-reason field cancels the field but is not stopped, so the whole inbox sheet may close with it.
173. [C][P1] Inbox `已执行` is one click with no confirmation, no undo, and the stamp shows no timestamp (`DecisionStamp`).
174. [C][P2] The dismissed stamp prints the full reason (up to 500 chars) on one line; truncate with a tooltip.
175. [C][P2] The account avatar uses `displayName.slice(0, 1)`: emoji split into a broken glyph, empty names render a blank chip (`account-menu.tsx:51`).
176. [C][P2] Sign out has no confirmation and does not wait for a pending autosave.
177. [C][P2] "选中文字提问" (`use-selection-ask.ts`) listens to `mouseup`/`keyup` only, so it never appears on touch devices.
178. [C][P2] The same hook dismisses on any capture-phase scroll, including nested containers and programmatic scrolls, so the chip disappears while the pointer is still over it.
179. [?][P2] The agent sheet binds `f` for fullscreen while the canvas binds `f` for focus mode; both listeners run if both are mounted.
180. [?][P2] Usage telemetry (`trackUsage`, includes thesis ids in scopes) has no visible disclosure or opt-out in settings.
181. [C][P2] `flushUsage` deletes events from the queue before the request; any failed flush (non-401) loses them silently, and one 401/403 disables telemetry until a full reload.

## Network, errors and offline

182. [C][P1] `kanonFetch`/`kanonDownloadFile` show the raw `err.message` ("Failed to fetch", "Load failed") in a Chinese UI (`kanon-fetch.ts:94,142`). Map to "网络连接失败，请检查网络后重试".
183. [C][P1] `triggerBlobDownload` revokes the object URL synchronously after `click()`; Safari and Firefox can cancel the download (`kanon-fetch.ts:115`). Revoke after a delay.
184. [C][P1] The filename parser reads only `filename="…"`, not RFC 5987 `filename*=UTF-8''…`, so Chinese export names fall back or mangle (`kanon-fetch.ts:101`).
185. [C][P0] `AbortSignal.any` is called without a feature check (`kanon-fetch.ts:55,159`); on Safari < 17.4 and Chrome < 116 every request with both a timeout and a signal, and every stream, throws.
186. [C][P1] No client-wide 401 handling: an expired session shows "请先登录账号" per call, autosave stays in `error`, and the user must reload by hand. Redirect to `/login?next=` after flushing drafts to storage.
187. [C][P1] Nothing listens to `online`/`offline`, and plain GETs have no default timeout, so a hung request spins forever and a failed autosave is only retried on the next keystroke.
188. [C][P1] `executeSave` swallows the exception (`void err`), so the autosave "error" state cannot say whether it was offline, a 409 conflict or a 429 (`autosave-engine.ts:70`).
189. [C][P2] The error contract has no `retryAfter`, so a 429 cannot tell the user how long to wait.

## Quotes and the overview

190. [C][P0] Quotes are fetched once per mount (plus a 15 s cache); there is no polling, no refetch on `visibilitychange`/`online`, so an overview left open all day shows "盘中" with the morning prices and odds (`use-live-market-quotes.ts`).
191. [C][P1] A failed quote request is swallowed (`if (…|| !res.ok) return;`) and the hook has no `error` field, so "行情失败" looks the same as "尚未加载" or "无此标的".
192. [C][P1] `mergeQuotes` stamps `fetchedAt = now` on quotes that were fetched earlier, so the "fetched at" label can be newer than the data it describes (breaks the AGENTS.md rule to show when a price was fetched).
193. [C][P2] The 15 s response cache is keyed by tickers only; changing the market provider key in settings shows the old source until a forced refresh.
194. [C][P1] `?? 99` stands in for "no downside, odds unbounded" in four places (`cockpit-state.ts:57`, `comparison-sort.ts:19`, `portfolio-stress.ts:80`, `peer-expectations-matrix.tsx:53`): a real 120× ranks below an unbounded one and the `≥2.5` badge treats null as 99. Use an explicit `Infinity`-aware comparator.
195. [C][P1] j/k selection is stored as an index, so a live reprice under the odds or margin sort moves the highlight to another thesis and `Enter` opens the wrong one (`useCardSelection`). Track the id.
196. [C][P2] The search text is not in the URL (filter, sort and view are), so reload drops it.
197. [C][P2] The margin sort recomputes `calculateImpliedExpectations` twice per comparison; precompute once per thesis.
198. [C][P2] Search covers ticker, name and sector only; no hypotheses, notes, Pinyin initials or `BRK.B`/`BRK-B` variants.

## Financial logic (missing is not zero)

199. [C][P1] `calculateImpliedExpectations` returns `0` for a non-positive base target, expected target or PE (`implied-expectations.ts:62-68`), so invalid inputs read as "安全边际 0%". Return `null`.
200. [C][P1] `calculateHurdleLadder` clamps price and target to `0.01` (`hurdle-ladder.ts:31-32`), so a missing price displays as "$0.01" with fabricated rungs.
201. [C][P2] `kellyBreakevenWinRatePct` is `1/(1+rr)`, i.e. a break-even win rate, not a Kelly quantity; `rr === null` returns 0 while `rr === 0` returns null, which reads backwards.
202. [C][P1] Sensitivity zones use fixed 35 % and 0 % total-return thresholds (`sensitivity-matrix.ts:42`), so a 1-year and a 5-year model colour identically although 35 % is 35 % a year versus 6 %.
203. [C][P2] `calculatePriceMarkerPosition` returns 50 when bull ≤ bear (`valuation-scenarios.ts:93`): an invalid ordering draws a mid-range marker instead of a warning.
204. [C][P1] HHI uses shares of invested weight only, so one 2 % position with 98 % cash reads "极高集中" (`portfolio-stress.ts`, `computeHhi`).
205. [C][P1] The −20 % shock note always says cash "显著吸收组合净值波动", even at 0 % cash (`portfolio-stress.ts:166`); same static-reassurance class as item 28.
206. [C][P2] `overCap` compares raw weights while the table shows rounded values and floors `targetMaxWeightPct` at 1, so a 0.5 % cap displays as 1 % and flags as over.
207. [C][P1] Two sector taxonomies: `portfolio-analytics.ts` splits `sectorTag` on `·` and `/` for the 35 % concentration flag, `portfolio-stress.ts` uses `classifyEconomicFactor` for "top sector" and the sector shock, so one book shows different top sectors and warnings.
208. [C][P2] One analytics panel mixes denominators: `inBuyZoneCount` and readiness use all active theses, margin, CAGR and odds use only valid-valuation ones.
209. [C][P1] `cashBufferPct` clamps at 0, so total weight over 100 % shows 0 % cash with no over-allocation warning in a "零杠杆" product; `averageReadinessPct` turns an empty set into `0`.
210. [C][P2] The Kelly rationale hard-codes "半凯利" although `options.fraction` can differ, and `targetMaxWeightPct` is silently capped at 25 (`portfolio-analytics.ts`).
211. [C][P2] `computeMaxDrawdown` returns `0 %` for max and current drawdown when every point is `null`; it should be `null`.
212. [C][P2] In `computeDailyTwr` a non-computable day is skipped but `cumSeries` still pushes the previous factor, so the chart shows a flat day instead of a gap.
213. [?][P2] `calculateMurphyDecomposition` runs on any non-empty set; confirm the UI hides the 10-bucket decomposition below a sample threshold.

## API

214. [C][P1] `import-ibkr` and `rebalance` return English validation errors, "Invalid import request" and "Invalid rebalance legs", with no field detail (`import-ibkr/route.ts:89`, `rebalance/route.ts:211`).
215. [C][P2] A parser failure surfaces the raw exception text or the English "Invalid report" (`import-ibkr/route.ts`, `prepare`).
216. [C][P2] Preview and commit each re-parse up to 2.5 MB and each await `ensureFxCoverage` (an external ECB fetch) inside the request; cache the parsed report or the FX coverage between the two calls.
217. [C][P2] `checkPersistentRateLimit` (per IP) runs before `requireWorkspaceContext` on 20+ routes (same class as item 91): shared NAT users throttle each other and unauthenticated traffic spends writes.

## Public pages and metadata

218. [?][P2] `/sample/zzz` answers HTTP 200 with the noindex shell (streamed `notFound()`), so crawlers and uptime checks see a soft 404; verify the same for `/thesis/<unknown>`.
219. [V][P2] `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` and `/favicon.ico` all return 404 (only `icon.svg` exists).
220. [V][P2] `/sample/NVDA` and `/sample/nvda` both return 200 with the same content and no canonical or redirect.
221. [V][P2] `/sample/*` is served `Cache-Control: no-store` although it is a static snapshot.
222. [V][P2] The sample page has no Open Graph or Twitter card tags, so shared links preview badly.
223. [V][P1] On the sample page the scenario rows show `(-8.5%)`, `(+12.9%)`, `(+25.1%)` next to target prices. These are 3-year CAGRs (checked: $198.4/$138 is +43.8 % total), but they are not labelled, and readers will take them as total return.
224. [V][P2] Sample hypothesis chips (`> $1800 亿`, `> 72%`, `> 35%`) carry no metric name or period; the third one is ambiguous.
225. [V][P2] 375 px sample: the stat label `参考价 · 2026-11-20 快照` wraps to two lines and pushes its value below its neighbour's.
226. [V][P2] 375 px sample: scenario rows are right-aligned prose, so `EPS × PE → target (%)` starts at a different x on each row. Use a table or grid with fixed columns.
227. [V][P2] Sample nav links render the lowercase slug (`nvda`, `mu`) and rely on CSS upper-casing; copy and screen readers get lowercase.
228. [C][P2] The viewport export has no `themeColor`, so the mobile browser chrome ignores the app theme (`layout.tsx`).
229. [C][P2] The thesis `<title>` is the same on all five steps, so tab and history entries cannot be told apart (`thesis/[id]/page.tsx:56`).
230. [?][P2] Fonts load only the `latin` subset; Chinese text falls back to the OS font with different metrics, so check baseline and weight alignment of mixed runs and add an explicit CJK stack.
231. [C][P2] `not-found.tsx` always says "未找到对应的研究档案", also for random URLs, and its CTA sends signed-out visitors to the login page.
232. [C][P2] `RecoveryPanel` gives a title and a digest only: no cause, no copy-ref button, and "返回驾驶舱" is a hard-reload `<a>`; each retry re-reports the same error.
233. [C][P1] `global-error.tsx` inlines the theme script without the CSP nonce that `layout.tsx` passes, so under the nonce policy it is blocked: the error page flashes the default theme and logs a CSP violation.

## Shared UI package

234. [C][P1] The toaster uses `duration={3200}` for every toast, errors included, with no close button (`toaster.tsx:14`); an error can vanish before it is read (WCAG 2.2.1).
235. [?][P2] Toasts open at `bottom-left` offset 24, which on desktop is on top of the 276 px sidebar's account and agent buttons; item 32 describes a top-centre overlap, so re-check where they actually land.
236. [C][P1] `Tooltip` wrapped around a disabled button never opens (disabled elements swallow pointer events), so the "why is this disabled" tooltips on `识别` (`new-thesis-modal.tsx:19`) and on `导出活公式 Excel` (item 22) cannot show. Use `aria-disabled` or a wrapper span.
237. [C][P2] `SegmentedTabs` sets `role="tab"` with no `id`, `aria-controls` or matching `tabpanel`.
238. [?][P2] `DialogModal` and `Sheet` dismiss on backdrop click and Esc with no dirty check, so typed content in ledger, friction-note or new-thesis dialogs can be lost.
239. [C][P2] `DialogModal` renders `subtitle` as a plain `<p>`, not wired to `aria-describedby`.
240. [C][P2] `MarketSessionBadge` says "美股盘中" with no exchange, time zone or holiday awareness; `休市参考` for a holiday looks like a data error.

## Inputs

241. [C][P1] 22 files use `type="number"`: a mouse wheel over a focused field silently changes EPS, probability or weight, and the value cannot take pasted `1,200`. Move to `type="text" inputMode="decimal"` with the shared `parseNumberField` of item 137.
242. [V][P1] Full-width digits and punctuation typed under a Chinese IME (`１２．５`, `12,5`) become `NaN` (checked in node), and the `Number(x) || 0` pattern then stores 0. Normalise full-width input before parsing.

## Lock it (guards and tests to add)

243. [P2] Guard: `<Tooltip>` whose only child is a `disabled` button (item 236).
244. [P2] Guard: `key === "Enter"` in `onKeyDown` without an `isComposing` check (item 171).
245. [P2] Guard: `?? 99` and other magic infinity sentinels in `packages/core` and `features` (item 194).
246. [P1] Regression test: sign-out removes `kanon-byok-config`, `kanon-market-provider-config` and drafts from `localStorage` (item 154).
247. [P2] Guard: user-visible `err.message` and English strings in `jsonError(...)` (items 182, 214); the first is easy to grep.

## Pass 5 shortlist (fix first)

Data and security: 154, 155, 185, 233, 190, 191, 192, 199, 200, 204, 207, 209. Flow: 143, 148, 153, 171, 186, 187, 195, 234, 236, 223. Everything else is polish or needs a repro first (items tagged [?]).

## Not covered in pass 5 (explicitly)

Anything behind login at runtime (overview, steps 1–5, ledger, inbox, settings, lab, IBKR import), the agent stream, 768/1280 px, Safari/Firefox, 2FA enrolment and screen-reader runs. Run `pnpm build && pnpm ux:sweep` against a seeded account to cover them; the [?] items above are the first things to reproduce.
