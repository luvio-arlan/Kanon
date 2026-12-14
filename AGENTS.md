# KANON — Contributor guide

> Start with the user-visible behavior, then follow one request through its feature, route, contract and implementation. Use the generated map for paths, tests for examples and the PRD for intent. Historical postmortems are context, not a backlog.

## 1. Product Identity & Non-Goals

- **KANON（卡农）** — `Conviction, composed.` / `在噪音里，谱出自己的确定性。`
- Desktop-first fundamental value-investing OS for serious individual investors & buy-side teams: 5-step guided research canvas, forensic SEC XBRL verification, multi-role IC Agent & red-teaming, dual-engine valuation + Reverse-DCF + 5×5 sensitivity workbench, zero-leverage discipline & quarterly cognitive review, and portfolio risk controls.
- **Hard Non-Goals**: No live candlestick trading terminal or broker execution, no buy/sell fortune-telling chat, no gamified streaks, no social feed.
- **Docs**: [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) (auto-generated full index · G42) · [docs/GUIDE.md](docs/GUIDE.md) · [docs/PRD.md](docs/PRD.md) · [docs/STRATEGY.md](docs/STRATEGY.md) · [docs/PERF_BASELINE.md](docs/PERF_BASELINE.md) · [docs/demo/](docs/demo/DEMO_SCRIPT.md) · [docs/writing/](docs/writing/PORTFOLIO.md) · [.rules/editorial-craft.md](.rules/editorial-craft.md) · [.rules/postmortems.md](.rules/postmortems.md) · [deploy/README.md](deploy/README.md)

## 2. Architecture & Instant Codebase Router (Enforced by `.dependency-cruiser.cjs` & G42)

```text
apps/web/src/
├── app/          # Thin Server Components & API Route Handlers (ONLY layer allowed to import @kanon/core/db)
├── shared/       # Foundational client primitives (kanonFetch, useThesisStepDraft; zero feature/app/db imports)
└── features/     # Acyclic bounded vertical slices (import sibling slices ONLY via index.ts or public-*.ts)
packages/
├── ui/           # Pure HeroUI v3 + Swiss Editorial Titanium + NumberFlow (zero core/ai/web imports)
├── core/         # Drizzle schema + expand-only migrations + shared Zod contracts + pure math + exporters
└── ai/           # SEC EDGAR XBRL parser + Vercel AI SDK multi-step agent & copilot (server-only runtime)
```

> **Need exact file paths?** Read [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) (1 file, always synced with live repo via `pnpm map:update` / G42).

For a change spanning packages, start with the narrowest regression test. Financial inputs need a period, currency and unit; do not infer missing evidence from zeroes. Keep model output distinct from validated facts and user-approved mutations.

## 3. Single Source of Truth & Operational Conventions

- **Contracts & Math**: Shared API/SSE/AI Zod contracts live in `packages/core/src/contracts/`; all financial formulas live strictly as pure functions in `packages/core/src/math/`.
- **Migrations**: Database changes are strictly **expand-only** inside `packages/core/src/db/migrations/` and automatically checked 1:1 against every Drizzle `pgTable` via dynamic reflection in `repository.test.ts`.
- **Client I/O & Drafts**: All client JSON/SSE calls go through `apps/web/src/shared/lib/kanon-fetch.ts` with Zod validation; all editable canvas steps use the shared draft engine with dirty-guard protection and `⌘S`.
- **Zero Comments** `[no-code-comments]`: intent lives in names, types, tests and `.rules/`; only pragmas and `@kanon-*` guard annotations survive.
- **Aesthetic Craft & Copy Restraint**: Follow [.rules/editorial-craft.md](.rules/editorial-craft.md) strictly — Swiss Editorial minimalism (95% monochrome Light/Dark canvas + Natural Titanium + coral focal accent), **zero ornamental microcopy or UI complexity** (no decorative footers, feature/tech taglines, explanatory subtitles, version labels, or redundant slogans). Every visible word must serve an immediate user action; prefer whitespace, typographic hierarchy, and optically accurate motion.
- **Production Topology**: `https://kanon.hk` (GitHub Pages auto-deployed from `marketing/`) + `https://app.kanon.hk` (Vercel monorepo `apps/web` + Neon Postgres `sin1`). See [deploy/README.md](deploy/README.md) before any deployment or infra change.

