# KANON Codebase Map (Auto-Generated · Enforced by G42)

> **Single source of truth for instant AI & human navigation.** Generated deterministically by `pnpm map:update` (`scripts/generate-codebase-map.mjs`) and checked byte-for-byte in `pnpm check` (G42). Do not hand-edit.

## 1. Workspace Packages & Public Exports

| Package | Entrypoints | Boundary Rule |
| :--- | :--- | :--- |
| `@kanon/ui` | `.` · `./theme` · `./charts` · `./tokens.css` | Pure UI primitives; zero `@kanon/core` / `@kanon/ai` / `apps/web` imports |
| `@kanon/core` | `.` (contracts/math/schemas/export) · `./db` (Drizzle/repos) · `./testing` | Zero React/Next/AI imports; `./db` allowed only in `apps/web/src/app/**` |
| `@kanon/ai` | `.` (SEC EDGAR, market adapters, retrieval, IC agent, copilot) | Server-only runtime; client slices may use `import type` only |
| `@kanon/web` | `apps/web/src/{app,shared,features}` | Acyclic vertical slices; sibling features import only `index.ts` / `public-*.ts` |

## 2. Web Pages (`apps/web/src/app/**/page.tsx`)

| Route | File |
| :--- | :--- |
| `/login` | `apps/web/src/app/(auth)/login/page.tsx` |
| `/register` | `apps/web/src/app/(auth)/register/page.tsx` |
| `/connected` | `apps/web/src/app/connected/page.tsx` |
| `/lab` | `apps/web/src/app/lab/page.tsx` |
| `/` | `apps/web/src/app/page.tsx` |
| `/sample/[slug]` | `apps/web/src/app/sample/[slug]/page.tsx` |
| `/thesis/[id]` | `apps/web/src/app/thesis/[id]/page.tsx` |
| `/thesis/[id]/present` | `apps/web/src/app/thesis/[id]/present/page.tsx` |

## 3. Frontend Feature Slices (`apps/web/src/features/*`)

| Feature Slice | Public Entrypoints | Subdirectories |
| :--- | :--- | :--- |
| `ai-settings` | `index.ts`, `public-mcp.ts` | `components/`, `lib/` |
| `auth` | `index.ts`, `public-account-menu.ts` | `components/`, `lib/` |
| `cockpit` | `index.ts` | `components/`, `data/`, `lib/` |
| `feedback` | `index.ts` | `components/`, `data/`, `lib/` |
| `glossary` | `index.ts` | `components/`, `data/` |
| `journal` | `index.ts` | `components/`, `lib/` |
| `portfolio` | `index.ts`, `public-sheets.ts` | `components/`, `lib/` |
| `research-steps` | `index.ts`, `public-step2.ts`, `public-step3.ts` | `components/`, `lib/` |
| `strategy-lab` | `index.ts` | `components/`, `lib/` |
| `thesis` | `index.ts` | `components/`, `data/`, `hooks/`, `lib/` |
| `thesis-present` | `index.ts` | — |
| `valuation` | `index.ts` | `components/`, `lib/` |

## 4. Shared Client Primitives (`apps/web/src/shared/*`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `components` | `apps/web/src/shared/components/` | `alert-bell-toggle`, `back-to-cockpit`, `commands/shortcut-sheet`, `commands/workspace-commands`, `company/company-identity`, `company/company-mark`, `company/price-details`, `company/quote-session-badge`, `company/ticker-tag`, `decimal-input`, `diagnosis-dimension-cell`, `diagnosis-marks`, `diagnosis-state`, `financial/comparison-format`, `financial/comparison-table`, `financial/period-comparison`, `odds-tone`, `recovery-panel`, `step-header`, `theme-orb-button`, `usage-beacon`, `valuation-signals` |
| `hooks` | `apps/web/src/shared/hooks/` | `use-autosave-scheduler`, `use-dirty-guard`, `use-draft-state`, `use-has-opened`, `use-on-unmount`, `use-quote-refetch-triggers`, `use-save-reconnect`, `use-thesis-step-draft`, `use-usage-flush`, `use-warm-chunks` |
| `lib` | `apps/web/src/shared/lib/` | `account/account-local-data`, `account/recent-commands`, `account/safe-redirect`, `account/session-expiry`, `autosave/autosave-engine`, `autosave/autosave-refs`, `autosave/sign-out`, `client-provider-storage`, `cockpit-return`, `company/known-companies`, `draft-storage`, `fetch-market-quotes`, `format-age`, `input-values`, `kanon-fetch`, `kanon-stream`, `network/abort-signals`, `network/poll-until-settled`, `network/save-failure`, `report-client-error`, `reveal-below-fold`, `shortcuts`, `usage-tracker` |

