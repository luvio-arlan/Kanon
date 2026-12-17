# UX walkthrough audit — 2026-12-17

Scope: one pass as a first-time investor through overview, filter views, quick preview, thesis steps 1–5, IC Agent, new-thesis flow, ledger, present mode, lab, 404, mobile (375px) and dark theme. Run against `kanon-web` (demo workspace, live quotes).
Not covered: login/register, workbench settings sheet, inbox, stress test, calibration/weekly report, sample pages, real ⌘S save round-trip. The claim "20 loops" is not met; this is roughly four full passes. Treat the lists below as a starting backlog, not a complete one.

Priorities: **P0** wrong or contradictory numbers, **P1** confusing flow, **P2** polish.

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
