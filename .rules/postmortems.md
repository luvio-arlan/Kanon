# KANON — Postmortems

Historical context, not a second contributor guide. Each rule names the gate or test that now enforces it; check that gate before applying an old fix. Gate IDs (G1–G52) map to `scripts/guards/gates-gNN-gNN.mjs`. Full incident narratives live in git history.

New entry: one line under the right heading — `**Rule** — cause in one clause. Gate: test or guard.`

## Financial math and data honesty

- **Formulas live in `packages/core/src/math` as pure functions** — inline float math in components drifted. Gate: Vitest suites beside each module.
- **Missing is not zero; never fabricate fallbacks** — `price / 22` EPS, `17/22/27×` PE, invented `50B/5B` segments and synthesized balance-sheet lines masked bad inputs. Return `null` with an explicit pending state. Gate: G6, G6+, G21, G34, G44.
- **Derived estimates are never labelled market data** — CAGR extrapolation was shown as consensus. Gate: `honest-market-consensus-guard` in `repo-hygiene.mjs`, `consensus-and-peers.test.ts`.
- **Keep period, currency, subject and source attached** — quarterly YoY filled annual CAGR, revenue growth stood in for EPS, ADR ratios were applied twice, UI hardcoded `$`. Use `resolveThesisCurrency` / `currencyPrefix`. Gate: G29, `xbrl-period-selection.test.ts`, `analytics.test.ts`.
- **Point-in-time data only** — P/E bands mixed split-adjusted prices with unadjusted EPS and read future filings. Gate: G9, G23, `warehouse.test.ts`.
- **Splits apply only after the price feed reflects them** — announced-but-not-effective splits inflated NAV ~N×. Gate: `splitsReflectedInBars`, `ledger-known-limits.test.ts`.
- **One live price across every view** — cards, matrix, filters, IC context and MCP read different prices. Reprice via `repriceValuationSummary` / `repriceWithQuotes`; label stored prices 「参考价」. Gate: `valuation-scenarios.test.ts`.
- **Slider ranges come from stable anchors, never live values** — feeding the dragged value back into its own range ran EPS to `1e31`. Gate: Zod upper bounds, `valuation-scenarios.test.ts`.
- **Exact methods, not heuristics** — Kelly uses simplex projection, Monte Carlo discounts interim FCFF, TWR follows GIPS calendar days, reverse DCF brackets roots it cannot reach. Gate: `kelly-discrete.test.ts`, `dcf.test.ts`, `valuation-advanced.test.ts`.
- **Backtests count every trial** — dropped zero-variance variants understated the DSR trial count; noise PBO is judged across seeds. No leverage, margin or short fields exist in config. Gate: G52, `honesty.test.ts`, `backtest.test.ts`.
- **One value, one formatter** — odds were formatted in 15 places with 1 or 2 decimals and `0.00×` / `∞` for "missing", so one thesis showed four different odds. Use `formatOdds` / `describeMissingOdds` from `@kanon/core`. Gate: `ux-single-odds-format`, `display-format.test.ts`.
- **An empty sample is `—`, never 100%** — calibration showed 100% discipline from zero trades; open positions without a close price showed `+0.0%`. Return `null` (or a `markIsFallback` flag); score priors carry `@kanon-score-prior`. Gate: `ux-missing-is-not-full`, `portfolio-calibration.test.ts`.
- **A quote never joins a series it does not belong to** — calibration overwrote a months-old sparkline's last point with today's price, drawing a fake spike. Historical points now survive every calibration. Gates `price-anchor-writer.test.ts` and `G6`.
- **Market bars and model references have different owners** — syncing one ticker overwrote every portfolio's reference, and an alert cached another dossier's fallback. Gates `on-demand-sync.test.ts`, `split-alerts-calendar-totp.test.ts` and `price-batch.spec.ts`.
- **Compare the entire overlap** — a matching first bar hid later split adjustments. Gate `on-demand-sync.test.ts`.
- **Templates scaffold, they never conclude** — starter hypotheses and valuations marked steps complete before the user wrote anything. Gate: `thesis-starters.test.ts`.
- **An extended-hours price was shown with the regular-session percentage.** `effectiveQuoteBasis` pairs the price and change with the right baseline. Covered by `scenario-signals.test.ts` and `ux-consistent-quote-basis`.
- **Comparisons mixed fiscal quarters and calendar quarters, and a missing base could read as growth.** `financial-periods` and `comparison` validate the period and return an explicit reason for missing values. Covered by the period and Agent tests.
- **A mismatched SEC feed could replace a company's history with another issuer's figures.** Verify the CIK on both submissions and company facts before saving. Covered by `edgar-client.test.ts`.
- **A converted EPS could be reused as a native amount or reconstructed from rounded values.** Preserve originals separately. Require matching currency and share units. Covered by `valuation-eps.test.ts` and `manual-financials.test.ts`.
- **A fractional entry threshold could round to different prices across the same workspace.** Share target precision and explain missing odds. Covered by `target-price.test.ts` and `display-format.test.ts`.