## 5. API Route Surface (`apps/web/src/app/api/**/route.ts`)

Total: **62** API route handlers (`apps/web/src/app/api/**/route.ts`, shared helpers in `apps/web/src/app/api/_lib/`).

| Domain | Endpoints & Methods |
| :--- | :--- |
| `account` | `/api/account/plan` (GET) |
| `ai` | `/api/ai/agent/apply` (POST) · `/api/ai/agent/ask` (POST) · `/api/ai/agent` (GET, POST, DELETE) · `/api/ai/copilot` (POST) |
| `auth` | `/api/auth/ai-credentials` (GET, POST, DELETE) · `/api/auth/login` (POST) · `/api/auth/logout` (POST) · `/api/auth/me` (GET) · `/api/auth/password` (POST) · `/api/auth/profile` (PATCH) · `/api/auth/register` (POST) · `/api/auth/sessions` (GET, DELETE) · `/api/auth/tokens` (GET, POST, DELETE) · `/api/auth/totp` (GET, POST, DELETE) |
| `calendar` | `/api/calendar/[token]` (GET) |
| `export` | `/api/export/portfolio` (GET) · `/api/export/thesis/[id]` (GET) |
| `feedback` | `/api/feedback` (POST) |
| `health` | `/api/health` (GET) |
| `import` | `/api/import/thesis` (POST) |
| `inbox` | `/api/inbox/decisions` (POST) · `/api/inbox` (GET, POST, PATCH) |
| `internal` | `/api/internal/jobs/tick` (GET, POST) |
| `lab` | `/api/lab/backtests/[id]` (GET) · `/api/lab/backtests` (GET, POST) |
| `market` | `/api/market/benchmarks` (GET) · `/api/market/bootstrap` (GET) · `/api/market/provider-test` (POST) · `/api/market/quotes` (GET) · `/api/market/refresh-prices` (POST) |
| `mcp` | `/api/mcp/connections` (GET, POST, PATCH, DELETE) · `/api/mcp/context` (GET) · `/api/mcp/oauth/callback` (GET) · `/api/mcp` (GET, POST) |
| `orgs` | `/api/orgs` (GET, POST) |
| `portfolio` | `/api/portfolio/attribution` (GET) · `/api/portfolio/calibration` (GET) · `/api/portfolio/import-ibkr` (POST) · `/api/portfolio/ledger` (GET, POST) · `/api/portfolio/performance` (GET) · `/api/portfolio/rebalance` (POST) · `/api/portfolio/risk` (GET) |
| `sec` | `/api/sec/[ticker]/filing` (GET) · `/api/sec/[ticker]/redline` (GET) · `/api/sec/[ticker]` (GET, POST, PUT) · `/api/sec/[ticker]/segments` (GET, POST) |
| `telemetry` | `/api/telemetry/client-errors` (POST) · `/api/telemetry/usage` (POST) |
| `theses` | `/api/theses/[id]/discipline` (POST) · `/api/theses/[id]/earnings-delta` (GET, POST) · `/api/theses/[id]/forecasts` (GET, POST, PATCH) · `/api/theses/[id]/guidance` (GET, POST, PATCH) · `/api/theses/[id]/ic` (GET, POST, PATCH) · `/api/theses/[id]/intake` (GET, POST) · `/api/theses/[id]/model-versions` (GET, POST) · `/api/theses/[id]/notes` (GET, POST, PATCH, DELETE) · `/api/theses/[id]/peers` (GET, POST, DELETE) · `/api/theses/[id]/reviews` (GET, POST) · `/api/theses/[id]/revisions` (GET) · `/api/theses/[id]` (GET, PATCH, DELETE) · `/api/theses` (GET, POST) |