## 4. Change Recipes

- **New table**: next migration id = latest in [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) + 1 under `packages/core/src/db/migrations/v5/`, registered in its `index.ts`; mirror the `pgTable` in `schema-*.ts` with `kanonUserOwnedPolicies` / `kanonSystemOnlyPolicy` / `kanonThesisChildPolicies`; bump `rlsCoveredTables` in `repository.test.ts`; add a forced-RLS cross-tenant test beside the store.
- **New API route**: `verifySameOrigin` → `requireWorkspaceContext` → `checkPrincipalRateLimit` → `readValidatedBody(Schema)` → `auth.withDb`; add it to `KNOWN_ROUTES` in `scripts/verify-api-contracts.mjs` with a 401 / 403 / 400 / success assertion.
- **New usage signal**: call `trackUsage("action", "<scope>:<id>")` from `apps/web/src/shared/lib/usage-tracker.ts`; page views and command-palette picks are already counted.
- **Agent sandboxes**: `pnpm build`, `test:api`, `test:e2e`, `perf` and `vercel deploy` bind local ports — run `pnpm exec turbo daemon stop` first and run them outside the sandbox.

## 5. Verification and release

```bash
pnpm check        # Biome + tsc + depcruise + AST/Garden/Docs guards (G1–G52) + knip (zero-skip, zero-ratchet)
pnpm verify       # Full gate chain: check → test → eval → build → test:api → test:e2e (stops at first failure)
pnpm map:update   # Regenerate docs/CODEBASE_MAP.md (byte-for-byte verified by G42 in pnpm check)
pnpm test         # Vitest: financial math goldens, dynamic DDL/RLS parity, zero-leverage & AI/API contracts
pnpm eval         # Adversarial Golden Eval (bilingual FTS + strict claim grounding + refusal)
pnpm eval:live    # Real-model live Golden IC eval (fails fast without API key or on fallback/zero usage; G45)
pnpm build        # Full Turborepo production build
pnpm test:api     # Isolated API + SSR + Auth/MCP/CSRF/RLS contract verification; fails on any uninventoried route
pnpm test:e2e     # Playwright Golden Path under KANON_RLS_ENFORCE_LOCAL=1 fail-closed RLS
pnpm perf         # Opt-in page-load baseline (KANON_PERF_THROTTLE=1 for 4× CPU + 10 Mbps); compare against docs/PERF_BASELINE.md
pnpm dev          # Local Next.js dev server (persistent PGlite when DATABASE_URL unset)
pnpm db:migrate   # Run expand-only migrations via direct DATABASE_URL_MIGRATE (transactional lock; supports --seed)
pnpm db:push      # Push Drizzle schema to an empty external PostgreSQL only (production uses expand-only KANON_MIGRATIONS)
pnpm invite:create --uses 1 --days 14 --note "<备注>"  # Mint a signup invite via DATABASE_URL_MIGRATE (or local KANON_DATA_DIR); prints code + link once
pnpm feedback:export > friction.md                     # Weekly triage: open 记一笔 notes grouped by route + 28-day usage counts (pages, commands)
pnpm demo:seed [--phone 138xxxxxxxx]                    # Demo login + 3 complete dossiers (MU/NVDA/TSM) via DATABASE_URL_MIGRATE or KANON_DATA_DIR; see docs/demo/
```

Before delivery remove temporary artifacts, update affected docs and run `pnpm format`, `pnpm check` and `pnpm verify`. Report failures and skipped checks. A recurring bug needs a regression guard and an entry in [.rules/postmortems.md](.rules/postmortems.md).

For authorized releases, follow [deploy/README.md](deploy/README.md). Verify the commit, production health and the Pages deployment independently. Do not publish local secrets or demo credentials.