## AI grounding

- **Validate every model output with Zod** — use `generateText` / `streamText` + `Output.object({ schema })`; never `JSON.parse` model text. Gate: `packages/ai` contracts.
- **Every number in a proposal matches its cited source** — truncated evidence and verdict-only checks let ungrounded figures through. `verifyBriefingGrounding` checks all five IC fields; `claim-verifier.ts` blocks Non-GAAP laundering. Gate: `autonomous-ic.test.ts`, `verification.test.ts`, `pnpm eval`.
- **Evidence pools stay separated by tool and period** — merged pools let mis-citations pass. Gate: `autonomous-ic.test.ts`.
- **LLM-supplied series are trace-only** — `customSeries` was treated as fact; `overrides` could alter SEC base data. Gate: `intake.test.ts`.
- **Snapshots carry their time anchor** — IC briefs store `priceBasis`; warn when price moves ≥10%. Gate: `business-filter-evidence.test.ts`.
- **Local fallback is labelled** — without a key, the deterministic engine runs and records `grounded-local`. Gate: `seed-demo.test.ts`.
- **Meter AI usage through `meterAiUsage`; reserve hosted quota first** — concurrent requests overran quota; metering failures dropped results. Gate: G41, G45, `ai-quota.test.ts`.

- **A model can finish with no text** — reasoning used the whole output budget, `res.output` threw and Ask returned 500. Read output inside the guard, fall back to local evidence and keep the usage record. Gate: `agent-usage.test.ts`.
- **An old committee proposal could overwrite a newer research edit.** The saved original must match the locked field before any proposal in the batch is applied. Covered by `proposal-write.test.ts`.
- **An evaluation could pass without a required grounding score.** Fail missing scores and separate engine counts and measured coverage. Covered by `agentic-eval.test.ts`.
- **The evaluator could reject a trading call that the live preview still displayed.** Use the same check on model answers, streamed synthesis, repairs and copilot reports. Covered by `research-output.test.ts`, `ask-repair.test.ts` and `agent-usage.test.ts`.

## Security, RLS and the database

- **Every table has forced RLS aligned with `ROLE_CAPABILITIES`** — policies drifted from RBAC. Gate: `repository.test.ts` (`rlsCoveredTables`), `rls-fail-closed.test.ts`, G51.
- **Thesis access goes through `requireThesisAccess(..., capability)`** — a widened ownership check let viewers mutate. Gate: G7, G8, `rbac-matrix.test.ts`.
- **Every mutation calls `verifySameOrigin`** — file-level regex missed secondary handlers. Gate: `api-security.mjs` (per-handler AST).
- **Migrations are expand-only** — Gate: `expand-only-migrations` in `repo-hygiene.mjs`.
- **Lock parent before child; use atomic upserts** — `agent_runs` vs thesis locks risked AB-BA deadlock; check-then-insert raced. Lock `theses FOR UPDATE` first, use `INSERT ... ON CONFLICT`. Gate: `repository.test.ts`.
- **No network inside DB transactions** — Gate: G10.
- **Production fails closed on missing secrets** — `KANON_CREDENTIALS_MASTER_KEY` once fell back to a dev key; signup opens only on explicit `KANON_SIGNUP_MODE=open`. Gate: `/api/health` contract, `signup-invites.test.ts`.
- **Org membership requires accepted invitations** — upserts bypassed consent. Gate: `invites-restatements-bars.test.ts`.
- **Validate BYOK URLs before reserving quota; guard against SSRF** — Gate: `createSafeByokFetch` tests.
- **Bound every parser and export** — IBKR, PDF, XLSX and CSV lacked size caps or formula-injection neutralization. Gate: G48.
- **MCP write tools require `read_write` scope and OCC** — Gate: `pnpm test:api`.
- **Adopted private material could lose its outbound restriction on a later edit.** Keep the original permission on each affected financial year and exclude restricted summaries from external models and MCP. Covered by `intake-store.test.ts` and `private-snapshot.test.ts`.
- **The quote-provider form retained the previous provider’s key on switch.** Restore only a matching saved key and discard superseded connection checks. Covered by `provider-settings.spec.ts`.