## 6. Database Schema & RLS Matrix (`packages/core/src/db/`)

Total: **66** Drizzle `pgTable` tables (**54** RLS-protected), **59** expand-only migrations (latest: `0059-review-target-nullable`).

| Schema File | Tables (`[RLS]` = `enableRLS()`) |
| :--- | :--- |
| `packages/core/src/db/schema-decisions.ts` | `decision_snapshots` [RLS], `hypothesis_status_events` [RLS], `earnings_deltas` [RLS], `discipline_decisions` [RLS] |
| `packages/core/src/db/schema-enterprise.ts` | `mcp_proposals` [RLS], `organizations` [RLS], `memberships` [RLS], `org_invitations` [RLS], `ic_approvals` [RLS], `thesis_comments` [RLS], `audit_log` [RLS], `restricted_list` [RLS] |
| `packages/core/src/db/schema-extensions.ts` | `glossary_terms`, `users` [RLS], `sessions` [RLS], `api_tokens` [RLS], `market_quotes_cache`, `rate_limit_buckets` [RLS], `sec_filing_documents_cache`, `user_sec_overrides` [RLS], `user_totp_factors` [RLS], `login_lockouts` [RLS], `signup_invites` [RLS], `sec_filings_cache` |
| `packages/core/src/db/schema-intel.ts` | `filing_redlines` [RLS], `segment_reports` [RLS], `segment_lines` [RLS], `guidance_candidates` [RLS], `guidance_commitments` [RLS] |
| `packages/core/src/db/schema-platform.ts` | `ai_usage` [RLS], `user_ai_credentials` [RLS], `app_error_events` [RLS], `intake_documents` [RLS], `intake_candidates` [RLS], `feedback_notes` [RLS], `usage_counters` [RLS], `backtest_runs` [RLS] |
| `packages/core/src/db/schema-warehouse.ts` | `securities`, `fx_rates_daily`, `price_bars_daily`, `corporate_actions`, `filings`, `financial_facts`, `filing_chunks`, `thesis_peers` [RLS], `estimates_snapshots`, `model_versions` [RLS] |
| `packages/core/src/db/schema-workflows.ts` | `alert_rules` [RLS], `inbox_items` [RLS], `forecasts` [RLS], `calendar_tokens` [RLS], `portfolio_accounts` [RLS], `transactions` [RLS], `lots` [RLS], `jobs` [RLS] |
| `packages/core/src/db/schema.ts` | `theses` [RLS], `hypotheses` [RLS], `cross_checks` [RLS], `valuation_scenarios` [RLS], `discipline_entries` [RLS], `research_notes` [RLS], `copilot_outputs` [RLS], `thesis_revisions` [RLS], `quarterly_reviews` [RLS], `agent_runs` [RLS], `thesis_catalysts` [RLS] |

