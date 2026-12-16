# KANON — Mistake-to-Rule Postmortems

> Historical context, not a second contributor guide. Check current tests and contracts before applying an old fix. For recurring failures, record the cause and the regression test.

### [2026-12-16] Close Financial Precision, 5-Field AI Grounding, RLS/Lock Parity & Canvas State-Race Gaps

- **Mistake**:
  1. Constrained Kelly used heuristic post-hoc clamping instead of exact Euclidean simplex projection; operating-model growth CapEx double-counted maintenance CapEx; Monte Carlo summed undiscounted interim FCFF; Day-0 TWR ignored same-day trade return; `parseSecSubmissions` dropped `filings.recent.items`, starving live 8-K/Ex-99.1 guidance; UI and exports hardcoded `$`/USD for HK/CN/JP/ADR theses.
  2. AI IC synthesis truncated tool evidence to 240 chars and only verified `verdict`, allowing ungrounded claims in debate/proposals/risks and Non-GAAP metric laundering; `generateObject`/`streamObject` remained on deprecated AI SDK APIs.
  3. RLS policies drifted from app RBAC (`audit_log` missing `compliance`, `org_invitations` allowing `pm` writes), `applyAgentProposalsAtomic` risked AB-BA lock inversion vs. thesis mutations, `upsertAlertRule` raced on non-atomic check-then-insert, and hosted AI routes reserved quota before validating BYOK URLs or leaked reservations on aborts/throws.
  4. Canvas 409 `"用本地覆盖"` silently loaded remote state instead of re-sending the local draft, Step 1 archive raced with pending autosave, unmounted step flush failures were dropped, monolithic `@heroui/styles` shipped 70+ unused component CSS files, and Tooltip/SegmentedTabs/WorkbenchShell lacked full WAI-ARIA focus & `inert` hygiene.
- **Correct Pattern**:
  1. Use exact Lagrange simplex projection + Ledoit-Wolf PSD floor + discounted interim FCFF + GIPS calendar-day TWR + `filings.recent.items` parsing + unified `resolveThesisCurrency` / `currencyPrefix` across UI and XLSX/HTML/MD exports.
  2. Pass full-precision `rawFindingsByStep` into AI SDK `generateText`/`streamText` + `Output.object({ schema })`, run `verifyBriefingGrounding` across all 5 IC fields with single-turn repair, block Non-GAAP laundering in `claim-verifier.ts`, and fuse Postgres FTS + BM25 via RRF.
  3. Keep RLS policies strictly aligned with `ROLE_CAPABILITIES` (`0054-rls-integrity-and-cascades.ts`), lock parent `theses FOR UPDATE` before `agent_runs`, use atomic `INSERT ... ON CONFLICT` upserts, apply OCC (`expectedUpdatedAt`) on MCP step writes, validate BYOK URLs before quota reservation, and release hosted reservations on error/zero-token abort.
  4. Re-enqueue local payloads on 409 overwrite, cancel pending autosave before explicit Step 1 archive, propagate background flush errors after step unmount, import modular `@heroui/styles` + lazy `CommandMenu`/`CockpitWorkflowSheets`, and enforce roving tabIndex, single-Tab-stop Tooltips, and `inert` + focus restoration on mobile drawers.
- **Why / Gate**: Verified via 73 core test files (334 tests incl. `stage6b-rls.test.ts` under `enforceRls: true`), 6 AI eval suites (57 tests), web `autosave-engine.test.ts` + `kanon-stream.test.ts`, 59 API contracts (`pnpm test:api`), 29 Playwright E2E tests (`pnpm test:e2e`), and `pnpm perf`.

### [2026-12-15] Keep the subject and period attached to the evidence

Quarterly YoY filled missing annual CAGR, revenue growth stood in for EPS, and a peer warning could update an unrelated hypothesis by position. Missing or pending evidence must not validate a claim. See [finance tests](../packages/core/src/math/analytics.test.ts), [IC regressions](../packages/ai/src/agent/research-review.test.ts) and [atomic apply tests](../packages/core/src/db/repository.test.ts).

## Pre-Seeded Guardrails (Day 0)

### [2026-11-23] Never Compute Financial Valuation Math Inside UI Components

- **Mistake**: Performing EPS × PE, upside/downside ratios, or percentage math inline inside React components with raw JS floats.
- **Correct Pattern**: Put all valuation, scenario, and ratio formulas in pure functions inside `packages/core/src/math/` with explicit rounding and Vitest coverage.
- **Why / Gate**: Prevents floating-point display drift and makes financial logic auditable. Enforced via `Vitest` + code review.

### [2026-11-23] Never Trust Unvalidated LLM JSON Outputs

- **Mistake**: Calling `JSON.parse()` directly on LLM responses or rendering AI-generated financial numbers without schema validation.
- **Correct Pattern**: Use `Vercel AI SDK` `generateObject` / `streamObject` with strict `Zod` schemas in `packages/ai`, and source financial figures strictly from cached SEC EDGAR / financial API rows in Postgres.
- **Why / Gate**: Eliminates silent runtime crashes and fabricated financial metrics. Enforced by `packages/ai` contract.

### [2026-11-23] Never Hardcode Hex Color Values or Raw Tailwind Palette Colors

- **Mistake**: Writing `bg-[#F7F7F5]`, `text-[#EA6B4A]`, `bg-white`, `text-black`, or `bg-gray-500` directly in components.
- **Correct Pattern**: Always reference semantic CSS variables / Tailwind theme tokens (`bg-canvas`, `bg-surface`, `bg-titanium`, `text-ink-primary`, `text-ink-inverse`, `border-hairline`) defined in `packages/ui/src/styles/tokens.css`.
- **Why / Gate**: Guarantees Light/Dark theme consistency and 100% Swiss Editorial visual cohesion with zero dark-mode contrast failures. Mechanically enforced by `pnpm design:check` (`scripts/check-design-and-limits.mjs`).

### [2026-11-23] Never Bypass `@kanon/ui` or Mix Unapproved Motion & Icon Styles

- **Mistake**: Importing `@heroui/*`, `@radix-ui/*`, `cmdk`, `vaul`, or `recharts` directly in `apps/web`, omitting `stroke={1.5}` on Tabler icons, or using `animate-bounce` / ad-hoc spring physics.
- **Correct Pattern**: Consume all HeroUI v3 & primitive components, sparklines, and `KANON_SPRING` motion constants exclusively through `@kanon/ui`, and enforce `stroke={1.5}` on every `<Icon*>` component.
- **Why / Gate**: Prevents visual drift, inconsistent stroke weights, and sluggish/playful animations. Mechanically enforced by `.dependency-cruiser.cjs` and `pnpm design:check`.

### [2026-11-23] Never Ship Paper Dependency Rules That Miss Unresolved Workspace Specifiers

- **Mistake**: Writing `dependency-cruiser` `to.path` rules matching only resolved filesystem paths (`^packages/core`) without matching bare workspace specifiers (`^@kanon/core`), causing forbidden imports in packages without that dependency in `package.json` to slip through silently.
- **Correct Pattern**: Always match BOTH resolved paths and bare package specifiers (ReDoS-safe linear regexes), and positively verify every new rule with a temporary adversarial violation probe before shipping.
- **Why / Gate**: Eliminates false-green "paper linters". Mechanically enforced by `.dependency-cruiser.cjs`.

### [2026-11-23] Never Crowd Interfaces With Sub-12px Ant-Text or Box-in-Box Clutter

- **Mistake**: Filling Bento cards with `text-[10px]`/`text-[11px]` micro-labels, redundant KPI boxes, and nested borders that turn an editorial investment OS into a noisy SaaS dashboard.
- **Correct Pattern**: Practice radical subtraction (max 3 clear visual layers per card), keep every visible label `>= 12px` (`text-xs`) and body copy `>= 14px` (`text-sm`), and defer deep detail into spring disclosures or right-side `Sheet` drawers.
- **Why / Gate**: Preserves Swiss Editorial breathing room and immediate reading desire. Mechanically enforced by `min-readable-font-size` in `scripts/check-design-and-limits.mjs`.

### [2026-11-23] Never Leak Server DB Modules Into Client Features or Use Type Escape Hatches

- **Mistake**: Importing `@kanon/core/db` inside `apps/web/src/features/**`, using `as unknown as` for `globalThis` singletons, or letting embedded Postgres DDL drift from Drizzle `pgTable` schemas.
- **Correct Pattern**: Restrict `@kanon/core/db` to Server Components and `app/api/**`, use `declare global` instead of `as unknown as`, and assert 1:1 column parity against `information_schema.columns` in Vitest.
- **Why / Gate**: Prevents WASM/Node bundle leaks, silent runtime SQL mismatches, and unsound casts. Mechanically enforced by `.dependency-cruiser.cjs` (`no-db-imports-in-web-features`), `scripts/check-design-and-limits.mjs` (`no-type-escape-hatch`), and `packages/core/src/db/repository.test.ts`.

### [2026-11-23] Always Follow HeroUI v3 Compound Slot Anatomy (`Switch.Content`, Scoped `--accent`)

- **Mistake**: Omitting `<Switch.Content>` inside HeroUI v3 `<Switch>` (preventing React Aria from mounting the interactive checkbox/switch input), or overriding `.slider__fill` color directly without overriding `--accent` on `.slider` (leaving `.slider__fill::before` in the parent `--accent` color).
- **Correct Pattern**: Always inspect `packages/ui/node_modules/@heroui/styles` and `@heroui/react/docs/components/*.md` before wrapping components; wrap switch controls inside `<Switch.Content>` and override `--accent` / `--switch-control-bg-checked` on the BEM block class in `theme-bridge.css`.
- **Why / Gate**: Guarantees native keyboard/pointer accessibility and zero dual-tone pseudo-element conflicts across Light & Dark themes. Verified via live browser QA + `.agents/skills/heroui-theming` scripts.

### [2026-11-23] Never Render HeroUI `<Popover.Trigger>` Default `<div>` Inside Inline `<p>` (React #418)

- **Mistake**: Using HeroUI v3 `<Popover.Trigger>` (which defaults to `<div role="button">`) inside inline `<GlossaryText>` wrapped by `<p>` tags, causing HTML5 auto-closing of `<p>` during SSR and triggering React Error #418 hydration mismatch on direct page reloads.
- **Correct Pattern**: Always pass `render={(triggerProps) => <span {...triggerProps} />}` on inline `<Popover.Trigger<"span">>` primitives, and avoid wrapping rich inline components in `<p>` tags when `<div>` is semantically safer.
- **Why / Gate**: Guarantees zero SSR/CSR hydration errors on direct reloads across all routes. Verified via live browser direct-reload QA.

### [2026-11-23] Enforce Editorial Subtraction Mechanically (Zero Box-in-Box, Dashed Banners, Flat 20+ File Folders, or Dead UI Primitives)

- **Mistake**: Stacking multi-color switch boxes, dashed coral banners, toolbar button walls, and 3 heterogenous sections on one Step 5 screen, while leaving unused `vaul`/`@radix-ui` packages and 22 components piled in a single flat `thesis/components/` folder.
- **Correct Pattern**: Default Step 5 to serene monochrome dual tabs (`交易纪律台账` / `投研备忘录`) with progressive composer disclosure and a 44px single-line signature strip; consolidate 100% on HeroUI v3; decompose slices to `<= 12` files per `components/` directory; move network calls out of UI components.
- **Why / Gate**: Mechanically enforced by `no-box-in-box-card`, `no-dashed-banner-in-form`, `no-block-popover-in-p`, `max-use-effect`, `no-raw-fetch-in-components`, `max-directory-files` in `scripts/ast-guard-rules.mjs` + `pnpm knip` in `pnpm check`.

### [2026-11-23] Validate Persisted AI JSONB Payloads Server-Side & Keep Copilot Strictly Institutional

- **Mistake**: Importing runtime `@kanon/ai` AI SDK modules inside `"use client"` hooks to cast persisted `copilot_outputs` rows, or letting Copilot actions drift away from core fundamental research.
- **Correct Pattern**: Keep every Copilot action strictly aligned with fundamental value investing (`earnings_digest`, `red_team`, `investment_memo`), validate persisted JSONB payloads with `@kanon/ai` Zod `safeParse` inside Server Components before passing typed props to client islands, and keep `import type` only in client modules.
- **Why / Gate**: Preserves institutional investor product clarity, prevents Node/AI SDK leaks into client bundles, and eliminates unsafe type assertions. Enforced by `packages/ai` Zod schemas + `AGENTS.md` §1 & §3.

### [2026-11-24] Match HeroUI v3 `@layer base` Token Cascade & Guard CSS Grid Sticky / Overlay Ergonomics

- **Mistake**: Placing custom theme overrides inside `@layer theme` when `@heroui/styles` declares its default `:root`/`.dark` tokens in `@layer base`, applying `lg:sticky` to a CSS Grid sidebar without `lg:self-start`, placing Sonner toasts at `bottom-right` over sticky save CTAs, or styling native `<select>` pills with inconsistent OS vertical alignment.
- **Correct Pattern**: Declare KANON theme tokens in `@layer base` after `@import "@heroui/styles"`, pair `lg:sticky` inside CSS Grid with `lg:self-start`, position Sonner toasts at `top-center` with topbar offset (`68px`), keep frosted topbars at `>= 0.92` opacity, and use `@kanon/ui` `ActionMenu` pills instead of unstyled native `<select>` controls.
- **Why / Gate**: Prevents silent HeroUI token shadowing, ensures sticky navigation works on tall canvases, and maintains museum-grade alignment across Light and Dark modes. Verified via live browser QA.

