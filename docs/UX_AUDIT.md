# UX walkthrough audit — 2026-12-17

Scope: one pass as a first-time investor through overview, filter views, quick preview, thesis steps 1–5, IC Agent, new-thesis flow, ledger, present mode, lab, 404, mobile (375px) and dark theme. Run against `kanon-web` (demo workspace, live quotes).
Pass 2 (below, items 25+) covered inbox, ledger form, stress test, rebalance, IBKR import, calibration, weekly report, command palette, shortcuts, sort, workbench settings (all 6 tabs), account menu, step-4 sub-tabs, hypothesis/catalyst editing, decision form, new-thesis edge inputs, 375/800/1024px, dark theme, login/register redirect, sample page. Still not covered: a real ⌘S save round-trip, IBKR file import, MCP token generation, 2FA, password change, CSV export/JSON import, quarterly review writing, the 认知校准 / 投研备忘录 tabs of step 5, light theme at every width.
About 45 distinct flows were exercised across both passes; the "50 rounds" target is not fully met. Treat the lists as a backlog, not a complete one.

Priorities: **P0** wrong or contradictory numbers, **P1** confusing flow, **P2** polish.

## Status (2026-12-18, after backlog pass)

Re-run the walkthrough with `pnpm build && pnpm ux:sweep` → `apps/web/test-results/ux-sweep.md`. Last run: 40 page states, 0 P0, 0 P1, 327 P2 `target-size` (was 458; remaining are mostly inline chips, links and badge buttons outside the shared Button/tabs), no clipped-child findings.

- **Fixed**: 1 (one formatter, quote time in the header; step 4 still prices from its own reference-price input), 2, 3 (odds pause with a reason once price drifts >50% from the modelled price), 4–11, 13–17, 18–23, 25–38, 40–45, 48–51, 53, 54, 57–61, 63, 64 (numbers dimmed until quotes settle), 66 (checked: remaining `outline-none` items show focus through highlight), 67 (every DOM `title` replaced by `Tooltip`, an accessible name or text that is already visible).
- **Verified, no change**: 12 (active state is synchronous; the highlight slides by design), 16 (ribbon already 95% opaque with blur), 34 (button already shows 校准中…), 46 (middle sidebar region scrolls).
- **Partial**: 39 (title auto-grows; moving to 证伪预警 still asks for no evidence), 47 (⌘ hints hidden on touch, tables fade at the edge; two sticky layers remain), 55/56/62 (shared Button and tabs reach 40px on coarse pointers; inline chips and links still small).
- **Locked by guards** (`scripts/guards/gates-ux.mjs`): ad-hoc odds formatting, empty sample shown as 100%, inputs without an accessible name, horizontally scrolling content without the `kanon-scroll-x` edge fade, `title=` tooltips on DOM elements.
- **Open**: none from the walkthrough. Item 24 is dev-only; 52 lists strengths to keep; 65 needs a production-build measurement.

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

## Not done (explicitly)

Drawer-level automation, ⌘S round trip, real file imports, 2FA/password flows, 768px and 1280px matrices, Safari/Firefox, reduced-motion, high-contrast mode, RTL/long-text/pseudo-locale stress, 200% zoom, screen-reader walkthrough. Each of these is a likely source of further findings.