## 7. Data Repositories (`packages/core/src/db/repositories/`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `(root)` | `packages/core/src/db/repositories/` | `archive-importer`, `auth-crypto`, `auth-store`, `copilot-store`, `discipline-mutations`, `review-and-agent-store`, `revision-queries`, `starter-workspace`, `thesis-canvas-bootstrap`, `thesis-mutations`, `thesis-queries`, `thesis-step-writers` |
| `account` | `packages/core/src/db/repositories/account/` | `api-tokens-store`, `profile-and-sessions` |
| `agent` | `packages/core/src/db/repositories/agent/` | `agent-apply-store`, `hypothesis-targets`, `mcp-connections-store`, `proposal-fields` |
| `billing` | `packages/core/src/db/repositories/billing/` | `subscriptions-store` |
| `demo` | `packages/core/src/db/repositories/demo/` | `demo-workspace` |
| `discipline` | `packages/core/src/db/repositories/discipline/` | `discipline-alert-eval`, `discipline-decisions-store`, `discipline-tick-context` |
| `enterprise` | `packages/core/src/db/repositories/enterprise/` | `audit-and-restricted-store`, `ic-and-compliance-store`, `ic-snapshot-hash`, `mcp-proposals-store`, `org-invitations-store`, `organizations-and-rls-store`, `thesis-comments-store` |
| `intel` | `packages/core/src/db/repositories/intel/` | `guidance-candidates-store`, `guidance-drafts-store`, `guidance-resolver`, `guidance-store`, `intake-adopt-helpers`, `intake-store`, `redline-store`, `segment-store` |
| `lab` | `packages/core/src/db/repositories/lab/` | `backtest-market-loader`, `backtest-runs-store` |
| `library` | `packages/core/src/db/repositories/library/` | `research-notes-store` |
| `market` | `packages/core/src/db/repositories/market/` | `quote-cache-store` |
| `ops` | `packages/core/src/db/repositories/ops/` | `feedback-notes-store`, `maintenance-prune`, `queue-freshness`, `usage-counters-store` |
| `portfolio` | `packages/core/src/db/repositories/portfolio/` | `analytics-context-store`, `decision-snapshot-store`, `fx-coverage-store`, `fx-rates-reader`, `hypothesis-events-store`, `journal-store`, `ledger-replay-store`, `performance-inputs-store` |
| `sec` | `packages/core/src/db/repositories/sec/` | `filing-docs-cache-store`, `finance-visibility`, `user-sec-overrides-store` |
| `security` | `packages/core/src/db/repositories/security/` | `ai-credentials-and-usage-store`, `ai-usage-ledger-store`, `app-errors-store`, `db-posture`, `login-lockout-store`, `rate-limit-store`, `rls-policies`, `signup-invites-store`, `tenant-context`, `totp-and-lockout-store` |
| `thesis` | `packages/core/src/db/repositories/thesis/` | `archive-extras-restorer`, `inbound-cross-checks`, `price-anchor-writer`, `thesis-access`, `thesis-lookups`, `thesis-starters` |
| `warehouse` | `packages/core/src/db/repositories/warehouse/` | `facts-pit-store`, `facts-pit-types`, `filing-chunks-store`, `filings-store`, `job-queue-helpers`, `jobs-and-peers-store`, `model-versions-store`, `peers-and-estimates-store`, `price-bars-store`, `securities-and-fx-store`, `valuation-bands-store`, `watchlist-enqueue` |
| `workflows` | `packages/core/src/db/repositories/workflows/` | `alert-evaluator-rules`, `alert-evaluator-store`, `alert-form8k-eval`, `calendar-feed-store`, `downstream-signal-store`, `earnings-delta-store`, `earnings-delta/builders`, `earnings-delta/helpers`, `earnings-delta/tx-helpers`, `ibkr-import-store`, `inbox-and-forecasts-store`, `ledger-fifo-helpers`, `ledger-legacy-confirm`, `ledger-reversal-store`, `portfolio-ledger-store` |

