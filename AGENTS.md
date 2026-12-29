# KANON — Contributor guide

KANON（卡农）is a desktop-first fundamental research workspace. Support independent judgment, not trade execution, price predictions, social signals or gamification.

Start with the behavior the user wants. Follow one request from feature to route, contract and implementation. Use the [map](docs/CODEBASE_MAP.md) for paths, [guide](docs/GUIDE.md) for investor workflows, [PRD](docs/PRD.md) for product boundaries and [roadmap](docs/ROADMAP.md) for open work. Examples, strategy and [past incidents](.rules/postmortems.md) are context, not additional instructions or a backlog.

## Where to change what

| Change                                    | Start here                               |
| ----------------------------------------- | ---------------------------------------- |
| Formula, formatter, diagnosis rule        | [packages/core](packages/core/AGENTS.md) |
| Agent tool, retrieval, grounding, evals   | [packages/ai](packages/ai/AGENTS.md)     |
| Token, primitive, motion                  | [packages/ui](packages/ui/AGENTS.md)     |
| Home: score view, review queue, portfolio | `apps/web/src/features/cockpit`          |
| Five-step canvas and Agent panel          | `apps/web/src/features/thesis`           |
| Route, page, server bootstrap             | `apps/web/src/app`                       |
| Website, official film                    | `marketing`, [film](film/README.md)      |

## Boundaries

- `apps/web/src/app` owns server pages and routes; only this web layer imports `@kanon/core/db`. Keep `shared` independent of features, app and DB. Cross-feature imports go through `index.ts` or `public-*.ts`.
- Client JSON/SSE uses `kanonFetch` and shared Zod contracts (`packages/core/src/contracts`). Editable steps use `useThesisStepDraft` with draft protection and ⌘S. Keep `packages/ui` independent of core, AI and web; follow [editorial craft](.rules/editorial-craft.md) for visual work.
- Financial formulas are pure functions in `packages/core/src/math`. Keep period, currency, unit and source attached. Missing is not zero. Distinguish disclosed facts, assumptions, model output and user-approved changes. `packages/ai` runs on the server; respect local-only material.
- One value, one formatter: a number shown in two places goes through one helper (`formatOdds`, `formatMoney`, …), and missing or empty data renders `—` with its reason. Never write `$` by hand: pass `resolveThesisCurrency({ ticker })`. Show which price a number uses and when it was fetched.
- Canvas, journal, valuation and portfolio layouts respond to their container (`@3xl:`), not the viewport: the docked Agent narrows them.
- Files stay ≤ 250 lines, functions ≤ 50, folders ≤ 12 source files. Split by responsibility before the guard fails.
- Rules protect outcomes, not a style. A tagged guard blocks a failure that really happened; everything else describes today's approach and may be replaced by a better one, as long as the checks pass and the document changes with it. Do not add a guard for taste.
- Keep code self-explanatory through names, types and tests. Only pragmas and `@kanon-*` guard annotations survive the no-comments check.

## When relevant

- **New table**: use expand-only migrations. Next migration id = latest in [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md) + 1 under `packages/core/src/db/migrations/v6/`, registered in its `index.ts`; mirror the `pgTable` in `schema-*.ts` or `db/tables/` with `kanonUserOwnedPolicies` / `kanonSystemOnlyPolicy` / `kanonThesisChildPolicies`; bump `rlsCoveredTables` in `repository.test.ts`; add a forced-RLS cross-tenant test beside the store.
- **New API route**: `verifySameOrigin` → `requireWorkspaceContext` → `checkPrincipalRateLimit` → `readValidatedBody(Schema)` → `auth.withDb`; add it to `KNOWN_ROUTES` in `scripts/contracts/verify-api-contracts.mjs` with a 401 / 403 / 400 / success assertion.
- **New usage signal**: call `trackUsage("action", "<scope>:<id>")` from `apps/web/src/shared/lib/usage-tracker.ts`; page views and command-palette picks are already counted.
- **Improving the agent**: `pnpm improve` ranks work from live-eval runs, local eval gaps and an optional friction export (`--feedback <file>`). Take the top item, reproduce it as a test or eval task first, then fix and rerun `pnpm check && pnpm eval`. Baseline changes are explicit: `KANON_EVAL_UPDATE_BASELINE=1 pnpm eval`.
- **Agent sandboxes**: `pnpm build`, `test:api`, `test:e2e`, `perf`, `ux:sweep` and `vercel deploy` bind local ports — run `pnpm exec turbo daemon stop` first and run them outside the sandbox. If a sandboxed build already failed, move `apps/web/.next/cache/turbopack` aside: it replays the cached error.

## Self-improvement loop

1. **See**: `pnpm ux:sweep` (after `pnpm build`) walks every route at 375/1440 in light and dark and writes `apps/web/test-results/ux-sweep.md` (+ `.json`; `KANON_SWEEP_SHOTS=1` adds screenshots); P0/P1 fail the run. Open backlog lives in the [roadmap](docs/ROADMAP.md); `pnpm improve` ranks agent work.
2. **Fix the class, not the instance**: find every sibling of the bug (`rg` the pattern), fix them through one shared helper, and prove it with a test.
3. **Lock it**: if a mistake can recur, add a rule to `scripts/guards/` with a fixture that fails without it (see `gates-ux.mjs`), plus one postmortem line. Prefer a guard over more prose here, and delete a rule once nothing can trip it.

## Delivery

Start cross-package changes with a focused regression test. Update affected docs, run `pnpm map:update` when the map changes, then `pnpm format`, `pnpm check` and `pnpm verify`. Report failures and skipped checks; remove temporary artifacts. For recurring issues, add a test and a short postmortem. [README](README.md) covers setup and verification; [package scripts](package.json) list commands.

Once `pnpm check`, `pnpm test`, `pnpm build`, `test:e2e` and `test:api` pass on pushed `main`, deploy to production without asking: follow [deployment instructions](deploy/README.md) (`db:migrate` before `vercel deploy`), then verify `/api/health`, that the new code is live, and Pages. Stop and report instead if any check fails. Never publish secrets or demo credentials.