### [2026-11-24] Enforce Universal Directory Density, Expand-Only Migrations, Dynamic DDL Parity & Zero Unchecked JSON Casts

- **Mistake**: Limiting directory density checks to `features/*/components` left `packages/ui/src/components` (19 files) and `packages/core/src/db` (17 files) flat; hardcoding a 9-table array in `repository.test.ts` risked future table drift; client fetch/SSE code cast `res.json() as T` without Zod validation; empty `catch {}` blocks silently hid BYOK errors; `AGENTS.md` drifted (`8 tables`).
- **Correct Pattern**: Enforce `<= 12` source files across all workspace source subdirectories, run versioned expand-only migrations (`packages/core/src/db/migrations/`) with destructive-SQL scanning, discover all Drizzle `pgTable` schemas dynamically via `is(entry, PgTable)` in `repository.test.ts`, route all client JSON/SSE through `kanonFetch` / Zod `safeParse`, propagate structured `fallbackReason` instead of empty catches, and verify `AGENTS.md` links/commands mechanically.
- **Why / Gate**: Mechanically enforced by `universal-max-directory-files`, `no-unchecked-json-cast`, `no-silent-catch`, `expand-only-migrations`, `no-client-runtime-ai-import`, and `docs-entry-parity` in `scripts/garden-guards.mjs` + dynamic DDL parity in `packages/core/src/db/repository.test.ts`.

### [2026-11-24] Brand Site & Motion Craft Standards (Zero Blue Focus Rings, Zero Orphan Wraps, Zero Hover Jitter, Zero Cheap Polka-Dot Particles, Zero Meta-Tech Copy)

- **Mistake**:
  1. Leaving browser-default `:focus` blue outlines visible on mouse clicks across switches and accordion buttons.
  2. Using `flex` key-value spec rows without `white-space: nowrap` on short Chinese labels, causing mid-word wraps (`终端形/态`, `底层引/擎`) and single-character orphan tails (`报`, `权杠杆。`).
  3. Rendering giant display numerals (`0.00×`, `$211`) in `JetBrains Mono` with dotted zeros instead of clean open tabular Swiss numerals, or setting tight `overflow: hidden` clips that slice italic `p` descenders.
  4. Combining CSS `:hover { transform }` transitions with JS `pointermove` translation on buttons, causing cheap boundary jitter on hover.
  5. Floating scattered circular dot particles over luxury photography and using generic scale-zoom on every photo instead of architectural light-slit/refraction choreography.
  6. Breaking the fourth wall in customer-facing brand copy (`15 秒纯代码生成 · 60fps`), auto-collapsing open accordion cards when clicking siblings, or placing mismatched thin Songti Chinese side-by-side with tall narrow English serif on film end cards.
- **Correct Pattern**:
  1. Suppress default mouse-click focus outlines (`:focus { outline: none; }`) and style keyboard accessibility exclusively via `:focus-visible { outline: 1.5px solid var(--coral); outline-offset: 3px; }`.
  2. Structure key-value spec rows with fixed-width CSS Grid (`grid-template-columns: 76px minmax(0, 1fr)`) and `white-space: nowrap` on labels, keeping single-sentence captions clean on one line on desktop.
  3. Render oversized KPIs & lock readouts in clean geometric sans (`font-feature-settings: "tnum" 1, "zero" 0`) and reserve generous descender padding (`padding-bottom >= 0.2em`) inside animated clip masks.
  4. Never fight CSS hover transforms with JS pointer translation on buttons—use smooth CSS specular light-sheen sweeps and clean state transitions.
  5. Favor brand-authentic acoustic/architectural motion (pluckable harmonic Canon strings, vertical shutter slits, optical refraction sweeps, mechanical shackle lock-shut physics + subtle Web Audio tactile foley with mute toggle).
  6. Keep copy 100% customer-facing (`观看宣传视频`, zero implementation meta-jargon), keep expanded detail drawers independently open until toggled closed, and lock up bilingual film end cards vertically (`KanonMark` → `KANON` → `— 卡 农 —` in clean modern Chinese sans → italic tagline).
  7. Never wrap a 16×16 browser favicon in a heavy solid-black rounded square or squash its aspect ratio—use a transparent, adaptive SVG monogram (`@media (prefers-color-scheme: dark)`).
  8. Prefer liquid volumetric architectural light flow over generic wavy ribbon/sine-line backgrounds, and open prestige brand films in poised stillness rather than frantic static or jittery visual noise.
- **Why / Gate**: Prevents "AI-template" visual drift across marketing surfaces, motion films, and interactive demos. Permanent rule in `.rules/postmortems.md` + mandatory multi-viewport visual QA before delivery.

### [2026-11-24] Always Guard HeroUI Modal Opacity, Drawer Widths & Consistent NumberFlow Rounding

- **Mistake**: Relying solely on HeroUI's default 250ms `heroui-overlay-enter-105` animation (`opacity: 0 -> 1`) on `DialogModal` caused background content to bleed through during modal entry; fixed `500px` `Sheet` width caused horizontal overflow on multi-ticker comparison tables; mixing JS `.toFixed(1)` with `RollingNumber` (`Intl.NumberFormat`) caused a `$0.1` discrepancy on IEEE-754 half-way floats like `130.45`.
- **Correct Pattern**: Apply unlayered `.kanon-dialog-panel` opaque surface + fast `.kanon-dialog-container` entry (`opacity: 0.96 -> 1`) in `theme-bridge.css`, support `size="lg"` (`760px`) on `Sheet` for multi-column comparison drawers, keep action buttons `shrink-0 whitespace-nowrap` next to `min-w-0 flex-1` text, and use `<RollingNumber>` consistently across hero and sidebar KPIs.
- **Why / Gate**: Eliminates visual bleed-through, orphan button wrapping, and rounding discrepancies. Verified via dual-pass live browser QA + `pnpm test:api` 16-route contract suite.

### [2026-11-24] Eliminate Browser Autofill Blue Patches, Tab-Switch Jitter & Dashboard Information Overload

- **Mistake**:
  1. Leaving browser-default `:-webkit-autofill` unstyled painted glaring light-blue boxes over warm-alabaster / obsidian transparent underline auth inputs, while `pt-[clamp(24px,9vh,88px)]` sat awkwardly high on desktop monitors.
  2. Omitting `scrollbar-gutter: stable` on `html`, leaving unlayered `button:focus-visible` in `editorial.css` (which overrode Tailwind `focus-visible:outline-none` and painted double coral rings on tabs), and using `<AnimatePresence mode="wait">` + `filter: "blur(...)"` + card stagger replay caused horizontal scrollbar shifts, blank-frame height collapses, scroll-clamp jumps, and focus-ring flashes on tab switches.
  3. Stacking 7 topbar buttons, ornamental English eyebrows, duplicated marketing slogans, dual search bars, an always-on empty radar bar, 3-sentence hypothesis accordions on every Bento card, and raw backend jargon (`Postgres` / `落库`) overwhelmed newcomers with text while providing no guided starter flow.
- **Correct Pattern**:
  1. Override `:-webkit-autofill` / `:autofill` globally in `editorial.css` using `--autofill-bg` + `--ink-primary` + `.kanon-input-canvas`, and anchor auth forms with `items-start pt-[clamp(48px,15vh,148px)]`.
  2. Set `scrollbar-gutter: stable` on `html`, wrap base `:focus-visible` defaults inside `@layer base`, ban `<AnimatePresence mode="wait">` and `filter: "blur(...)"` on tab/step panels, use `min-h` floors + zero-displacement `KANON_LENS_VARIANTS` + overdamped `KANON_TAB_TRANSITION`.
  3. Streamline Cockpit topbar to 4 primary controls (overflow secondary utilities into `⋯`), replace boxed KPI+radar stacks with a quiet 4-metric hairline strip + signal-only pills, keep Bento cards to 3 clean layers with deep links (`/thesis/[id]?step=N`), provide a cookie-persisted zero-flash 3-step onboarding guide, and forbid backend DB jargon in UI features.
- **Why / Gate**: Mechanically enforced by `css-scrollbar-gutter-stable`, `css-autofill-hygiene`, `css-layered-focus-visible`, `no-mode-wait-tab-collapse`, `no-filter-blur-transition`, and `no-user-facing-db-jargon` in `pnpm check`.

### [2026-11-25] Enforce Concentric Radii, Institutional Copy Register, Machined Dropdowns & Zero-Recharts Cockpit Performance

- **Mistake**:
  1. Using jarring colloquial or morbid phrasing (`商业模式滤镜`, `事前验尸`, `水电煤`, `死因链条`, `红队挑刺`, `恐慌想割`, `法证排雷`, `一票否决`) degraded institutional credibility; inline `GlossaryPopoverCard` forced chunky `font-mono` with orange dashed underlines inside Chinese body copy.
  2. Mixing ad-hoc Tailwind radii (`rounded-sm/md/2xl`) broke optical concentricity inside popovers/cards; `ButtonGroup` rendered sharp grid-divided flat tinted boxes with noisy gray dots on unselected items; `Textarea` cast heavy card drop shadows inside cards and showed browser resize grippers; `DialogModal` and `ActionMenu` lacked unified close buttons, selection check columns, and placement-aware exit-faster-than-enter overlay curves.
  3. Mounting Recharts `<ResponsiveContainer><AreaChart>` inside every Cockpit Bento card, eagerly bundling all modals/sheets/secondary steps, recompiling Glossary regex per component instance, and importing `@kanon/ai` schemas in `/thesis/[id]/page.tsx` slowed hydration and added unnecessary waterfall latency.
- **Correct Pattern**:
  1. Enforce refined buy-side institutional terminology (`商业质量评估`, `逆向压力推演`, `反向质询`, `财务法证`, `暂不纳入`, `离场条件`) and quiet font-inheriting dotted inline glossary underlines.
  2. Standardize 6-tier concentric radius tokens (`rounded-card` 20px → `rounded-panel` 14px → `rounded-control` 10px → `rounded-item` 8px → `rounded-badge` 6px → `rounded-pill`), dedicated `overlay-motion.css` with `--ease-kanon` / `--ease-exit` / `--ease-overlay`, recessed `shadow-input` + `resize-none` textareas, tray-style `ButtonGroup`, and `ActionMenu` with native `selected` checkmarks and `.kanon-chevron` rotation.
  3. Replace Recharts sparklines with zero-dependency pure-SVG monotone splines, split off-screen views/modals/charts with `next/dynamic` + `useHasOpened`, cache Glossary regex via `WeakMap`, deduplicate SSR auth via `React.cache`, import Zod contracts from `@kanon/core`, and parallelize DB canvas bootstrap in a single initial wave.
- **Why / Gate**: Mechanically enforced by `semantic-radius-only`, `institutional-copy-hygiene`, `no-native-select`, `no-recharts-in-cockpit`, `css-concentric-tokens-and-motion`, and `no-jarring-inline-mono-glossary` in `pnpm check`.

### [2026-11-25] Seamless Invisible Auto-Save, Hairline Editorial Paper Grids & Conclusion-First Agent Dossier

- **Mistake**:
  1. Surfacing a full-width "有未保存修改" banner (`DraftStatusBar`), blocking step switches with `UnsavedChangesDialog`, requiring manual Save clicks on Steps 1–4, and popping success toasts created constant friction and layout jumps.
  2. Placing a coral progress strip along the bottom edge of the rounded `CanvasContextRibbon` and redundant coral bars on sidebar/cards created visual harshness.
  3. Rendering the IC Agent drawer with triple-nested bordered cards, a bright green progress bar, `1ms`/`2ms` dev-log timestamps, and 8 expanded trace cards ABOVE the actual IC Verdict buried conclusions under noisy debug chrome.
  4. Stacking 4 recessed gray-bordered `<Textarea>` boxes with `IC Framework` / English subtitles and 4 corner `填充示例` buttons inside white cards made research forms look like generic OA questionnaires, while English page subtitles (`Quality Assessment`, `STEP 01`, modal subtitles) cluttered reading calm.
- **Correct Pattern**:
  1. Debounced silent auto-save (`useThesisStepDraft` + `useAutoSaveScheduler`) with version-pinned crash recovery, in-flight trailing queue, instant flush on step switch, whisper-quiet ribbon sync indicator, and 5-minute same-step revision coalescing (`recordThesisRevision`).
  2. Remove decorative coral edge bars from sticky ribbons, sidebars, and cards.
  3. Present IC Agent as a conclusion-first single-layer hairline dossier (`Verdict Monolith` → `4-Role Debate` → `Proposals` → default-collapsed borderless `Audit Timeline`).
  4. Use borderless archival-paper inputs (`variant="editorial"`) inside `1px` hairline crosshair grids with hover/focus-revealed helper actions, and remove ornamental English subtitles, eyebrows, and verbose captions globally.