## 8. Pure Financial Math (`packages/core/src/math/`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `(root)` | `packages/core/src/math/` | `hurdle-ladder`, `implied-expectations`, `portfolio-analytics`, `portfolio-stress`, `research-readiness`, `scenario-signals`, `sec-analytics`, `sec-forensics`, `sec-forensics-metrics`, `sensitivity-matrix`, `valuation-advanced`, `valuation-scenarios` |
| `accounting` | `packages/core/src/math/accounting/` | `index`, `journal` |
| `attribution` | `packages/core/src/math/attribution/` | `beta-pit`, `decision-matrix`, `episodes`, `index`, `pit-judgment` |
| `backtest` | `packages/core/src/math/backtest/` | `deflated-sharpe`, `engine`, `index`, `lab`, `leverage-mirror`, `metrics`, `pbo`, `sensitivity`, `stats`, `strategies`, `types`, `walk-forward` |
| `calibration` | `packages/core/src/math/calibration/` | `forecast-scoring`, `index`, `performance-attribution` |
| `dcf` | `packages/core/src/math/dcf/` | `equity-bridge`, `fcff-dcf`, `index`, `live-model-engine`, `live-model-sector`, `reverse-dcf-cap`, `sec-model-base`, `wacc` |
| `diagnosis` | `packages/core/src/math/diagnosis/` | `accounting-rules`, `diagnose-portfolio`, `diagnose-thesis`, `diagnosis-dates`, `diagnosis-types`, `discipline-rules`, `evidence-rules`, `hypothesis-coverage`, `index`, `judgement-rules`, `scenario-axis`, `valuation-rules` |
| `discipline` | `packages/core/src/math/discipline/` | `discipline-gate`, `index`, `irr-ladder-entry`, `kpi-falsified`, `position-limit`, `review-overdue` |
| `display` | `packages/core/src/math/display/` | `display-format`, `price-calibration`, `price-history`, `price-prefix`, `scenario-report` |
| `forensics` | `packages/core/src/math/forensics/` | `altman`, `beneish`, `dupont`, `index`, `piotroski` |
| `guidance` | `packages/core/src/math/guidance/` | `credibility`, `fiscal-calendar`, `guidance-outcome`, `index`, `period-binding` |
| `institutional` | `packages/core/src/math/institutional/` | `business-filter-evidence`, `catalyst-radar`, `cognitive-calibration`, `index`, `peer-comps`, `portfolio-calibration`, `thesis-revision-diff`, `weekly-digest` |
| `market-calendar` | `packages/core/src/math/market-calendar/` | `index`, `us-equity-calendar` |
| `models` | `packages/core/src/math/models/` | `ev-owner-fcf`, `factor-clusters`, `hypothesis-evaluator`, `index`, `kpi-expression-parser`, `kpi-templates`, `manual-financials`, `operating-model`, `roic-helpers`, `sotp-model`, `tsr-decomposition`, `valuation-validation` |
| `performance` | `packages/core/src/math/performance/` | `benchmark-tr`, `dividend-audit`, `drawdown`, `fx-attribution`, `ibkr-flex-parser`, `ibkr/flex-report-error`, `ibkr/parse`, `ibkr/rows`, `index`, `ledger-cash`, `ledger-replay`, `nav-helpers`, `nav-series`, `split-basis`, `twr` |
| `periods` | `packages/core/src/math/periods/` | `comparison`, `financial-periods`, `index`, `intake-financials`, `period-label`, `quarterly-changes` |
| `risk` | `packages/core/src/math/risk/` | `aligned-returns`, `concentration`, `constrained-kelly`, `correlation-clusters`, `covariance`, `fx-risk-split`, `index`, `jacobi-eigen`, `ledger-weights`, `rebalance-preview`, `risk-contrib`, `risk-decomposition` |
| `segments` | `packages/core/src/math/segments/` | `index`, `reconcile-segments`, `sotp-import` |
| `simulation` | `packages/core/src/math/simulation/` | `index`, `monte-carlo`, `prng` |
| `sizing` | `packages/core/src/math/sizing/` | `kelly-capped-weight`, `kelly-discrete` |