## Client state and autosave

- **Client JSON/SSE goes through `kanonFetch` + Zod** — raw `res.json() as T` hid shape drift. Gate: G1, `no-unchecked-json-cast`.
- **Compare drafts by stable hash** — JSONB key order caused infinite save loops. Gate: `stableDraftHash`, `autosave-engine.test.ts`.
- **On 409 "use local", resend the local draft** — it silently loaded remote state. Cancel pending autosave before explicit archive; surface flush errors after unmount. Gate: `autosave-engine.test.ts`.
- **Multi-proposal writes commit in one transaction** — sequential client patches read stale closures. Gate: `applyAgentProposalsAtomic` tests.
- **Step names come from `RESEARCH_STEP_META`** — five local maps drifted. Gate: `single-source-step-names`.
- **A quote arriving after a ticker switch could overwrite a manual price.** Keep per-symbol drafts and accept a response only for its own symbol and untouched fields. Covered by `new-thesis-draft.spec.ts`.
- **A manual financial update could discard cash flows or overwrite a later edit.** Verify the original snapshot under the override lock and preserve undisplayed fields in a matching personal snapshot. Covered by `manual-override.test.ts` and the concurrent API contract.
- **Late market responses could populate a replacement provider’s cache.** Use an independent revision for each saved configuration and discard obsolete responses before caching. Covered by `fetch-market-quotes.test.ts`.
- **Opening a dock could drop an edit typed before the first snapshot.** Keep input events enabled during capture and commit the layout inside the native transition. Covered by `agent-draft.spec.ts`.

## UI and visual craft

See [editorial craft](editorial-craft.md) for the standing rules.

- **Semantic tokens only** — no hex, raw palette or ad-hoc radii. Gate: `pnpm design:check`.
- **UI primitives come from `@kanon/ui`** — direct HeroUI/Radix imports drifted. Gate: `.dependency-cruiser.cjs`.
- **Follow HeroUI v3 slot anatomy and `@layer base` token cascade** — missing `Switch.Content` broke input; themes in `@layer theme` were shadowed. Inspect `@heroui/styles` and `.agents/skills/heroui-*` before wrapping.
- **Inline popover triggers render `<span>`** — `<div>` inside `<p>` caused hydration error #418. Gate: `no-block-popover-in-p`.
- **Release `clip-path` to `none` after reveal animations** — residual clips cut tooltips. Gate: `no-permanent-clip-path-forwards`.
- **No `AnimatePresence mode="wait"` or blur transitions on tabs; reserve fixed widths for changing labels** — both caused layout jumps. Gate: `no-mode-wait-tab-collapse`, `no-filter-blur-transition`.
- **A placeholder is not a name; validation is inline** — 53 inputs had only placeholders and form errors lived in toasts that covered drawer titles. Gate: `ux-input-accessible-name`; errors render beside the action with `role="alert"`.
- **Labels ≥ 12px, body ≥ 14px, ≤ 3 visual layers per card** — Gate: `min-readable-font-size`, `no-box-in-box-card`.
- **Institutional copy, no DB jargon in UI** — Gate: `institutional-copy-hygiene`, `no-user-facing-db-jargon`.

- **A currency guard only saw half the pattern** — `$` typed inside template strings escaped it in 20 places, so non-USD companies showed dollars. Gate: `ux-single-money-format` now covers template literals in features and shared.
- **Server components cannot call functions exported from a client file** — the sample page returned 500. Keep pure helpers in their own module, as in `diagnosis-state.ts`.
- **`sr-only` text widened the page** — it is absolutely positioned and escaped an unpositioned scroll parent. Give the parent `relative`. Gate: UX sweep horizontal overflow.
- **Viewport breakpoints broke when the Agent docked** — the canvas lost 400px but kept its desktop columns. Use container breakpoints. Gate: `ux-container-breakpoints`.
- **A late quote moved the valuation input and a post-market quote appeared as a reference price.** Keep the diagnosis row stable through loading and name the session before adoption. Covered by `valuation-price.spec.ts`.

## Tooling