- **Why / Gate**: Elevates KANON from form-heavy SaaS into a calm, frictionless Swiss Editorial institutional research canvas. Verified via `repository.test.ts` revision coalescing test, `pnpm check`, `pnpm test:api`, and live dual-theme visual QA.

### [2026-11-25] Enforce Atomic Agent Batching, Full Archive v3 Parity, Mutation CSRF Guard & Serverless Rate Limits

- **Mistake**:
  1. Looping sequential client-side `patchStep` calls for multi-proposal Agent adoption read stale React closure state (`ctrl.thesis.businessFilter`), silently overwriting earlier proposals in the batch.
  2. Persisting `valuationModelMode` / `driverInputs` only in schema/backend while leaving Step 4 UI panels on ephemeral `useState`, and omitting `catalysts` / `quarterlyReviews` / `agentRuns` from Archive JSON import/export caused silent data loss on reload or backup restore.
  3. Applying `verifySameOrigin` selectively to only half of mutation routes and storing rate-limit buckets in volatile Serverless process memory left thesis mutations exposed to CSRF and reset rate limits across cold starts.
- **Correct Pattern**:
  1. Merge multi-proposal Agent writes inside one atomic DB transaction (`applyAgentProposalsAtomic`) returning hydrated thesis + revisions, and pair `expectedUpdatedAt` OCC (`409 CONFLICT`) with `BroadcastChannel` multi-tab sync.
  2. Keep Step 4 driver inputs, Step 3 transcript drafts, and Archive v3 (`schemaVersion: "kanon-archive/v3"`) 100% lossless with round-trip Golden tests in `repository.test.ts`.
  3. Enforce `verifySameOrigin` on every `POST/PATCH/PUT/DELETE` route mechanically via `api-mutation-csrf-guard`, and back high-risk rate limits with Postgres `rate_limit_buckets` (`0007-rate-limit-buckets.ts`).
- **Why / Gate**: Mechanically enforced by `api-mutation-csrf-guard` in `scripts/api-security-guards.mjs`, dynamic DDL parity + Archive v3 round-trip tests in `packages/core/src/db/repository.test.ts`, and `403`/`409` assertions in `scripts/verify-api-contracts.mjs`.

### [2026-11-25] Cache Parsed SEC Filings in Postgres and Ground IC Agent Proposals Against Evidence

- **Mistake**: Re-downloading multi-megabyte SEC EDGAR HTML documents on every Source Clipper open caused 3–8s latency and risked SEC rate-limits, while keeping Agent proposals purely template-based missed 10-K/10-Q paragraph evidence and unverified LLM figures risked numeric hallucinations.
- **Correct Pattern**: Persist parsed SEC sections and cross-quarter diffs in `sec_filing_documents_cache` (`0008-sec-filing-docs-cache.ts`), use configurable `KANON_SEC_USER_AGENT` with bounded retry (`sec-http.ts`), retrieve filing paragraphs deterministically via BM25 (`search_sec_filing_excerpts`), and pass optional LLM proposals through `isProposalGrounded` figure verification before presentation.
- **Why / Gate**: Enforced by `filing-search-tool.test.ts`, `sec-forensics-v2.test.ts`, `sec_filing_documents_cache` DDL parity in `repository.test.ts`, and `/api/ai/agent/ask` contract checks.

### [2026-11-25] Maintain Bounded Subdirectories, Dynamic DDL Parity & Exact Enum Unions When Adding Research Lineage and Portfolio Calibration

- **Mistake**: Growing `cross-check-editor.tsx` / `valuation-reverse-dcf-panel.tsx` past the 250-line file cap and risking flat folder overflow (`>= 12` files) when adding Step 2/3 evidence lineage (`hypothesisId`) and portfolio cognitive calibration.
- **Correct Pattern**: Always add new Schema columns via expand-only migrations (`0009-cross-check-hypothesis-link.ts`), extract cohesive sub-cards into bounded domain subdirectories (`lineage/`, `drivers/`, `calibration/`) to keep every module `<= 250` lines, remap child IDs safely on archive import (`archive-importer.ts`), and strictly reuse canonical Zod enum unions (`EmotionState`, `CrossCheck`).
- **Why / Gate**: Enforced by `universal-max-directory-files`, `universal-max-file-lines`, `expand-only-migrations` in `pnpm check`, `repository.test.ts` DDL parity, and `portfolio-calibration.test.ts`.

### [2026-11-25] Enforce Strict PAT Scopes on MCP v2, Lean SSR Projections & Focus-Safe Keyboard Shortcuts

- **Mistake**: Exposing external MCP write tools without explicit `read` vs `read_write` token scope gating risks unintended workspace mutations from read-only desktop integrations; loading full sibling JSONB valuation blobs during SSR canvas bootstrap slows initial TTFT; binding global `Enter` shortcuts when no card is keyboard-selected hijacks native link/button activation.
- **Correct Pattern**: Propagate `scope: ApiTokenScope` through `requireMcpAuthContext` and enforce `scope === "read_write"` before dispatching `append_cross_check_note`, `add_catalyst_event`, or `draft_quarterly_review`; split sibling valuation SSR queries into lightweight scalar column projections while capping initial revisions at 12; guard global `Enter` shortcuts to bind only when `selectedIndex >= 0`.
- **Why / Gate**: Verified via `verify-api-contracts.mjs` (`read` 403-style MCP block vs `read_write` 200 pass, 30 routes inventoried), `pnpm check`, `pnpm test`, and `pnpm build`.

### [2026-11-25] Never Feed Live Slider Values Back Into Their Own Range (`2.4^N` Runaway) or Hardcode Sign/Horizon Strings

- **Mistake**:
  1. Passing live dragged `d.cases.bull.eps` into `computeEpsRange(Math.max(..., d.cases.bull.eps))` multiplied `max` by `2.4×` and `min` by `0.25×` on every pointermove frame—creating an exponential $x_{n+1} = 2.4 x_n$ runaway feedback loop that exploded EPS to `1e31`, auto-saved corrupted numbers to Postgres/localStorage, and shattered layouts across Step 4 and the sidebar.
  2. Hardcoding `（-` before `Math.abs(downsidePct)` misreported asymmetric floors (`bearTarget > currentPrice`) as negative drawdowns (`-188.9%`), hardcoding `三年复合年化`/`3Y` ignored 2Y/5Y horizons, `Number(e.target.value) || 0` broke typing negative buybacks (`-1%`), `EV/FCF 主锚` acted as a cosmetic-only toggle, and SEC XBRL `row.fy` indexing + `rows[idx - 4]` quarterly YoY broke on stock splits (NVDA/AAPL/AVGO) and missing Q4s.
- **Correct Pattern**:
  1. Pin slider ranges from stable initial anchors + explicit commit ceilings (never live `onChange` state), clamp `PrecisionSlider` bounds defensively, enforce upper bounds (`MAX_VALUATION_EPS/PE/PRICE`) in Zod schemas, auto-compact `RollingNumber` above `1M`, and pair `sanitizeValuationInput` with idempotent migration `0010_heal_runaway_valuation` to self-heal already-corrupted rows.
  2. Display signed `bear.returnPct`, dynamic `{horizonYears}`, semantic upside tones, selectable `<article>` + explicit clip button in Source Clipper, ref-tracked `expectedUpdatedAt` on queued autosaves, boolean-checked Step 5 submits, period-end + latest-filed XBRL keying, and exact prior-year quarter label matching.
- **Why / Gate**: Prevents exponential UI feedback loops, corrupted persistence, and financial calculation drift. Verified via `valuation-scenarios.test.ts`, `valuation-advanced.test.ts`, `pnpm check`, `pnpm test`, `pnpm build`, and `pnpm test:api`.

### [2026-11-25] Guard ADR Per-Share Currency Parity, Acyclic Schemas & Zero-Theater Calibration (v7 Research OS)

- **Mistake**:
  1. Applying an ADR share ratio (`5:1`) unconditionally on SEC XBRL `USD/shares` facts multiplied already-ADR-normalized EPS by 5×; importing `v4-extensions` from `v7-research-os` while `v4-extensions` imported `v7-research-os` created a runtime circular Zod schema initialization crash.
  2. Relying solely on free-text `sectorTag` grouping hid correlated semiconductor concentration across custom labels; padding calibration scores with API-locked `zeroLeverageCompliancePct` (30%) inflated zero-sample scores to 72/100; omitting YTD cash-flow de-cumulation and 10-K TOC filtering starved quarterly FCF and MD&A retrieval.
- **Correct Pattern**:
  1. Apply ADR share conversion ONLY when `reportingCurrency !== "USD"` (local-currency 20-F ordinary shares), keep extension schema modules strictly DAG-acyclic (leaf `v7-research-os.ts` imports only `zod`), and route all client `kanonFetch` response schemas through `@kanon/core` contracts.
  2. Normalize factor clusters via `classifyEconomicFactor`, treat Zero-Leverage strictly as a pass/fail gate alongside Brier Score & SPY benchmark alpha, de-cumulate 10-Q 6M/9M cash flows + derive Q4 (`FY - 9M`), skip TOC page-number lines in 10-K HTML, parse Form 4 XML (`cluster_buy` vs `10b5-1`), and combine cross-lingual CN→EN BM25 with Vercel AI SDK multi-step tool calling (`autonomous-ic.ts`).
- **Why / Gate**: Mechanically enforced by `pnpm check` (`depcruise`, `knip`, 393-file Garden limits), `v7-models.test.ts`, `sec-v7.test.ts`, `filing-search-tool.test.ts`, `repository.test.ts` DDL parity (`0011_v7_research_os`), and 32-route `pnpm test:api`.

### [2026-11-25] Eliminate Autosave Spinner Stalls, JSONB Key-Order Save Loops & Segmented Control Jitter

- **Mistake**:
  1. Comparing client drafts with raw `JSON.stringify(a) === JSON.stringify(b)` broke whenever Postgres `jsonb` reordered object keys, Zod `.trim()` stripped trailing whitespace, or client item builders omitted nullable keys (`kpiRule: null`, `linkedThesisId: null`)—causing infinite dirty/autosave loops; triggering `"saving"` immediately during the 650ms debounce and omitting `"idle"` resets on early-return paths left the ribbon spinner stuck indefinitely.
  2. `PATCH /api/theses/[id]` ran three separate full 6-table `getThesisById` hydrations (pre-TX OCC check, TX existence check, post-write hydration with serial child fetches) plus a post-TX revision query (~13 serial DB round-trips per click), making remote Postgres saves visibly sluggish.
  3. Conditionally mounting the colored status dot + `font-semibold` inside `ButtonGroupItem` and animating a variable-width `QuietSyncIndicator` inside `CanvasContextRibbon` shifted sibling buttons horizontally on every click and autosave transition.