## 9. Shared Zod Contracts & Schemas (`packages/core/src/{contracts,schemas,export,security}/`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `(root)` | `packages/core/src/contracts/` | `account-contracts`, `ai-contracts`, `api-contracts`, `auth-contracts`, `financial-concepts`, `i18n`, `market-contracts`, `portfolio-contracts`, `provenance`, `sec-filing-contracts`, `workflow-contracts`, `workflow-response-contracts` |
| `agent` | `packages/core/src/contracts/agent/` | `proposals` |
| `analytics` | `packages/core/src/contracts/analytics/` | `attribution-contracts`, `ibkr-contracts`, `index`, `ledger-contracts`, `performance-contracts`, `rebalance-contracts`, `risk-contracts` |
| `discipline` | `packages/core/src/contracts/discipline/` | `discipline-contracts`, `index` |
| `earnings` | `packages/core/src/contracts/earnings/` | `earnings-delta-contracts`, `index` |
| `intel` | `packages/core/src/contracts/intel/` | `guidance-contracts`, `index`, `intake-contracts`, `primitives`, `redline-contracts`, `segment-contracts` |
| `lab` | `packages/core/src/contracts/lab/` | `backtest-config-contracts`, `backtest-contracts`, `index` |
| `model` | `packages/core/src/contracts/model/` | `model-contracts`, `provider-presets` |
| `ops` | `packages/core/src/contracts/ops/` | `api-error`, `feedback-contracts`, `health-contracts`, `index`, `mcp-connection-contracts`, `plan-contracts`, `usage-contracts`, `usage-limits` |

| Sibling Domain | Path | Modules |
| :--- | :--- | :--- |
| `schemas` | `packages/core/src/schemas/` | `research`, `sec-annual`, `thesis`, `v4-extensions`, `v5-institutional`, `v7-research-os` |
| `export` | `packages/core/src/export/` | `formatters-html`, `formatters-sections`, `formatters-valuation`, `formatters`, `xlsx/xlsx-model-workbook`, `xlsx/xlsx-sheet-assumptions`, `xlsx/xlsx-sheet-projection`, `xlsx/xlsx-sheet-scenarios`, `xlsx/xlsx-xml`, `xlsx/xlsx-zip` |
| `security` | `packages/core/src/security/` | `secret-envelope`, `totp` |