- **Guards must catch a negative sample before shipping** — regex rules matched only resolved paths or their own definitions. Every gate ships with a `*.test.mjs` fixture. Gate: `pnpm design:check`.
- **Ignored directories are defined once** — guards scanned `playwright-report/`. Gate: `IGNORED_DIRS` in `repo-hygiene.mjs`.
- **Counts that drift live only in the generated map** — Gate: G42 (`CODEBASE_MAP.md` byte parity).
- **≤ 12 source files per directory, ≤ 250 lines per file** — Gate: `universal-max-directory-files`, `max-file-lines`.
- **A permanently red CI job hides real regressions** — the nightly live eval failed daily for lack of secrets, and a hover-vs-focus race made the 375px marketing E2E flaky; both stayed red for days. Jobs that need secrets skip with a notice; E2E keyboard steps move the pointer away first. Gate: G27 (`live-eval-weekly.yml`), `marketing.spec.ts`.
- **Wide tables hid columns on mobile with no hint** — only a thin scrollbar signalled more content. Every horizontally scrolling table now carries the shared `kanon-scroll-x` edge fade. Gate: `ux-scroll-x-affordance`.
- **Hover-only `title` tooltips hid information on touch** — about 50 hints (missing-price reasons, shortcuts, rail values) never appeared on phones or to screen readers. Use the shared `Tooltip` plus an accessible name or visible text. Gate: `ux-no-title-tooltip`.
- **Touch targets were fixed one control at a time and kept regressing** — 458 sub-40px controls on phones. One base-layer rule (`packages/ui/src/styles/touch-targets.css`) now sizes every button, link-button, tab and select; opt out with `.kanon-touch-exempt`. Gate: the UX sweep fails on `target-size`.
- **Adding one e2e login tipped the suite over the 25-per-15-minute login limit (HTTP 429)** — extend an existing logged-in walkthrough instead of adding a spec that signs in again.
- **SEC sync failed silently for days while /api/health said healthy** — SEC began sending `items` as strings and `null` for XBRL `fy`/`fp`; strict optional fields rejected every company. External-API schemas use the `tolerant()` helper (bad optional field → missing, never a dropped sync), tests use the live payload shape, and a job error that repeats across days and still fails in the latest tick turns health `degraded`. Gate: `form8k-parser.test.ts`, `app-errors-store.test.ts`, `health-watch.yml`.
- **Unbounded odds were encoded as `?? 99`** — a real 120× ranked after "no downside" and `≥2.5` badges counted null as 99. Compare with `compareOddsDesc`/`isOddsAtLeast`. Gate: `ux-explicit-infinity`.
- **Raw `err.message` and English API strings reached a Chinese UI** — "Failed to fetch", DB error text in 400s, "Invalid import request". Map network failures in `kanonFetch`, return domain messages only, log the rest as 500 via `jsonUnexpectedError`. Gate: `ux-no-raw-error-message`, `ux-chinese-api-error`, `ux-feature-detect-abort-any` (Safari < 17.4 has no `AbortSignal.any`).
- **IP rate limits ran before auth and heavy read endpoints had none** — users behind one exit IP throttled each other; covariance/attribution GETs were unbounded. Authenticate first, then `checkPrincipalRateLimit` / `checkReadRateLimit`. Gate: `api-rate-limit-after-auth`, `api-read-rate-limit`.
- **Cleanup ran on `Math.random()` slices of user requests** — an unlucky request paid an unbounded DELETE. Maintenance belongs in `runDatabaseMaintenancePrune` (jobs/tick). Gate: `reliability-no-request-cleanup`.
- **Quarter tokens also matched full years and four-digit amounts looked like years** — extract each period once, reject currency amounts and keep single-quarter questions out of annual comparisons. Covered by `query-plan.test.ts` and `local-answer-facts.test.ts`.
- **Wheel changes and pasted decimals altered research inputs** — use decimal text fields and one parser. Covered by `ux-wheel-number` and `input-values.test.ts`.
- **Confirming an IME candidate submitted an action, disabled triggers hid explanations and the error page lost its nonce** — guard inline Enter handlers, tooltip children and scripts with `ux-ime-enter`, `ux-disabled-tooltip` and `ux-inline-script-nonce`.
- **Unmount could lose the latest draft after its storage timer cleared** — persist changed drafts unless explicitly cancelled and settle active saves before sign-out. Covered by `autosave-engine.test.ts` and `sign-out.test.ts`.
- **Usage events carried dossier paths and vanished on network failure** — template paths before transport and subtract only the sent snapshot on acknowledgement or terminal rejection. Covered by `usage-tracker.test.ts` and `11-friction-note.spec.ts`.
- **A loading fallback sent HTTP 200 before a missing dossier was detected** — scope cockpit loading to the home page and check per-user access before the thesis loading boundary. Both canvas and presentation status codes are tested in `research-ux.spec.ts`.
- **Closing the ledger reset initial cash to zero** — keep amount and currency above the sheet while requiring a fresh confirmation. Covered by `research-ux.spec.ts` and `12-discipline-decision.spec.ts`.
- **The canvas ribbon and the sidebar coloured the same odds differently** — text and badge tones both come from `odds-tone.ts`, keyed by `convictionZone`; never pick a status colour beside a number by hand.
- **Offline eval timed out while a video encode held every core** — rerun a failed suite alone before treating it as a regression.
- **A quote test passed only outside US pre-market hours** — any assertion about `sessionState` or after-hours prices runs under `vi.setSystemTime`. Covered by `market-adapters.test.ts`.
- **Beads sank into each other between film shots** — after changing a shape or a shot, run `node tools/overlap.mjs` in `film/`; it fails on any overlap once a shot has settled.
- **The public sample showed invented figures labelled as SEC data** — seed figures come from filings with a real accession number, and scenario drivers must reproduce the stated EPS. Covered by `sample-dossiers.test.ts`.
- **Odds with no downside read as attractive, conflicting or infinite in different places** — classify them once with `classifyMissingOdds` and compare only `comparableOdds`; a median needs a value for more than half of the rows. Covered by `institutional-v5.test.ts`.
- **Portfolio calibration mixed live quotes with stored valuations** — reprice the summary with the same reference price before ranking. Covered by `portfolio-calibration.test.ts`.
- **Non-US prices reached exports and Agent prompts with a dollar sign** — use `tickerPricePrefix`; `ux-price-in-own-currency` blocks the rest.
- **Switching the model provider kept the previous provider's key and model** — a provider switch starts from its own saved draft or an empty one. Covered by `research-ux.spec.ts`.
- **`m-0` on shared primitives cancelled the parent's spacing, and selected tabs vanished in dark mode** — blocked by `ux-no-margin-reset` and `ux-dark-selection`.
- **The sign-up form was taller than the window, so the page scrolled its headline away** — the stage stays fixed and field notes live in the label row. Covered by `research-ux.spec.ts`.
- **Home said the scenarios were unset while the dossier showed a target, a premium and an entry price** — placeholder inputs produce no derived number: `calculateImpliedExpectations` and `describeHurdleLadderGap` return nothing with `UNSET_SCENARIO_REASON`. Covered by `undefined-odds.test.ts`.
- **A move of −0.04% was printed as a red “-0.0%”** — `formatPct` drops the sign when the rounded value is zero. Covered by `display-format.test.ts`.
- **Agent prompts, exports and MCP sent the starter target price and CAGR as the researcher's figures** — every way out of the app goes through `scenario-report.ts` (`describeUnsetScenarios` for text, `report*Scenarios` for JSON), which returns nothing plus the reason. A quarterly review saves no target either (`0059` clears the old ones). Covered by the three `unset-scenarios.test.ts` files, `review-targets.test.ts` and `scripts/contracts/unset-scenarios.mjs`.
- **Opening a dossier, a step or the Agent stuttered** — the page blanked to a skeleton, code loaded mid-animation and several animations ran at once. Load first, move once through `moveRoom`, keep the old picture until the new one is ready. Gates: `one-room-motion`, `interaction.spec.ts`.
- **Research read as complete without a view that differs from the market or a date to check it** — step 1 needs the variant perception and every open hypothesis needs a check date. Covered by `hypothesis-coverage.test.ts`.
- **The consensus card was finished while its data source always returned "unavailable"** — a source that needs a key is wired end to end and tested against a sample response before its interface ships. Covered by `consensus-client.test.ts`.
- **A dossier opened by address showed its content, wiped it to a placeholder and drew it again** — the theme provider updated context on mount while the step's code was still loading, so React discarded the server's page. Updates above a page that is still taking over go through `startTransition`, and a step loads through `next/dynamic` without its own placeholder. Covered by `13-demo-walkthrough.spec.ts`.