- **Correct Pattern**:
  1. Use key-order-independent canonical hashing (`stableDraftHash` / `isDraftEqual`) + `lastSavedHash` server-ack dedup, tighten debounce to `350ms`, delay spinner reveal by `160ms` (only while an actual HTTP request is in flight), add `15s` `AbortController` fetch timeout, and guarantee clean `"idle"` transitions on revert/invalid/unmount/step-switch.
  2. Parallelize `getThesisById` parent + child queries into 1 RTT and consolidate `PATCH /api/theses/[id]` into `updateThesisStepChecked` (single-query 2-column OCC check + write + parallel hydrate + revision + listRevisions in one transaction).
  3. Reserve optical selected width inside `ButtonGroupItem` via a CSS Grid ghost sizer (`equalWidth` on Step 1's 4-row verdict matrix) and lock `QuietSyncIndicator` (`w-[72px]`) and step-pill prefixes (`w-4`) into fixed-width zero-shift slots.
- **Why / Gate**: Guarantees zero stuck spinners, zero infinite save loops, sub-second perceived saves, and `0px` horizontal button jitter. Verified via `repository.test.ts` (`updateThesisStepChecked` OCC + atomic write), `pnpm check`, `pnpm test`, `pnpm build`, and `pnpm test:api`.

### [2026-11-26] Full-Stack Hardening: Multi-Tenant Isolation, Per-Handler AST Security, Math/SEC Accuracy, Bundle Splitting & Print/WCAG Craft

- **Mistake**:
  1. Writing manual 5Y financials (`PUT /api/sec/[ticker]`) into the global `sec_snapshots` cache allowed one tenant to overwrite another's SEC data; file-level CSRF regex missed unguarded secondary mutation handlers in multi-handler route files; non-recursive migration scanning skipped `migrations/v2/`; unguarded child IDs (`hypotheses`/`catalysts`/`crossChecks`) and partial `PATCH` defaults risked cross-thesis ID reuse and silent field resets.
  2. Linked operating model double-counted SBC while `EV/EBIT` misapplied after-tax cash adjustments; Reverse-DCF bisection assumed monotonic RONIC growth; BYOK fetch allowed DNS rebinding / redirect SSRF and weak prompt-evidence boundaries; CSV export missed `=+-@\t\r` formula-injection payloads.
  3. Importing `@kanon/ui` and cross-feature barrels statically dragged Recharts, AI settings, and modal code into `/login` and `/` (`1.34–1.50 MB` raw JS); HeroUI v3 overlay/slider selectors (`.popover__content`, `[data-slot="thumb"]`, lower-specificity motion) were silently overridden; Dark Mode printed dark ink on dark paper and several muted/status tokens missed WCAG 2.1 AA `4.5:1`.
- **Correct Pattern**:
  1. Isolate manual financial overrides per user in `user_sec_overrides` (`0012-user-sec-overrides.ts`), lock thesis mutations with `.for("update")` + re-mint foreign child IDs + validate `linkedThesisId`, upgrade `scripts/api-security-guards.mjs` to TypeScript AST per-handler verification (removing allowlists), and scan `migrations/` recursively in `scripts/garden-guards.mjs`.
  2. Fix Operating Model SBC/EV-EBIT/negative-FCF/0-equity-floor math, grid-bracket Reverse-DCF RONIC solutions, harden `createSafeByokFetch` (DNS public-IP check + `redirect: "error"` + nonce-delimited `wrapUntrustedEvidence`), neutralize CSV formula prefixes, and enforce strict 0-tolerance numeric grounding + target allowlists.
  3. Split `@kanon/ui/theme` and `@kanon/ui/charts` subpath exports + `"sideEffects"` flags + lazy `public-*.ts` feature entrypoints + shared `client-provider-storage.ts`, wrap Dark Mode tokens in `@media not print`, match HeroUI v3 `(0,3,0)` overlay selectors, lift muted/coral/status contrast to WCAG 2.1 AA, and enforce `no-press-scale` (`/\bactive:scale-/`) mechanically in `scripts/check-design-and-limits.mjs`.
- **Why / Gate**: Mechanically enforced across all 32 API routes and 4 packages via `pnpm check` (AST per-handler CSRF, recursive expand-only migrations, `no-press-scale`, `depcruise`, `knip`), expanded Vitest financial/SEC/AI/DB golden suites (`pnpm test`), production bundle build (`pnpm build`), and isolated 32-route API contract verification (`pnpm test:api`).

### [2026-11-26] Single-Source Step Names, Honest Readiness, Live-Priced Onboarding & Persistent Cockpit Views

- **Mistake**:
  1. Five separate local label maps (`STEP_SHORT`, `STEP_NAMES`, `STEPS`, `STEP_COMMANDS`, `STEP_SHORT_NAMES`) drifted into four different names for the same step (e.g. Step 5 = 交易纪律 / 交易纪律与复盘 / 纪律与备忘录 / 零杠杆纪律复盘), so the rail, ribbon, footer, cockpit CTA and command palette disagreed with each other and with the page heading.
  2. `calculateResearchReadiness` used `hypotheses.every(...)`, which is vacuously `true` for an empty list, marking Step 2 complete with zero hypotheses; the cockpit card then rendered `0/0 已验证` and the done-hint was hard-coded to `3 条阈值已定`.
  3. New-thesis presets and the empty-state quick start created archives at stale hard-coded prices (`TSM $192`, `MSFT $425`…), and the modal defaulted to a fake `$150` reference price that could be saved unnoticed; identification needed an extra click and fired a toast on top of the inline notice.
  4. Cockpit view / filter / sort lived only in React state, so reloading, returning from a thesis or sharing a link always reset to 研究总览; the canvas back link skipped the pending-autosave flush and `[` / `]` thesis cycling dropped the active step.
- **Correct Pattern**:
  1. Consume `RESEARCH_STEP_META` / `getResearchStepMeta` from `@kanon/core` for every step title, short label and code; page headings, rail, ribbon pills, footer nav, cockpit CTA and command palette now share one source.
  2. Require `hypotheses.length > 0` before Step 2 counts as complete, derive hints from real counts, and show `尚无核心假设` instead of `0/0 已验证`.
  3. Treat presets as curated copy only: always refresh price / EPS / sparkline through a quiet `apiBootstrapTicker` before creating, start the modal with an empty price, auto-identify on ticker blur (sequence-guarded against stale responses), and disable submit until ticker + positive price are present.
  4. Mirror cockpit `?view=&filter=&sort=` via whitelisted `parseCockpitViewState` (SSR-initialised, `history.replaceState` synced, remembered in `sessionStorage`), flush pending saves before leaving the canvas, keep `?step=` when cycling theses, and carry `next=` (incl. step / view) through login redirects.
- **Why / Gate**: `single-source-step-names` in `scripts/check-design-and-limits.mjs` rejects any local step-name map in `apps/web/src`; readiness semantics covered by `repository.test.ts`; verified via `pnpm check`, `pnpm test`, `pnpm build`, and `pnpm test:api`.

### [2026-11-26] Never Present Derived Estimates as Real Market Data, Silently Heal Invalid Valuation Inputs, or Score Unmatured Brier Predictions (Stage 0 Honesty & Correctness)

- **Mistake**:
  1. Labeling SEC historical CAGR extrapolation (`sec-derived`) as "市场一致预期", synthesizing fake "历史与行业估值分位带" via `p50 * 0.65 / 1.45`, and defaulting unknown tickers to `MSFT/NVDA/GOOGL/AMZN` peers misled investors into treating heuristics as real market data.
  2. Silently healing invalid valuation inputs inside `sanitizeValuationInput` by fabricating `price / 22` EPS and `17/22/27x` PE masked broken user inputs across analytics, calibration, and exports.
  3. Flattening 3-scenario valuation distributions into binary Kelly with a `?? 4` fallback odds constant, computing ROIC with a hardcoded `21%` tax rate (ignoring operating leases, goodwill, and 2% operating cash), hiding a `0.35` CapEx drag constant in the linked operating model, and scoring unmatured predictions with current-price proximity as a "Brier score" introduced conceptual methodology errors.
- **Correct Pattern**:
  1. Return `consensus.source = "unavailable"` (all fields `null`), `valuationBand = null`, and `peers = []` when no real data provider or peer mapping exists; expose historical extrapolation and real peer multiple ranges only under explicit, separate labels.
  2. Return a discriminated `{ ok: true, input } | { ok: false, issues }` result from `sanitizeValuationInput`, skip invalid inputs across analytics/peer-comps/calibration/exports with explicit「估值输入待完善」status, and restrict clamping strictly to flagged UI preview state.
  3. Solve discrete 3-scenario log-utility Kelly `argmax Σ p_i ln(1 + f r_i)` in `packages/core/src/math/sizing/kelly-discrete.ts` with explicit toggleable adjustments; compute ROIC from actual effective tax rate (clamped `0–40%`, explicit `21%` statutory fallback note), operating leases, excess cash (`cash - 2% rev`), and both incl/excl goodwill; parameterize D&A, maintenance/growth CapEx, ΔNWC, SBC cash toggle, and independent multiples in `operating-model.ts`; return `brierScore = null`（「待预测到期」）until the immutable forecast ledger lands in Stage 5.
- **Why / Gate**: Mechanically enforced by `honest-market-consensus-guard` and `no-fabricated-consensus-source` in `scripts/garden-guards.mjs`, plus golden tests in `consensus-and-peers.test.ts`, `valuation-scenarios.test.ts`, `kelly-discrete.test.ts`, `sec-forensics-v2.test.ts`, `sec-v7.test.ts`, and `v7-models.test.ts`.

### [2026-11-26] Never Leave Permanent `clip-path: inset(0 0 0 0)` on Containers Holding Floating Overlays

- **Mistake**: `@keyframes kanon-sparkline-clip` ended at `clip-path: inset(0 0 0 0)` with `animation-fill-mode: both` on `.kanon-sparkline-reveal`, which wrapped both the SVG and `<SparklineHoverBadge className="absolute -top-2 ...">`. After the reveal animation finished, the residual clip-path sliced the top 8px off the hover tooltip (`2M前 $412.25`).
- **Correct Pattern**: Always release `clip-path` to `none` in the final keyframe (`to { clip-path: none; }`), isolate reveal animations to an inner graphic-only wrapper, and place floating tooltips/badges as siblings outside any `overflow-hidden` / `clip-path` ancestor with horizontal edge clamping (`left-0` vs `right-0`).
- **Why / Gate**: Mechanically enforced by `no-permanent-clip-path-forwards` and `no-clipped-floating-overlay` in `scripts/garden-guards.mjs` (`pnpm check`).

### [2026-11-27] Production Closure, Fail-Closed Vault, Transactional Ledger, Point-in-Time Integrity & L2 Mechanical Guards (Waves I–M, G1–G10)

- **Mistake**:
  1. Unset production secrets (`KANON_CREDENTIALS_MASTER_KEY`, `CRON_SECRET`, `KANON_SEC_USER_AGENT`) silently fell back to a hardcoded dev encryption key and returned 503 on cron ticks; 2FA client sent `op` while server expected `action`, and `begin` reset active 2FA without a code.
  2. Ledger mutations parsed `Number()` without Zod finite-positive checks or DB `CHECK` constraints and updated cash outside a transaction (`NaN` poisoned zero-leverage gates); IC approvals trusted client `orgId` without `thesisId` binding, maker-checker, or state machine.
  3. SEC sync wrote `${FY}-12-31` and latest accession across all years, partial security upserts wiped CIK/ADR/currency, historical P/E band had look-ahead bias and mixed split-adjusted prices with unadjusted EPS, Monte Carlo compared undiscounted year-N value to today's price, and valuation UI substituted invented `50B/5B` fallbacks.
  4. Core engines (Beneish/Altman/Piotroski/DuPont, WACC, `getFactsAsOf`, `detectFactRestatements`, `hybridSearchChunks`, `scanFilingRedFlags`, `enqueueJob`, `evaluateAlertRules`, `addOrgMember`) were exported in `index.ts` so `knip` passed despite having zero production callers.
- **Correct Pattern**:
  1. Fail closed in production when `KANON_CREDENTIALS_MASTER_KEY` is absent; use HKDF v2 envelopes with AAD (`purpose:userId:provider`), atomic TOTP replay guards, local `uqr` QR SVG, and one-time recovery codes.
  2. Validate all API mutations with `@kanon/core` Zod schemas, enforce DB `CHECK` constraints + `runInTransaction` + `FOR UPDATE` on ledger/IC mutations, hash-chain `audit_log` with `BEFORE TRUNCATE` protection, and protect immutable forecasts from re-resolution/backdating/deletion.
  3. Store per-fact PIT SEC records with true `periodEnd`/`filedAt`/`accession`, protect security master fields on partial upserts, compute PIT split-adjusted P/E bands (`filedAt <= barDate`), discount Monte Carlo to PV, and wire every core engine into production routes and UI with zero invented fallbacks.
- **Why / Gate**: Mechanically enforced by L2 Guards **G1–G6** in `scripts/wave-guards.mjs` (`pnpm check`), **G7** (`/api/health` `secretsConfigured` check in `scripts/verify-api-contracts.mjs`), **G8** (DB trigger/CHECK negative SQL tests in `workflows.test.ts` & `enterprise.test.ts`), **G9** (seeded PIT look-ahead property test in `warehouse.test.ts`), and **G10** (Playwright DOM truncation matrix in `scripts/verify-ui-truncation.mjs` + `.github/workflows/visual-regression.yml`).

### [2026-11-27] Post-Wave N Security, Queue Resilience, Data Honesty, Real RLS & AST L2 Guards (Waves O / P / Q)

- **Mistake**:
  1. **Misleading RBAC Symbol & Missing Write/Delete Capability Checks**: `assertThesisOwnership` was widened to a read-only check while keeping its ownership name; `discipline`, `reviews`, `steps`, `agent/apply`, and `copilot` routes/repositories let org `viewer`/`compliance` roles mutate thesis positions, cost basis, and hypothesis verdicts. IC approval read `row.orgId` instead of live `theses.orgId`, enabling personal-to-org handover bypasses and self-approval.
  2. **Non-Consensual Org Membership & Cross-Tenant Restricted List**: `POST /api/orgs` added any phone immediately without consent, leaked registration status (`404` vs `201`) with no rate limit, and applied org restricted lists globally to victims' personal accounts.
  3. **Unbatched Job Queue Starvation & Lease Poisoning**: Daily cron lacked `maxDuration`, claimed 12 jobs at once while writing daily bars and SEC facts 1 row per query, starving `evaluate_alerts` at the back of the queue and burning retries on claimed-but-unrun jobs.
  4. **Silent Data Fabrication**: Missing `POLYGON_API_KEY` left split-adjusted prices paired with unadjusted EPS (`pe_band_breach` false alarms); Forensics synthesized missing balance sheet lines (`Assets`, `CurrentLiabilities`, `RetainedEarnings` wrong sign); Step 4 EV/FCF could write `$0` scenarios with 4 uncaught defaults; Step 3 manual SEC sync never returned refreshed `restatements`.
  5. **Paper Guards & No-Op RLS**: Regex L2 guards (`G3`/`G4`/`G6`) counted self-definitions, misspelled `thesesTable`, and never checked roles; RLS migration `0022` lacked `FORCE ROW LEVEL SECURITY` and allowed unset session vars through; SQL-only unique indexes drifted from `schema*.ts`.
- **Correct Pattern**:
  1. **Unified Capability Matrix**: Replace `assertThesisOwnership` (permanently banned by AST Guard **G8**) with explicit `getThesisAccess` / `assertThesisAccess` / `requireThesisAccess(..., "read" | "comment" | "write" | "delete" | "decide")` (enforced on every thesis/AI/export route by AST Guard **G7**), render read-only canvas lock for viewers, validate live `theses.orgId` + research-only snapshot hash (`STALE_SNAPSHOT` 409) + partial unique `in_review` index on IC approvals.
  2. **Invitation Consent & Scoped Compliance**: Require `org_invitations` acceptance (`accepted_at IS NOT NULL`) with uniform `202` anti-enumeration and rate limiting; scope restricted lists strictly to org-linked accounts (`account.orgId`) with canonical ticker (`BRK.B`/`BRK-B`) + CIK matching; protect last org owner (`409`).
  3. **Resilient Queue**: Set `maxDuration = 60`, claim 1 job at a time (`priority ASC`), guarantee a 15s `evaluate_alerts` phase + heartbeat (`health` degrades if stale > 26h), batch bar/fact upserts in 500-row chunks, fetch incremental `1mo` bars when coverage >= 240, and run idempotent `after()` on-demand sync with per-user pending quota (50).
  4. **Honest Financial Data**: Pull Yahoo `events=split|div` + Polygon splits, compute TTM EPS with a `split_unverified` gate and honest `null` current P/E; extract real US-GAAP/IFRS/DEI balance sheet tags with zero synthesis, 1% accounting-identity gate, and SIC 6000–6999 exclusion; return `null` from invalid Valuation Driver inputs with zero fabricated defaults; return refreshed `restatements` & `warehouseSynced` from `POST /api/sec/[ticker]`.
  5. **Real Defense-in-Depth & AST Guards**: Upgrade `scripts/wave-guards.mjs` to TypeScript AST (**G1–G8**) backed by 17 adversarial bypass fixtures (`scripts/wave-guards.test.mjs` wired into `pnpm check`); enforce `FORCE ROW LEVEL SECURITY` + read/write split policies (`0024`/`0025`) verified under `NOBYPASSRLS`; enforce `pg_indexes` + `pg_class` RLS DDL parity in `repository.test.ts`; add edge-triggered alerts, token-hash-only RFC 5545 calendar feeds, envelope key rotation (`packages/core/scripts/rotate-envelopes.mjs`), and 5 Swiss Editorial UX cuts.
- **Why / Gate**: Mechanically enforced by `pnpm check` (`wave-guards.test.mjs` 17 adversarial fixtures + AST G1–G8 + Biome + tsc + depcruise + knip), `rbac-matrix.test.ts`, `wave-p-q-guards.test.ts`, `forensics-wave-p.test.ts`, `repository.test.ts` (column/index/RLS parity), and `pnpm test:api`.

### [2026-11-27] Wave W0 Security, Multi-Basis PIT Integrity, Price-Bar Rebasing & Zero-Fabrication Valuation Guards (Q5-1..Q5-12, G6+ & G13)

- **Mistake**:
  1. **Org Membership Upsert & Stale Inviter Takeover**: `update_role` called an upsert (`addOrgMember`) that inserted arbitrary known `userId`s directly with `accepted_at = now()`, bypassing invitation consent; invitations remained valid even after the inviter was removed or demoted.
  2. **Ungrouped Multi-Basis Financial Facts & Un-Rebased Incremental Price Bars**: `detectFactRestatements` grouped solely by `period_end`, misclassifying stock-split EPS recasts (e.g., NVDA 10:1) and 3M vs 9M Q3 pairs as restatements; incremental `1mo` price bar syncs never re-checked overlap basis or persisted dividends, leaving 10× cliffs on splits and understated total return.
  3. **Alert Starvation & Forced Completion**: `evaluate_alerts` ran at priority 10 before daily data syncs (reading stale previous-day data), scanned full bar history per rule, and marked the job `done` even after timeouts or exceptions.
  4. **Fabricated Valuation Object/Ternary Defaults & Unthrottled SEC Sync**: SOTP & Linked Operating cards still fabricated segment/margin/CAGR/PE defaults inside object literals and ternaries (evading G6), percentile markers rendered at 50% when `null`, thesis creation `after()` syncs lacked rate limits / `AbortSignal` / distributed SEC token bucket, non-SEC tickers (`0700.HK`) degraded `/api/health` for days, SEC snapshots committed ahead of PIT warehouse writes, and `agent/apply` lacked `theses FOR UPDATE` locking + targeted `jsonb_set` + G7 coverage.
- **Correct Pattern**:
  1. Replace `addOrgMember` with strict `updateOrgMemberRole` (`UPDATE ... WHERE accepted_at IS NOT NULL`); add `org_invitations.revoked_at/revoked_by` (`0026`), revoke inviter's pending invites atomically on removal/demotion, re-verify inviter `org.manage_members` on acceptance, and add `revoke_invite` with `org.revoke_invite` audit logging.
  2. Group restatements by `(periodEnd, periodStart, duration)` with split normalization (`kind: "restatement" | "split_recast"`); verify overlap basis (`> 0.1%` drift, source change, or new split/dividend) on incremental bar syncs to trigger full `5y` replacement, persist `dividend` corporate actions, and run Sunday full rebase.
  3. Drain non-alert sync jobs first (`excludeKinds: ["evaluate_alerts"]`), then run cursor-paginated `evaluateAlertRules` in the final 15s phase using `getLatestPriceBar` (`ORDER BY bar_date DESC LIMIT 1`) and real failure backoff.
  4. Eliminate all fabricated defaults in SOTP / Linked Operating / Band cards (`null` + empty state + disabled apply), enforce **G6+** (object/ternary valuation literals) & **G13** (SEC URLs strictly via `fetchSecWithRetry` + distributed 8 req/s token bucket) in `scripts/wave-guards-rs.mjs`, commit PIT facts + filings + SEC snapshot atomically in one transaction, skip `not_sec_registrant` tickers cleanly (`securities.sec_status`), lock `theses FOR UPDATE` + `jsonb_set` + nullable draft catalysts in `agent/apply` (G7 exemption removed), and backfill opening cash as `opening_balance` `deposit` transactions (`0026`).
- **Why / Gate**: Mechanically enforced by `scripts/wave-guards-rs.mjs` + `scripts/wave-guards-rs.test.mjs` (**G6+** & **G13** wired into `pnpm design:check`), `wave-w0-remediation.test.ts`, `edgar-w0.test.ts`, `repository.test.ts`, and `pnpm test:api`.

### [2026-11-27] Wave W1 End-to-End RLS Phase A/B, Split-Command Policies, PgBouncer-Safe Migrations & AST L2 Guards (G7+, G9–G12)

- **Mistake**:
  1. **Unscoped DB Handles & Network Inside DB Transactions**: Routes and SSR pages called `getKanonDb()` directly without `withTenantContext` / `withSystemContext`, leaving tenant RLS dependent on fail-open defaults; LLM/SEC routes held DB transactions across external network streams, and cross-tenant invite/8-K/redflag notifications ran inside a single user's transaction.
  2. **Session-Level Advisory Locks & Fail-Open Local Tests**: Runtime startup migrations used `pg_advisory_lock` (unsafe under Neon PgBouncer transaction pooling) and ran DDL inside app connections; `verify-api-contracts.mjs` ran as Postgres superuser (`BYPASSRLS`), masking RLS violations until production.
  3. **Coarse RLS & Regex/Name-Only Capability Checks**: Migration `0024` used coarse `ALL` policies without command-level RBAC splits (`theses` DELETE vs UPDATE, `research_notes`/`thesis_comments` author-only mutations), `schema*.ts` lacked `.enableRLS()` / `pgPolicy(...)` reflection, and G7 did not verify HTTP-method-to-capability literal matching.
- **Correct Pattern**:
  1. **Single DB Context Gateway & 3-Phase Routes**: Centralize `getKanonDb`/`withTenantContext`/`withSystemContext` strictly inside `apps/web/src/app/api/_lib/db-context.ts` (`withUserDb` / `withSystemDb`, enforced by **G9** & **G12**), migrate all 42 DB routes + 2 SSR pages, split LLM/SSE routes into read-tx → network → write-tx (enforced by **G10**), dispatch cross-tenant 8-K/filing-redflag alerts via queued `withSystemDb("alert_fanout", ...)` jobs (Q5-14), and deliver org invite inbox notices in a separate `withUserDb(invitee)` tx.
  2. **Transactional Migration Lock & Forced Local RLS**: Switch to `pg_advisory_xact_lock`, support `KANON_RUNTIME_MIGRATIONS=off` (`MigrationsPendingError` → `/api/health` 503 with 0 DDL, Q5-9) + direct-URL `pnpm db:migrate` (`DATABASE_URL_MIGRATE`, rejecting `-pooler`), and enable `KANON_RLS_ENFORCE_LOCAL=1` (`kanon_app_local NOBYPASSRLS` + `audit_log` UPDATE/DELETE revoke) in `scripts/verify-api-contracts.mjs` and `rls-fail-closed.test.ts`.
  3. **Migration `0027` + Reflection Parity + G7+**: Deploy 6 SQL helper functions (`kanon_rls_*`, `kanon_thesis_*`) + 48 command-split RLS policies across 21 tenant tables with matching Drizzle `.enableRLS()` / `pgPolicy` definitions verified 1:1 against `pg_class`/`pg_policies`/`pg_proc` (**G11** in `repository.test.ts`), and upgrade **G7+** to verify AST `CallExpression` capability literals per HTTP method.
- **Why / Gate**: Mechanically enforced by **G7+** (`scripts/wave-guards.mjs` + 21 fixtures), **G9 / G10 / G12** (`scripts/wave-guards-rs.mjs` + adversarial tests), **G11** (`packages/core/src/db/repository.test.ts`), `rls-fail-closed.test.ts` (8 fail-closed scenarios + Q5-9), and `pnpm test:api` running under `KANON_RLS_ENFORCE_LOCAL=1`.

### [2026-11-27] Waves W2–W5: Fail-Closed RLS (`0028`), Playwright Golden E2E, Wave R Research Depth & Wave S Real Performance/Risk/Attribution (G14–G19)

- **Mistake**:
  1. **Cascading Deletes Colliding With Immutability Triggers**: Adding `REFERENCES theses(id) ON DELETE CASCADE` on `decision_snapshots` and `hypothesis_status_events` alongside `BEFORE UPDATE OR DELETE` immutability triggers caused `DELETE /api/theses/[id]` to cascade into the trigger and fail with HTTP 500.
  2. **Opening Cash Dated at Today Blocking Historical Backfills**: Assigning `tradeDate = todayIsoUtc()` to `opening_balance` seeds without priority sorting caused chronological full-path replay (`CASH_PATH_NEGATIVE`) to reject legitimate historical buys recorded after account creation, while tail overdrafts and backdated path overdrafts shared a single error code.
  3. **XBRL Linkbase Labels, Adjusted-Close Double-Counting & Flaky E2E Waits**: Parsing only raw XBRL axis member names missed `_lab.xml` `<loc>`→`<labelArc>`→`<label>` human labels; using `.adjClose` in portfolio NAV/risk double-counted splits and cash dividends alongside corporate actions; arbitrary `waitForTimeout`/`networkidle` waits made browser E2E brittle.
- **Correct Pattern**:
  1. **Non-Cascading Immutable Audit/Decision Tables (`0033`)**: Keep `decision_snapshots` and `hypothesis_status_events` free of `ON DELETE CASCADE` (preserving anti-survivorship-bias decision records even if a thesis is deleted), protect both via `BEFORE UPDATE OR DELETE` triggers + `FORCE ROW LEVEL SECURITY` (`kanon_rls_uid()` / `kanon_thesis_readable()`), pair every `hypothesesTable` mutation with `appendHypothesisStatusEvent` (**G14**), and ban `UPDATE/DELETE` on immutable tables (**G15**).
  2. **Deterministic Split-Aware Replay & Unadjusted-Close-Only Analytics**: Sort `opening_balance` seeds before dated transactions in `replayLedgerTransactions`, distinguish `INSUFFICIENT_CASH` (tail overdraft) from `CASH_PATH_NEGATIVE` (mid-path backdated overdraft), compute S1 NAV/TWR/Modified Dietz/SPY-TR, S2 Ledoit-Wolf Constant-Correlation covariance/Jacobi Meucci ENB/Mantegna clusters (`<= 35%`), and S3 PIT Beta (`barDate < openDate`) strictly from unadjusted `.close` + `corporate_actions` (**G16**).
  3. **Grounded Research Intelligence & Deterministic E2E**: Ship 10-K/10-Q section Redline (`0029`), XBRL dimensional segment SOTP (`0030`), HITL guidance credibility ledger (`0031`), Postgres GIN bilingual FTS (`0032`) + strict claim/quote verifier (**G17/G18**) guarded by 28-case `pnpm eval`, and 10-chapter Playwright Golden E2E under `KANON_RLS_ENFORCE_LOCAL=1` with zero `waitForTimeout`/`networkidle` (**G19**).
- **Why / Gate**: Mechanically enforced by **G14–G19** (`scripts/wave-guards-rs.mjs` + `scripts/wave-guards-rs.test.mjs`), 28-case `pnpm eval`, `performance.test.ts` + `risk.test.ts` + `attribution.test.ts` + `decisions-store.test.ts`, 49-route `pnpm test:api`, and 10-chapter `pnpm test:e2e`.

### [2026-11-28] Wave U Data Integrity, Multi-Currency FX, 8-K Press Guidance, Observability & Stage 6a RLS (G20–G31)

- **Mistake**:
  1. **健康检查不可证伪（从未运行即健康）**：`getCronHealth` 在 `lastTickAt === null` 时仍返回 `healthy`，心跳写在最后一步导致任意作业超时 60s 时心跳被跳过；`0 22 * * 1-5` 调度叠加 26 小时阈值造成每个周末误报且周日全量重基永远不触发；生产连接角色是否具备 `BYPASSRLS` 也无在线自检。
  2. **测试夹具比真实上游更干净（只有定期报告、价格无追溯口径）**：`prune_chunks` 将 Form 4 / 8-K 与 10-Q 混在同一组排名只留 4 份，在高频 Form 4 标的（如 NVDA）上直接删除 10-Q 正文分块；Yahoo 与 Polygon 的 `close` 均为按拆股追溯调整价，但净值计算叠加 `shares *= splitRatio` 造成拆股前持仓 −90% 虚假回撤；离线 `pnpm eval` 只打分人工写死答案、夜间评测被硬编码离线。
  3. **首写者锁死主数据**：`upsertFiling` 在 `ON CONFLICT DO NOTHING` 下被不含 `primary_doc_url` 的先到写入锁死，后续完整同步无法补齐文档链接；同样地，错误或未复核的指引兑现一旦写入便永不重算。
  4. **同一事实的口径维度缺失（申报财年 ≠ 事实期间、作业 id 缺 section）**：`resolve_guidance` 用 SEC `companyfacts` 的申报财年 `fy` 匹配指引，同一份 10-K 的比较期也共享该 `fy`，可能把上年实绩误判为今年结果；`build_redline` 作业 id 缺少 `section` 维度导致 `risk_factors` 与 `mda` 互相撞车；SOTP 混入季度分部、入库绕过 EBIT 勾稽闸门，且非美元金额在 UI 硬拼 `$`；S3 归因用 `0033` 倒填当前状态造成前视偏差、删档后 RLS 隐藏假设事件、样本不足直接代换 `β = 1`；S2 风险读取研究卡手填权重而非账本持仓。
- **Correct Pattern**:
  1. **可证伪健康探针与预算感知 Cron**：心跳拆分为 `recordTickStarted` + `recordTickCompleted`，状态显式区分 `ok | pending_first_run | stale | never_ran | overrun`（**G20**），每日 `0 22 * * *` 调度 + 逐作业 `AbortSignal` 剩余时间门控；`/api/health` 暴露真实 `db.bypassRls`、`db.rlsFailClosed`（**G28** + `deploy/rls-verify.sql`）与 `errors24h`。
  2. **真实上游语义对齐与真实检索评测**：`prune_chunks` 仅对定期报告按年报 3 / 季报 6 分桶保留、独立保留最近 8 份 8-K/6-K 并永久保护被 Redline / 指引 / 候选引用的申报（**G24**）；`split-basis.ts` 统一按 `split_adjusted` 价格口径与 `cumSplitFactor` 折算，彻底消除 `shares *=`（**G23**）；新增 PGlite GIN FTS 真实召回单测与在线 `eval:live` 路径；所有 `after()` 收敛至唯一 `scheduleJobOnce` 闸门（**G25**）。
  3. **幂等补齐与受控重算**：`upsertFiling` 在冲突时 `COALESCE` 补齐 `primary_doc_url`；指引兑现增加 `pit/2` 期间边界绑定与冻结窗口，重算受版本与状态机保护。
  4. **显式维度与财务口径严格化**：指引兑现按 `periodEnd` + 精确期间长度匹配（**G22**），Redline 作业 id 纳入 `section`（**G21**），SOTP 仅接受年度分部且强制校验 `profitReconciled` 并通过 `formatMoney` 显式展示币种（**G29**），S2 严格按个人账本持仓加权并修正 Ledoit-Wolf `ρ`，S3 缺失 PIT β 返回 `null`、标记 `historical_backfill` 排除前视偏差并在 `0034` 放行快照持有者读取已删档案的 `hypothesis_status_events`（**G26**）；同步落地 U1 多币种账本与 ECB FX 归因（`0035`）、8-K Ex-99.1 新闻稿指引候选（`0036`）、数据源许可标注与禁止跨商静默回落 Yahoo、U2 免登录 `/sample/[slug]`（**G31**）、U3 `X-Request-Id` 贯穿与 `app_error_events` + Stage 6a 四表 RLS（`0037`）+ `/thesis/[id]/present` 全屏只读演示。
- **Why / Gate**: Mechanically enforced by **G20–G31** (`scripts/wave-guards-u.mjs` + `scripts/wave-guards-u.test.mjs`, upgraded `G14+` in `scripts/wave-guards-rs.mjs`, `public-sample-no-db` in `.dependency-cruiser.cjs`), zero-allowlist **G30** (`entry-export-prod-callers`), 33-table RLS parity in `repository.test.ts` + `rls-fail-closed.test.ts`, 50-route `pnpm test:api`, and 10-chapter `pnpm test:e2e`.

### [2026-11-28] Wave V Production RLS Posture, Currency Root Cause, Real-Upstream 8-K Guidance, Full Stage 6b RLS & Self-Verifying Codebase Map (G32–G42)

- **Mistake**:
  1. **完成定义的线上条件未被执行**：Wave U DoD 要求生产 `db.bypassRls = false`，但部署后 `/api/health` 持续 `degraded` + `bypassRls: true`，无人告警；仓库也没有可执行的 NOBYPASSRLS 角色脚本，RLS 在生产形同虚设。
  2. **夹具比真实上游更干净（第二次，已升级为 L2 守卫）**：ECB 拉取写死 `lastNObservations=15`，历史持仓永远 `fx_stale`；8-K 定位器按文件名猜测（NVDA 为 `q3fy27pr.htm`），排除规则误删 `press`/`fiscal`；要点句里的 “outlook” 覆盖期间上下文；`GAAP and non-GAAP … respectively` 被并成一个更宽的 non-GAAP 区间——真实 NVDA 新闻稿 0 条候选，而单测全绿且把错误区间写成了断言。
  3. **规范化抹掉语义维度**：`normalizeCanonicalTicker` 把 `0700.HK` 改为 `0700-HK`，之后才推断币种 → 港股成交被记为 USD × 1；`0034` 后缀正则与 `0035` 回填同样看不到 `-HK`，错误被静默固化。
  4. **手写排除清单 = 静默丢作业**：内联 fan-out 与告警阶段按 “排除列表” 认领作业，新增的 `sync_fx_rates` / `extract_press_guidance` 不在列表中，会被认领、不执行、直接标记完成；遥测写入与作业失败同事务，遥测出错即回滚失败记录并中断 Tick。
  5. **同一账本三套口径 & 手写目录地图易漂移**：风险路由手写重放输入、丢弃币种与汇率，跨币种组合风险权重静默错误；列表契约丢弃 `baseCurrency` / `ledgerInconsistent`，前端永远按 USD 渲染；记账界面不传 `thesisId`，决策快照从不生成；大型 Monorepo 缺少自动校验的拓扑索引，新会话 AI 需反复扫目录。
- **Correct Pattern**:
  1. **可执行、可巡检的生产姿态**：`deploy/rls-provision-app-role.sql` + 条件授权迁移 `0038`；`health-watch.yml` 每小时断言 `status = healthy`、`db.bypassRls = false`（**G32**）。
  2. **真实上游样本即夹具**：ECB `startPeriod` 区间回填 + 事务外 `ensureFxCoverage` + `fxGaps`（**G35**）；EX-99.1 按 `-index.html` 的 Type 列定位、期间上下文只由 “outlook + 期间” 行设置、实体完整解码、GAAP/non-GAAP 拆分，以真实 NVDA 新闻稿为黄金夹具（**G36**），`0040` 版本化与撤回，采纳强制同证券（**G37**）。
  3. **先推断后规范化**：币种从用户原始代码推断；数字交易所代码接受 `-` 形式；`0039` 重新标记受影响账户，经所有者确认（`confirm_legacy_currency`）后才解除；同币种汇率必须为 1、券商汇率偏离 ECB 超 3% 需确认；捏造回落（`: 1`、`: "USD"`）由 **G34** 禁止。
  4. **白名单认领与观测隔离**：`claimDueJobs({ onlyKinds })` 只认领能执行的作业；失败先落库、遥测另起事务并吞错（**G39**）；health 暴露 `freshness.staleTickers` / `superseded48h`（**G38**），让被 supersede 掩盖的饥饿可证伪；`/api/market/bootstrap` 包裹上游异常确保 `X-Request-Id` 恒存在。
  5. **单一来源、全量 40/40 表 RLS 与自校验代码库地图**：`loadPortfolioAnalyticsContext` + `toReplayTxInput` 供性能 / 风险 / 归因共用（**G33**），风险权重按 ECB 交叉汇率计价并移入 `math/risk`；汇率贡献用 Carino 链接与 TWR 精确可加；Stage 6b 全量收口（`0041` + `0043`）通过 `kanon_org_role` / `kanon_audit_chain_tail` / `kanon_create_organization` / `kanon_accept_invitation` / `kanon_ticker_restricted` 定义者函数实现 40/40 表零待定覆盖（**G40**）；托管 AI 按用户日额度限流（`0042` `key_source`，**G41**）；`pnpm map:update` 自动生成 `docs/CODEBASE_MAP.md` 并由 **G42** 在 `pnpm check` 逐字节防漂移。
- **Why / Gate**: Mechanically enforced by **G32–G34, G39, G41–G42** (`scripts/wave-guards-v.mjs` + `scripts/wave-guards-v.test.mjs`) and Vitest suites **G35** (`ledger-currency.test.ts`), **G36** (`press-guidance.test.ts`, real SEC fixtures), **G37** (`guidance-candidates.test.ts`), **G38** (`queue-freshness.test.ts`), **G40** (`stage6b-rls.test.ts`, enforced RLS), plus 40/40-table RLS parity in `repository.test.ts`.

### Wave W0-A · 手录财报原币与用户快照（#001）

- 已折算年报曾被当成原币再次编辑，四个研究或同业入口绕过了个人覆盖。手录现在持久化原币，旧版非 USD 行须重新核对；G43 在用户研究 API 拦截全局快照调用。浏览器往返与双租户 API 契约分别校验金额和证据来源。

### Wave W0-A2 · Reverse-DCF 缺失 EPS（#005）

- 投委会问答与工具均曾用现价除以 22 补造 EPS。缺少正值 EPS 时保留安全边际和买点；G44 在 AI 与 core 源码中拦截该除法。

### Wave W0-B · 在线评测与 Agent 计量（#005–#007）

- 在线命令曾只运行离线断言，Agent 也曾在入账时遗漏 Token。G45 检查 live 分支调用 `askResearchIc`、Agent 入账显式传入 `usage`；SDK 双阶段测试覆盖综合成功及输出校验失败。

- **G46 · 判断完整性**：调查员生成的摘要曾可自证数字，IC 快照遗漏情景概率与驱动输入，MCP 季度草稿默认改写假设。`pnpm check` 用 AST 守住原始证据边界、估值字段和显式状态更新，并以负例验证。

### [2026-12-04] Wave W1+W2 Integration: Evidence Grounding, Frozen Live-Model XLSX, Deadlock-Free Earnings Delta, Cross-Currency Rebalance & Bounded Schema/Migration Splits

- **Mistake**:
  1. **LLM-Invented Tool Series & SEC-Base Override Leakage (W1-A)**: `evaluate_kpi_rule` treated LLM-supplied `customSeries` as factual findings and `run_valuation_what_if` allowed `overrides` to alter SEC base financials; tagged PDFs with inline `<< ... >>` dicts and incrementally-updated PDFs risked skipped text or unbounded object scans.
  2. **Live-Model Currency Drift, Historical Export Drift & Concurrent Version Collisions (W1-B)**: Passing non-USD reporting currency into USD-normalized SEC annuals skewed model outputs; exporting historical `?versionId=` used live thesis prices instead of frozen snapshot inputs; `window.location.assign` silently failed on download errors; unlocked `max(version_num) + 1` raced under concurrent saves; Excel EBIT margin fade lacked `MIN(1, ...)` clamping.
  3. **Cross-Currency Rebalance Missing FX Supplement, Non-Canonical MCP Idempotency & Inflated Risk Status (W2)**: Rebalance preview omitted `-10d` FX lookback history for newly added foreign-currency tickers; `submit_versioned_proposal` compared uncanonicalized JSON keys; `computeMultiCurrencyRiskSplit` stamped `status: "ready"` when shrunk covariance returned `null`; reversed buy rows leaked into active ticker FX resolution; IBKR upload lacked a pre-read 2 MB cap.
  4. **Merge-Induced Directory & File Cap Overflow**: Landing migrations `0044`–`0046` inside `migrations/v4/` exceeded the 12-file directory cap (`13`), and combining W1-C + W2 columns pushed `schema-workflows.ts` to 251 lines (`> 250`).
- **Correct Pattern**:
  1. Keep `customSeries` trace-only (`factual = !customSeries`), omit SEC-base keys from `scenarioOverrides` at the Zod boundary, normalize `1Q2025` quarters, skip balanced inline PDF dicts, bound incremental PDF object/stream decoding, and refresh Step 3 notes/snapshots after intake adoption.
  2. Enforce `currency: "USD"` on USD-normalized SEC annuals (storing `reportingCurrency` as metadata), freeze historical snapshot inputs for `?versionId=` `.xlsx` exports with `MIN(1, ...)` margin clamping, download via `kanonDownloadFile` (`Blob` + `X-Content-Type-Options: nosniff` + error toast), lock `theses FOR UPDATE` before minting `version_num`, and reject spoofed `formulaVersion` / `serverRecomputed` payloads.
  3. Enforce `pg_advisory_xact_lock` + `FOR UPDATE` + canonical SHA-256 request digests + immutable `signHistory` on `earnings_deltas` (`0045`, zero leakage of private `forecasts` into org-shared snapshots); load missing rebalance tickers and `-10d` FX history via `loadRebalanceMarketAndFxSupplement`; canonicalize MCP proposal payloads via `canonicalizeJson`; derive aggregate risk status from actual ready blocks and filter reversed trades via `filterActiveReplayTxs`.
  4. Place Wave W1+W2 migrations (`0044`–`0046`) in `packages/core/src/db/migrations/v5/` (`KANON_V5_MIGRATIONS`) and keep `earningsDeltasTable` in `schema-decisions.ts` so every directory stays `<= 12` files and every module stays `<= 250` lines.
- **Why / Gate**: Mechanically enforced by `pnpm check` (G1–G46, `universal-max-directory-files`, `max-file-lines`, `knip`), 44/44-table RLS parity in `repository.test.ts`, expanded Vitest suites (`intake.test.ts`, `autonomous-ic.test.ts`, `xlsx-model-workbook.test.ts`, `live-model-engine.test.ts`, `earnings-delta.test.ts`, `analytics-context-store.test.ts`, `mcp-proposals-store.test.ts`, `fx-risk-split.test.ts`, `rebalance-preview.test.ts`), 54-route + 12-tool MCP v3 `pnpm test:api`, and 12-spec `pnpm test:e2e`.

### [2026-12-06] Wave W3 Full-Stack Hardening, Full RLS Closure (49 Tables), RAG/Performance & Delivery Cleanup (G47–G51)

- **Mistake**:
  1. **输入边界与实体解码缺陷**：IBKR Flex 导入缺少 `1e12` / 行数上限与非法 XML 控制字符/代理对过滤，XLSX 导出先 HTML/XML 转义再中和公式前导符导致 `\n`/`|` 等载荷绕过，PDF CMap/操作符与 `intake` 候选提取使用回溯正则且无流式请求体逐块字节上限，`changeUserPassword` 未轮换会话，`proxy/host` 与 IP 提取可受不可信 `X-Forwarded-*` 欺骗，`GET /api/mcp` 缺失限流且通知请求返回非 `202`。
  2. **系统控制面 RLS 与 Cron 调度空洞**：`users` / `organizations` / `jobs` / `login_lockouts` / `rate_limit_buckets` 仍未开启 RLS，关键查询缺复合/部分索引，Postgres 连接池缺 `statement_timeout`/`lock_timeout` 与 `max_lifetime`，`/api/internal/jobs/tick` 在未领到 `alert_fanout` 时空等且预算计算忽略前期耗时。
  3. **SSR N+1、过时默认模型与依赖错置**：`GLOSSARY_CACHE` 以事务 `WeakMap<KanonDb>` 为键导致每次请求失效，`/thesis/[id]` 重复读取与 N+1 chunks/restatement/inbox 写入拖慢渲染，多条 AI/SEC 路由未声明 `maxDuration = 60` 且未串联 `AbortSignal`；`zod` 错放进 `apps/web` `devDependencies`，`global-error.tsx` 缺少 CSS，`playwright.config.ts` 未剥离 `GEMINI_API_KEY`，`ci.yml` 未跑 `pnpm eval`，`earnings-poll.yml` 缺密匙静默 `exit 0`。
- **Correct Pattern**:
  1. 严格收紧 IBKR / XLSX（先清洗再中和公式前缀后 XML 转义）/ PDF 线性扫描与 `readRequestTextBounded` 流式上限、`changeUserPassword` 会话全清并重签、MCP `202` 通知与结构化工具错误、`KANON_TRUST_PROXY` 开关。
  2. 通过 `0047` + `0048` 闭环全部 **49 张敏感与租户表**（`kanon_find_user_by_phone` / `kanon_has_pending_invite` / `kanon_guard_users_role_update`）、补齐 17 条热点索引、限制连接超时及分批维护清理，修复 Tick 动态预算与告警分页。
  3. 导出全部 10 条长路由 `maxDuration = 60`（**G47**），升级默认模型目录与 `AbortSignal.any` + `maxRetries: 1`，消除 `WeakMap<KanonDb>`（**G49**）与 `/thesis/[id]` `React.cache` 重复查询，修复依赖/CI/E2E 清单漂移（**G50**），并通过 `wave-guards-w3` 与 `G47–G51` 形成机器拦截。
- **Why / Gate**: Mechanically enforced by **G47–G51** (`scripts/wave-guards-w3.mjs` + `scripts/wave-guards-w3.test.mjs` + CI workflows), 49-table fail-closed RLS parity in `repository.test.ts` + `rls-fail-closed.test.ts`, Vitest suites, `pnpm eval`, `pnpm build`, `pnpm test:api`, and `pnpm test:e2e`.

### [2026-12-06] WP1 · 邀请制注册（`0049` · 50 表 RLS）

- **Mistake**: `POST /api/auth/register` 对任何人开放，与「自用 + 邀请制试用」策略不符；开关若默认放开，漏配环境变量即等于公开注册。
- **Correct Pattern**: `KANON_SIGNUP_MODE` 仅在显式 `open` 时放开，其余一律按 `invite` 处理（fail-closed）；`signup_invites` 只存 SHA-256 哈希、只允许系统上下文读写；邀请码在 `registerUser` 创建账号的同一事务内以单条条件 `UPDATE … WHERE used_count < max_uses` 原子扣减，失败（含重复手机号）整体回滚、不消耗次数。
- **Why / Gate**: `signup-invites.test.ts`（过期/作废/用尽/并发单次/回滚/租户不可见）、`repository.test.ts` 50 表 RLS 反射，`pnpm test:api`（无码 403 `INVITE_REQUIRED`、并发单次码仅一人 201）与 `pnpm test:e2e`（邀请链接预填 +「仅限邀请」态）。

### [2026-12-06] WP2 · 摩擦日志（`0050` · 51 表 RLS）

- **Mistake**: 使用摩擦只能靠记忆或聊天记录回溯，缺少路由、标的、步骤与构建号，分诊时无法复现；`invite:create` 与新导出脚本各自复制一份开库逻辑，PGlite 目录被测试服务器占用时 CLI 无法读库。
- **Correct Pattern**: 「记一笔」只收正文，上下文由客户端自动采集；`feedback_notes` 用户自有 RLS（`user_id = kanon_rls_uid()`），正文在路由层按 UTF-8 字节限 4 KB（413）并在库内 `octet_length` CHECK 兜底；导出只在 `withSystemContext("feedback_export")` 下读取。运维 CLI 共用 `db/cli/open-cli-db.ts`；`test:api` 以进程组方式停服后再跑导出，保证 PGlite 单进程独占。
- **Why / Gate**: `feedback-notes.test.ts`（他人不可读/不可改/不可冒名写入、4 KB 与状态 CHECK、按路由分组导出）、`repository.test.ts` 51 表 RLS 反射、`pnpm test:api`（401 / CSRF 403 / 413 / 严格体 400 / 按用户 429 / 停服后 `feedback:export` 断言分组与上下文）与 `pnpm test:e2e` `11-friction-note.spec.ts`（快捷键与命令面板两条入口）。

### [2026-12-06] WP3 · 纪律提醒扩展与不可修改决策记录（`0051` · 52 表 RLS · 56 路由）

- **Mistake**: 纪律只停留在 Step 4 阶梯卡片、Step 2 KPI 条带与仓位编辑器里，触发后没人提醒、也不留痕；事后无法统计「忽略纪律」的结果。若照搬旧规则的单一 `inside/breach` 状态，一条覆盖全部标的的规则会让多个标的互相覆盖状态，同一天也可能反复推送。
- **Correct Pattern**: 四类规则（`irr_ladder_entry` / `kpi_falsified` / `position_limit_breach` / `review_overdue`）的判定全部是 `math/discipline` 纯函数，复用 `calculateHurdleLadder`、`evaluateHypothesisKpi` 与 `computeLedgerPortfolioWeights`（缺汇率返回 null，不估算）；规则可绑定单一标的或以 `thesis_id NULL` 覆盖全部在研标的，`last_state` 存按标的的 `{key, day}`，`applyDailyGate` 保证同规则同标的每日至多一次（被拦下的事件保留旧 key，次日补发），并由 `inbox_items` 去重索引 `alert:<rule>:<thesis>:<day>` 兜底；文案只陈述事实。`discipline_decisions` 只有 SELECT / INSERT 策略（租户与系统上下文的 UPDATE/DELETE 均为 0 行），并复用 `kanon_prevent_immutable_mutation()` 触发器拒绝任何角色（含属主 / BYPASSRLS）的 UPDATE / DELETE / TRUNCATE；`(user_id, inbox_item_id)` 唯一，重复决策返回 409。`alert_rules.kind` 是无 CHECK 的 TEXT 列，新增类型无需迁移。
- **Why / Gate**: `discipline.test.ts`（四类规则各自触发 / 边沿 / 不估算 + 每日闸门，文案过滤买卖措辞）、`discipline-tick.test.ts`（经 `evaluateAlertRules` 的 tick 集成：四类各触发一次，同日与次日不重复）、`discipline-decisions.test.ts`（忽略必须有理由的合同与 CHECK、跨租户 404 / 冒名插入失败、租户与系统上下文改删 0 行、属主改删清空被触发器拒绝）、`repository.test.ts` 52 表 RLS 反射、`pnpm test:api`（启用四类规则后 tick 200、CSRF 403 / 无理由 400 / 严格体 400 / 跨租户 404 / 重复 409 / 非纪律提醒 422 / 已执行回填预填）与 `pnpm test:e2e` `12-discipline-decision.spec.ts`。

### [2026-12-06] WP4 · 演示套件（`pnpm demo:seed` · 15 组 e2e）

- **Mistake**: 演示依赖临场手工造数，五步画布、文档核验、备忘录与预测账本在新账号上全是空态；若用手写 JSON 冒充 IC Agent 输出，演示的就不是产品本身。另外两处陷阱：`evaluateAlertRules` 的 `triggeredCount` 按规则计数（一条全局规则命中两个标的只记 1），以及 `@kanon/core` 含参数属性，`--experimental-strip-types` 无法加载。
- **Correct Pattern**: 播种复用产品自身路径：`provisionStarterWorkspaceForUser` 接受档案列表、台账走 `recordPortfolioTransaction`、复盘走 `createQuarterlyReview`、预测只建未来到期的开放预测；IC Agent、备忘录、反向质询由 `streamResearchAgent` / `runThesisCopilot` 的 `localOnly` 本地确定性引擎生成，文档核验走真实 `extractVerifiableDocumentIntake`。纪律规则评估通过 `evaluateAlertRules({ userId })` 只作用于演示账号，绝不触碰其他租户；提醒数以收件箱实际条目计。CLI 位于 `@kanon/ai`，用 `--experimental-transform-types`，共享 core 的 `openCliDb`。
- **Why / Gate**: `seed-demo.test.ts`（强制 RLS 的内存库：成员可登录、重复手机号拒绝、三份 5/5、每份 IC / 备忘录 / 反向质询均为 `grounded-local` 且无降级原因（环境中放置托管密钥）、文档候选 / 纪要 / 复盘 / 开放预测、零杠杆持仓、提醒数 = 收件箱条目且无买卖措辞、他人租户不可见）与 `pnpm test:e2e` `13-demo-walkthrough.spec.ts`（配置在启动前对 e2e 库运行 `demo:seed --json`，按演示脚本走完主线并断言无空态）。

### [2026-12-07] WP5 · 策略法证实验室（`0052` · 53 表 RLS · 58 路由 · G52）

- **Mistake**: 三处陷阱。① API 合同夹具用的 `LABFX` 恰好是 Yahoo 真实代码，「无行情」探针（2015 窗口）每次都触发实时同步，覆盖了夹具（`'yahoo' !== 'fixture'`）。② 零波动参数变体的 Sharpe 为 `null`，被静默丢弃后试验次数少计（20 → 18），DSR 的 N 被低估。③ 单一随机种子下纯噪声策略族的 PBO 可低至 0.14，用单次结果断言「噪声 PBO 偏高」会随机失败。
- **Correct Pattern**: 回测只在仓库缺失、覆盖不足 240 根或最新 bar 超过 7 天时才同步，否则只读 `price_bars_daily`，绝不合成价格；夹具序列截止当天。每个跑过的参数组合都计为一次试验，无法定义 Sharpe 时记 0，`experimentTrials` 按实验组累计。噪声 PBO 用 12 个种子的均值判定（≈0.46），技能型策略族 < 0.05。杠杆、融资、保证金与做空在配置 schema 中不存在，2× 仅作为只读镜像。
- **Why / Gate**: G52 `checkG52BacktestConfigNoLeverage`（扫描 `backtest-config-contracts.ts` 的 AST 键与字面量，附负样本 `wave-guards-lab.test.mjs`）；`honesty.test.ts`（DSR 复现 Bailey & López de Prado 算例、噪声 / 技能 PBO、无前视）；`backtest.test.ts`（定投手算、拆股不变性、分红再投、随机权重零杠杆、schema 拒绝杠杆字段）；`backtest-runs.test.ts`（强制 RLS：PIT 快照、试验累计、跨租户不可见）；`verify-lab-contracts.mjs`（400 / 422 / 201 / 404 合同）；e2e `14-strategy-lab.spec.ts`。

### [2026-12-07] 新用户走查 · 模板预置不得冒充已完成研究

- **Mistake**: 本机以新用户身份走完「注册 → 建档 → 五步 → IC」，建档后立即显示进度 2/5、MU 安全边际 -102%、「通过初筛」徽章。根因：建档模板的假设带有满格的佐证文字，起始估值用「TTM EPS × 1.38 × 倍数」造出一条增长故事，因此第 2、4 步在用户未动一笔时就判定完成；Step 1 页头只要没有排除项就写「通过初筛」。零杠杆与仓位上限两个开关默认已开，签字等于橡皮图章。三情景完全相等时，5×5 矩阵的 PE 步长（0.01 对 1 位小数取整）塌缩为同一值，触发 React 重复 key。
- **Correct Pattern**: 模板只提供脚手架，不提供结论：起始估值三情景都按现价与最近年报 EPS 定价（0% 边际，估值步骤保持未完成）；起始假设的佐证为空，第 2 步在用户写下佐证前保持未完成；页头在没有任何「通过」判定时显示「待评估」；纪律开关默认关闭，先写离场条件再逐项确认；SEC 全大写公司名优先取报价源的显示名。矩阵步长取 `10 ** -小数位`。
- **Why / Gate**: `thesis-starters.test.ts`（三情景等价、边际 < 0.5%、无 EPS 回落 20×、起始佐证为空）；`sensitivity-matrix.test.ts`（bear = base = bull 时坐标轴严格递增）；e2e `06-forecasts-discipline.spec.ts` 先写离场条件并逐项打开两个开关再签字。

### [2026-12-13] 估值赔率与实时行情必须同源 · 守卫不得扫描测试产物

- **Mistake**: ① 驾驶舱卡片、画布顶栏与 IC Agent 按档案参考价（演示种子 MU $108）计算上行空间与赔率，同屏却显示实时价 $756.75，出现「目标价低于现价仍显示 3.72× 赔率」，IC 结论也建立在过期价格上。② 设计门禁递归扫描 `apps/web/playwright-report/` 里的第三方 CSS，e2e 跑过一次后 `pnpm check` 必然失败；三份守卫脚本各自维护一份忽略目录表。③ 三条 AI 路由对用量计量各写一套：一处失败即丢弃已生成结果（500），一处吞错只写 stderr。④ 数字解析把「62.5 亿美元 ($6.25 billion)」中的译注括号读成负数，提示词推荐的写法反而触发降级；碎股累加误差让整仓卖出被判为做空。
- **Correct Pattern**: 展示与 AI 上下文一律经 `repriceValuationSummary(summary, livePrice)`（`packages/core/src/math/valuation-scenarios.ts`）按最新价重算，参考价只在第 4 步工作台作为可编辑输入；演示页标注为「参考价」。忽略目录只在 `garden-guards.mjs` 的 `IGNORED_DIRS` 定义一次并包含 `playwright-report` / `test-results`。AI 用量统一走 `meterAiUsage`（独立事务、失败记结构化错误日志、不影响结果），G45 检查 agent 路由显式传入 `usage`。括号前紧邻金额时视为译注；持仓剩余量用相对容差 1e-12。
- **Why / Gate**: `valuation-scenarios.test.ts`（现价高于全部目标时赔率归零、无效价格原样返回）；`verification.test.ts`（译注括号、括号年份、财年与季度绑定）；`performance.test.ts`（88 笔 0.1 股整仓卖出）；G45 改为检查 `meterAiUsage` 并更新 `wave-guards-w.test.mjs` 负样本。

### [2026-12-13] 台账已知限制清零 · 拆股口径以行情为准 · 托管额度先预占后计量

- **Mistake**: ① Polygon 拆股接口会返回已公告、尚未生效的拆股；拆股记录入库后，`normalizeTransactionsToSplitBasis` 立即把股数乘以拆股比例，而库内收盘价在重新拉取前仍是拆股前口径，净值、风险权重与决策片段被高估约 N 倍。② 同日排序固定「先卖后买」，此前没有持仓时，当天先买后卖会被判为做空拒绝，决策片段也无法闭合。③ 托管 AI 每日额度先计数、调用结束后才写用量，并发请求都能通过检查，额度会被超出。
- **Correct Pattern**: 拆股只有在 ex-date 已到且行情已有 ex-date 当日或之后的收盘价时才参与股数折算（`splitsReflectedInBars`，行情加载器与 `buildPortfolioPerformanceSeries` 都会调用，重复调用结果不变）；在此之前股数与价格都停留在拆股前口径。若台账在 ex-date 之后已有该标的买卖（交易本身是拆股后口径），拆股照常生效，但 ex-date 之后不再沿用旧收盘价：净值序列按成本估值并标记 `rebase_pending`（`staleCloseCutoffs`），风险权重剔除旧收盘价并列入缺价标的。不在本地把旧收盘价除以拆股比例：ex-date 当天开盘前拉取的数据可能已是调整后价格，再除一次就会低估。同日卖出仍优先消耗既有持仓，只有既有持仓（按拆股折算）不足且当天有同标的买入时，才把该笔卖出延后到当日买入之后（`sortReplayTxs`），真正的做空仍被拒绝。`checkHostedAiQuota` 在同一事务内加 `pg_advisory_xact_lock(hashtext('hosted_ai_quota:'+userId))`，计数后写入一条 `hosted-reserved` 预占行；`recordAiUsage` 用 `FOR UPDATE SKIP LOCKED` 认领预占行改写为实际用量；本地引擎零 token 时释放预占；请求异常留下的预占 15 分钟后不再计数，下一次预占时清除；月度统计不计预占行。
- **Why / Gate**: `ledger-known-limits.test.ts`（无持仓同日先买后卖、既有持仓不足时先补仓、既有持仓足够时仍先卖旧仓、拆股折算后的覆盖判断、真实做空仍拒绝、决策片段闭合；未生效或行情未反映的拆股不放大净值与风险权重，ex-date 后有行情即生效，窗口期内的拆股后卖出按成本估值并标记待重基）；`ai-quota.test.ts`（8 个并发预占在上限 3 时只放行 3 个、预占被计量认领不重复计数、释放后可再预占、15 分钟前的预占不再计数）。

### [2026-12-12] 使用计数 · 公共包瘦身实测否决 · 文档计数去重（`0053` · 54 表 RLS · 59 路由）

- **Mistake**: ① 只记录客户端错误，不知道哪些功能有人在用，「下线低使用功能」无从判断。② 按性能基线第 3 条把全部 `motion.*` 换成 `m.*`，并在根部挂 `LazyMotion` 异步加载 `domMax`（项目有 17 处 `layoutId`，只能用 `domMax`）；`pnpm perf` 实测首屏 JS 多数路由 +5 KB，`/thesis/[id]/present` 从 194 KB 涨到 278 KB，因为根部加载让原本不用动画的页面也拉取了动画功能包。③ AGENTS.md 与代码库地图标签里手写的路由数、表数、迁移编号每次加表都要人工同步；一条守卫的报错信息指向 AGENTS.md 里不存在的章节。
- **Correct Pattern**: `usage_counters`（用户 × UTC 日 × view/action × 名称，原地累加，用户私有 RLS）只存次数；客户端 `trackUsage` 合并后用 `keepalive` 批量上报，命令面板经 `withCommandUsage` 自动计数，公开页（登录、注册、样本）不计，收到 401/403 后本会话停报；服务端 `normalizeUsageName` 重新模板化，路由 ID 与动作 ID 一律折叠为 `[id]`。LazyMotion 改动整体撤回：性能改动以 `pnpm perf` 实测为准，没有收益就不合入。客户端不换 `zod/mini`：契约与服务端共用，拆成两套的成本远高于 33 KB。会漂移的计数只保留在自动生成的 `CODEBASE_MAP.md` 与产品文档中，AGENTS.md 改为「Change Recipes」，并新增 `pnpm verify` 一条命令跑完整门禁。
- **Why / Gate**: `usage-counters.test.ts`（模板化、跨租户不可见不可冒名、CHECK 约束、窗口汇总）；`verify-feedback-contracts.mjs`（401 / 403 / 400 / 202 与导出段落）；`repository.test.ts` 54/54；`pnpm perf` 对比 `docs/PERF_BASELINE.md`。

### [2026-12-14] 来源与期间错配 · 估值求解边界

- **原因**：将不同工具结果拼成同一证据池，可能使错误引用通过；跨期累计值直接相减可能构造错误单季值。固定增速区间未包住根时，反向 DCF 曾返回区间上界。
- **L2 回归**：`autonomous-ic.test.ts` 对照错引、模拟情景与重复提案；`xbrl-period-selection.test.ts` 验证修订与期间；`valuation-advanced.test.ts` 和 `dcf.test.ts` 覆盖区间外增速与零超额收益。`agent-stream.spec.ts` 覆盖分片和终态。

- **L2 首屏回归**：嵌套视图重复播放入场动画会将服务端正文初始透明度置零。`13-demo-walkthrough.spec.ts` 阻断应用脚本，检查估值情景首屏可见性；切换时仍保留动效。

### [2026-12-14] 同一标的跨视图价格不一致 · 负安全边际难读

- **原因**：研究总览卡片用实时价重算赔率，而赔率矩阵、高赔率筛选、侧栏赔率、买点计数与速览仍读存档参考价（MU 卡片 0.00×、表格 3.72×）。估值页把可编辑参考价标成「现价」，与顶栏实时价并列。价格远高于中性目标时显示「安全边际 −323%」，与卡片上的「−76%」并存，读者无法判断。
- **做法**：驾驶舱经 `usePricedTheses` 用 `repriceWithQuotes` 统一重算一次，所有视图、筛选、计数与速览共用结果；保存与校准仍读存档 `thesis.currentPrice`。估值页一律称「参考价」，实时价偏离超过 0.25% 时提供一键采用。负安全边际改由 `describeValuationGap` 显示为「溢价」。价格越过乐观或悲观目标时由 `detectScenarioBreach` 提示重审假设。
- **L2 回归**：`valuation-scenarios.test.ts`（`repriceWithQuotes` 仅重算有报价的标的且保持引用不变，越界判定与文案）；`analytics.test.ts`（溢价与安全边际互斥表达）。

### [2026-12-14] 快照结论无时间锚 · 缺失业绩显示为零 · 判定与财报矛盾无提示

- **原因**：反向质询与 IC 审计是生成时的快照，界面没有生成日期或当时价格，价格大幅变化后仍呈现旧赔率（MU 3.72× 对现价 0.00×）。账本无日频行情时按成本估值，却显示「TWR +0.00% · 最大回撤 +0.00%」。FCF 转化率不论高低都标绿，四格指标没有期间。商业质量四道门槛可以在 10-K 显示毛利率为负、FCF 转化率 1.2% 时被判为「通过」，且没有任何提示。
- **做法**：反向质询标注生成日期；IC 简报写入 `priceBasis`（运行时重定价后的价格），现价偏离 ≥10% 时提示可能过时。成本估值时 TWR 与回撤显示「—」并说明原因，回撤不再带正号。FCF 转化率按阈值着色，指标标注财年区间。`detectBusinessFilterConflicts` 在判定与 10-K 记录冲突时列出具体数字，不替用户改判定。
- **L2 回归**：`business-filter-evidence.test.ts`（毛利率为负与 FCF 转化率不足触发，判定已谨慎或证据支持时不触发，不足两年不判断）。

### [2026-12-14] MCP 上下文与界面价格不一致

- **原因**：界面已按实时价重算赔率，但 `/api/mcp/context`、`list_portfolio_theses`、`get_thesis_dossier` 及对应资源仍读存档参考价。外部 Agent 读到 MU 赔率 3.72×，同时界面显示 0.00×。
- **做法**：报价解析抽成 `_live-quotes.ts`，供行情接口与 MCP 共用（缓存优先，失败时回退为参考价）。MCP 价格敏感的调用先在事务外取报价，再用 `repriceValuationSummary` 重算组合分析与隐含预期。每个标的同时输出 `currentPrice`、`referencePrice`、`basis`（live/reference）与 `quoteAsOf`。`thesis` 原样保留，以与 `snapshotHash` 对应。
- **L2 回归**：`valuation-scenarios.test.ts`（`resolvePriceBasis` 有报价取实时价并标注时间，无报价回退参考价）。