## 10. AI, SEC EDGAR, Retrieval & Market Engines (`packages/ai/src/`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `(root)` | `packages/ai/src/` | `index`, `parse-structured`, `research-review` |
| `agent` | `packages/ai/src/agent/` | `ask-ic`, `ask/answer-context`, `ask/ask-context`, `ask/ask-evidence`, `ask/ask-external`, `ask/filing-changes`, `ask/financial-question`, `ask/local-answer-facts`, `ask/research-scope`, `autonomous-ic`, `autonomous/evidence-packets`, `autonomous/ic-synthesis-repair`, `autonomous/stream-synthesis`, `deterministic-tools`, `drift-audit-tool`, `filing-search-tool`, `ic-context-packets`, `market-catalyst-tools`, `proposal-grounding`, `run-research-agent`, `tools/ai-sdk-adapter`, `tools/catalog`, `tools/diagnosis-tool`, `tools/evidence-tools`, `tools/memory-tools`, `tools/model-tools`, `tools/period-comparison`, `tools/pipeline-tools`, `tools/research-tool`, `trace-channel`, `types` |
| `cli` | `packages/ai/src/cli/` | `demo-seed-cli` |
| `copilot` | `packages/ai/src/copilot/` | `draft-starter-hypotheses`, `grounded-fallback`, `run-copilot`, `safe-provider-fetch` |
| `demo` | `packages/ai/src/demo/` | `demo-intake`, `seed-demo` |
| `evals` | `packages/ai/src/evals/` | `agentic-fixtures`, `agentic-runner`, `agentic-scorer`, `agentic-task-schema` |
| `guidance` | `packages/ai/src/guidance/` | `draft-extractor`, `quote-anchor` |
| `intake` | `packages/ai/src/intake/` | `candidate-extractor`, `index`, `intake-patterns`, `intake-rules`, `pdf-cmap`, `pdf-extractor`, `pdf-text-ops`, `row-extractor` |
| `market` | `packages/ai/src/market/` | `bars/chart-series`, `bars/providers`, `consensus-and-peers`, `consensus-client`, `daily-bars`, `finnhub-adapter`, `fmp-adapter`, `fx-ecb`, `peer-catalog`, `polygon-adapter`, `provider-registry`, `quote-client`, `types`, `yahoo-adapter` |
| `mcp` | `packages/ai/src/mcp/` | `external-tools`, `mcp-client`, `mcp-http`, `mcp-oauth` |
| `models` | `packages/ai/src/models/` | `compatible-fetch`, `json-object-middleware`, `provider-error`, `provider-model`, `registry` |
| `retrieval` | `packages/ai/src/retrieval/` | `fin-lexicon`, `hybrid-search`, `query-plan` |
| `schemas` | `packages/ai/src/schemas/` | `copilot`, `red-team` |
| `sec` | `packages/ai/src/sec/` | `annuals/extract-maps`, `edgar-annuals`, `edgar-client`, `edgar-quarterlies`, `filing-reader`, `filing-redline`, `filing-text-parser`, `form4-parser`, `form8k-parser`, `pit/pit-facts-extractor`, `press/exhibit-locator`, `press/index`, `press/press-basis-split`, `press/press-guidance-rules`, `press/press-period-context`, `redline/align`, `redline/classify`, `redline/index`, `redline/lexicon`, `redline/normalize`, `redline/pairing`, `redline/primary-doc`, `redline/section-extractor`, `sec-http`, `segments/filing-index`, `segments/index`, `segments/member-labels`, `segments/segment-extract`, `segments/segment-rules`, `segments/xbrl-instance-scan`, `xbrl-balance-helpers`, `xbrl-helpers`, `xbrl-period-utils` |
| `verification` | `packages/ai/src/verification/` | `amount-guards`, `citation-relevance`, `claim-verifier`, `cn-number-units`, `concepts`, `index`, `period-binding`, `research-output`, `sentence-claims` |

## 11. Design System & UI Components (`packages/ui/src/`)

| Domain / Subdir | Path | Modules |
| :--- | :--- | :--- |
| `(root)` | `packages/ui/src/` | `index`, `theme` |
| `charts` | `packages/ui/src/charts/` | `chart-summaries`, `equity-curve-chart`, `sec-financial-chart` |
| `components` | `packages/ui/src/components/` | `agent/agent-log`, `agent/agent-staves`, `agent/agent-thinking-indicators`, `agent/agent-thinking`, `agent/composer-loader`, `data-display/company-logo`, `data-display/heat-grid`, `data-display/market-session-badge`, `data-display/progress-bar`, `data-display/range-position-bar`, `data-display/readiness-ring`, `data-display/rolling-number`, `data-display/stat-card`, `forms/discipline-switch`, `forms/field`, `forms/input`, `forms/precision-slider`, `forms/search-field`, `forms/segmented-tabs`, `forms/textarea`, `layout/sidebar-theme-switch`, `layout/use-mobile-drawer-a11y`, `layout/use-room-voice`, `layout/use-workbench-collapse`, `layout/workbench-frame`, `layout/workbench-nav`, `layout/workbench-shell`, `overlays/action-menu`, `overlays/command-menu-parts`, `overlays/command-menu`, `overlays/dialog-modal`, `overlays/glossary-popover-card`, `overlays/provenance-popover`, `overlays/scroll-fade`, `overlays/settings-shell`, `overlays/sheet`, `overlays/toaster`, `overlays/tooltip`, `primitives/badge`, `primitives/button-group`, `primitives/button`, `primitives/card`, `primitives/kanon-mark`, `primitives/kbd`, `primitives/spinner`, `primitives/theme-provider` |
| `lib` | `packages/ui/src/lib/` | `cn`, `format-money`, `motion`, `press-origin`, `room-motion`, `use-open-focus` |

