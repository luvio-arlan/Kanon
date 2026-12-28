# KANON Production Infrastructure & Deployment Runbook

> Single source of truth for humans and AI agents operating `kanon.hk` (marketing) and `app.kanon.hk` (Next.js 16 app). Never commit secrets, `.env.local`, `.vercel/`, or credentials to this public repository. Self-hosted Docker (`docker compose up`, no Vercel/Neon) is documented separately in [SELF_HOST.md](SELF_HOST.md).

## 1. Live Production Architecture (Active · Zero-ICP · Free Tier)

| Surface            | Live URL                                  | Host / Service                                                                       | Auto / CLI Deploy                                                                                                   |
| :----------------- | :---------------------------------------- | :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Marketing Site** | `https://kanon.hk` (`www.kanon.hk` → 301) | **GitHub Pages** (`https_enforced: true`)                                            | Automatic on push to `main` touching `marketing/` via `.github/workflows/deploy-marketing.yml`                      |
| **Main Web App**   | `https://app.kanon.hk`                    | **Vercel** (`kanon-app`, Root Dir: `apps/web`, Region: `sin1`, Node 22, pnpm 12.4.1) | `npx --yes vercel deploy --prod --yes --regions sin1` (run from **repo root**, never inside `apps/web`)             |
| **Database**       | Managed Cloud PostgreSQL                  | **Neon Postgres** (`kanon-db`, Singapore `sin1`, `free_v3` via Vercel Marketplace)   | Bound via Vercel `DATABASE_URL` (pooled app role) + `DATABASE_URL_MIGRATE` (direct owner URL for `pnpm db:migrate`) |

### DNS Records (Managed at Aliyun DNS for `kanon.hk`)

| Host  | Type            | Value                                                                      | Purpose                                |
| :---- | :-------------- | :------------------------------------------------------------------------- | :------------------------------------- |
| `@`   | `A` (4 records) | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` | GitHub Pages apex (`kanon.hk`)         |
| `www` | `CNAME`         | `luvio-arlan.github.io`                                                    | GitHub Pages redirect (`www.kanon.hk`) |
| `app` | `CNAME`         | `6c6e804451f15b2a.vercel-dns-017.com`                                      | Vercel custom domain (`app.kanon.hk`)  |

## 2. Routine Operations & Verification

```bash
# 1. Apply expand-only migrations via direct (non-pooler) owner URL before deploy when KANON_RUNTIME_MIGRATIONS=off
#    (the owner URL is Vercel's DATABASE_URL_UNPOOLED: `npx vercel env pull <tmp> --environment=production`, delete after use)
DATABASE_URL_MIGRATE="<neon-direct-owner-url>" pnpm db:migrate

# 2. Deploy main app updates to https://app.kanon.hk (always run from repo root, pinned to sin1)
npx --yes vercel deploy --prod --yes --regions sin1

# 3. Trigger marketing site publish manually (normally automatic on git push main)
gh workflow run deploy-marketing.yml --ref main

# 4. Verify live production health & Neon Postgres engine ("postgres-external")
curl -sS https://app.kanon.hk/api/health
curl -sI https://kanon.hk/ | head -n 5