## 12. Mechanical Quality Gates & Scripts (`scripts/**/*.mjs`)

| Script | Role / Enforced Guards |
| :--- | :--- |
| `scripts/contracts/account-plan.mjs` | Verification / utility script |
| `scripts/contracts/discipline.mjs` | Discipline rules, decisions and cron tick contracts |
| `scripts/contracts/feedback.mjs` | Friction notes and usage counters contracts, plus `feedback:export` |
| `scripts/contracts/hardened.mjs` | Health, auth, MCP scopes, ledger, telemetry, redline, segments and guidance contracts |
| `scripts/contracts/intake.mjs` | Document intake extraction and adoption contracts |
| `scripts/contracts/lab.mjs` | Strategy Lab backtest contracts (400 / 422 / 201 / 404) |
| `scripts/contracts/live-model.mjs` | Live operating model and frozen XLSX export contracts |
| `scripts/contracts/manual-financials.mjs` | Per-user manual financials isolation contracts |
| `scripts/contracts/mcp-connections.mjs` | Verification / utility script |
| `scripts/contracts/mcp-portfolio.mjs` | MCP v3 tools, downstream signals and portfolio route contracts |
| `scripts/contracts/unset-scenarios.mjs` | Verification / utility script |
| `scripts/contracts/verify-api-contracts.mjs` | `pnpm test:api` entry: route inventory (`KNOWN_ROUTES`), isolated server, fail-closed RLS |
| `scripts/generate-codebase-map.mjs` | G42 — Deterministic generator for `docs/CODEBASE_MAP.md` (`pnpm map:update`) |
| `scripts/guards/api-security.mjs` | AST per-handler CSRF (`verifySameOrigin`) gate on all API mutations |
| `scripts/guards/ast-ui-rules.mjs` | AST UI/React rules (box-in-box, popover-in-p, raw fetch, effect limits) |
| `scripts/guards/check-design-and-limits.mjs` | `pnpm design:check` runner: file/function/nesting limits, tokens, copy and every gate module |
| `scripts/guards/gates-g01-g08.mjs` | G1–G8 — Client fetch/fallback bans, AST capability-to-method RBAC |
| `scripts/guards/gates-g09-g19.mjs` | G6+, G9–G19 — Single DB gateway, no network in DB tx, immutable events, unadjusted close, E2E waits |
| `scripts/guards/gates-g21-g30.mjs` | G21–G30 — Zero fabricated fallbacks, split basis, money currency, entry-export prod callers |
| `scripts/guards/gates-g32-g42.mjs` | G32–G42 — Prod health watch, single-source replay, telemetry isolation, hosted-AI quota, map parity |
| `scripts/guards/gates-g43-g46.mjs` | G43–G46 — User-scoped SEC snapshot reads, no price/22 EPS, live eval and AI usage metering |
| `scripts/guards/gates-g47-g51.mjs` | G47–G51 — Route maxDuration, parser/export safety, CI/runtime parity, full-table RLS |
| `scripts/guards/gates-g52.mjs` | G52 — Strategy Lab config carries no leverage, margin, borrowing or short fields |
| `scripts/guards/gates-ux.mjs` | Verification / utility script |
| `scripts/guards/repo-hygiene.mjs` | Directory density (<=12), expand-only migrations, AGENTS.md link/command parity, CSS and copy hygiene |
| `scripts/improve/backlog-core.mjs` | Verification / utility script |
| `scripts/improve/backlog.mjs` | Verification / utility script |
| `scripts/logos/build-company-logos.mjs` | Verification / utility script |
| `scripts/logos/logo-sources.mjs` | Verification / utility script |
| `scripts/verify-ui-truncation.mjs` | Playwright DOM truncation and overflow check across mobile, tablet and desktop viewports in both themes |