# 5. Manage Vercel environment variables (e.g. AI provider keys, KANON_RUNTIME_MIGRATIONS=off)
npx --yes vercel env ls
npx --yes vercel env add <KEY_NAME> production
```

### Monorepo Vercel Configuration Files

- `apps/web/vercel.json`: Monorepo install (`cd ../.. && pnpm install --frozen-lockfile`) and build (`cd ../.. && pnpm --filter @kanon/web build`).
- `.vercelignore`: Excludes `marketing/`, `film/`, `deploy/`, `docs/`, `.data/` so CLI uploads stay < 1 MB.
- `packages/core/src/db/client.ts`: Uses `postgres(DATABASE_URL, { prepare: false })` for Neon PgBouncer transaction pooling (uses transactional `pg_advisory_xact_lock`, supports `KANON_RUNTIME_MIGRATIONS=off` returning `503` on pending migrations without running DDL, and `KANON_RLS_ENFORCE_LOCAL=1` `NOBYPASSRLS` local verification); falls back to local `.data/kanon-pg` (or `/tmp/kanon-pg` on Vercel when `DATABASE_URL` is unset).

## 3. Hard Operational Guardrails (Read Before Changing Infra)

1. **Never point `kanon.hk` to a Mainland China ECS**: `.hk` domains cannot obtain Mainland China ICP filing. Port 80 is blocked at the Aliyun gateway (`HTTP 403 Non-compliance ICP Filing`), which breaks direct browser entry and Let's Encrypt HTTP-01 renewal.
2. **Never run `next build` on <= 2 GiB RAM servers**: Building Next.js 16 + Turborepo on low-memory instances causes swap thrashing / OOM. Always use Vercel cloud builds.
3. **Never pull prod `DATABASE_URL` into local `.env.local` by accident**: Local `pnpm dev` and `pnpm test` should run against embedded PGlite (`.data/kanon-pg` / in-memory) unless intentionally running against Neon.
4. **Keep `ssoProtection: null` on Vercel `kanon-app`**: Ensures public preview/prod testing works on mobile and desktop without hitting a Vercel login wall.
5. **Fail-Closed RLS (`0028`–`0057`) & Break-Glass Runbook**: Migration `0028` flips `kanon_rls_open()` to `false`; subsequent hardening through `0057` protects all **57 sensitive tenant and system tables** (zero pending; `0049` adds system-only `signup_invites`, `0050` adds user-owned `feedback_notes`, `0051` adds append-only `discipline_decisions` with select/insert-only policies and an UPDATE/DELETE/TRUNCATE trigger, `0052` adds user-owned `backtest_runs`, `0053` adds user-owned `usage_counters`, `0054` aligns `audit_log`/`org_invitations` RLS roles with app RBAC and adds missing parent-child FK cascades, `0055` adds user-owned `mcp_connections` with encrypted credentials, `0056` adds the append-only `journal_postings` general ledger with a deferred balance trigger, `0057` adds `subscriptions`, readable by its owner and written only by the system role), enforced by `repository.test.ts` + `rls-fail-closed.test.ts` + `stage6b-rls.test.ts` and `G51`, with `SECURITY DEFINER` helpers (`kanon_find_user_by_phone()`, `kanon_has_pending_invite()`, `kanon_org_role()`, `kanon_audit_chain_tail()`, `kanon_create_organization()`, `kanon_accept_invitation()`, `kanon_ticker_restricted()`) that require the migration owner role to hold `BYPASSRLS` (true for Neon `neondb_owner`). Run production with a dedicated `NOBYPASSRLS` role (`kanon_app`, `UPDATE/DELETE` revoked on `audit_log`; provision once with [`deploy/rls-provision-app-role.sql`](./rls-provision-app-role.sql), then `pnpm db:migrate` applies grants + default privileges) in pooled `DATABASE_URL`, keep `neondb_owner` direct URL strictly in `DATABASE_URL_MIGRATE`, and set `KANON_RUNTIME_MIGRATIONS=off`. After any DB role change or migration, verify live `GET https://app.kanon.hk/api/health` reports `status: "healthy"`, `db.bypassRls: false` and `db.rlsFailClosed: true` (the hourly [`health-watch.yml`](../.github/workflows/health-watch.yml) workflow fails on any regression — G32), and run [`deploy/rls-verify.sql`](./rls-verify.sql) against `DATABASE_URL` to confirm role posture. If an emergency RLS rollback is ever required, apply [`deploy/rls-break-glass.sql`](./rls-break-glass.sql) via `DATABASE_URL_MIGRATE`.
6. **Cron Scheduling & Optional External Hourly Trigger**: Vercel Hobby runs `GET /api/internal/jobs/tick` once daily (`0 22 * * *`, ±59 min jitter; daily cadence eliminates weekend false alarms and guarantees Sunday full price-bar rebases). If faster queue drainage is needed before upgrading to Vercel Pro, point an external cron or GitHub Actions schedule at `POST https://app.kanon.hk/api/internal/jobs/tick` with `Authorization: Bearer $CRON_SECRET`.
