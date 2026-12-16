# Performance & Size Baseline — 2026-12-16

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`.

## 1. KANON 1.5 · local production build (2026-12-16)

`pnpm perf` on Chrome, unthrottled, median of three reloads following warm-up. The script records transferred script bytes, not parsed size. Zero console errors across all 9 routes.

| Route        | JS (KiB) | Total (KiB) | LCP (ms) |   CLS | Mount API calls                                |
| ------------ | -------: | ----------: | -------: | ----: | ---------------------------------------------- |
| Login        |      303 |         452 |       32 |     0 | `/api/auth/me`                                 |
| Cockpit      |      425 |         596 |       64 | 0.008 | `/api/market/quotes`                           |
| Canvas 1     |      437 |         603 |       80 |     0 | `/api/market/quotes`                           |
| Canvas 2     |      449 |         613 |      168 |     0 | `/api/market/quotes`                           |
| Canvas 3     |      477 |         647 |       80 |     0 | `/api/market/quotes`, `/api/theses/.../intake` |
| Canvas 4     |      490 |         657 |       84 | 0.001 | `/api/market/quotes`                           |
| Canvas 5     |      477 |         639 |       68 |     0 | `/api/market/quotes`                           |
| Presentation |      253 |         405 |       76 |     0 | none                                           |
| Lab          |      333 |         480 |       48 |     0 | none                                           |

Highlights vs. the 2026-12-14 baseline:

- **Modular `@heroui/styles` CSS**: replaced monolithic `@import "@heroui/styles"` with explicit imports for the 11 used HeroUI components, cutting the main built stylesheet (`apps/web/.next/static/chunks/*.css`) to **226 KiB raw / 29.1 KiB gzipped**.
- **Cockpit (`/`)**: lazy-loading `CommandMenu` (`cmdk`) and `CockpitWorkflowSheets` via `next/dynamic` + `useHasOpened` cut transferred JS from **443 → 425 KiB (-18 KiB)**; server-side `countUnreadInboxItems` removed the mount `/api/inbox` fetch completely.
- **LCP stability**: Steps 3–5 measured 80 / 84 / 68 ms unthrottled; single-run LCP differences under ~120 ms remain normal local variance.

### Previous baseline — KANON 1.0 (2026-12-14)

| Route        | JS (KiB) | LCP (ms) |   CLS |
| ------------ | -------: | -------: | ----: |
| Login        |      283 |       56 |     0 |
| Cockpit      |      443 |       68 | 0.006 |
| Canvas 1     |      440 |       84 |     0 |
| Canvas 2     |      450 |       68 |     0 |
| Canvas 3     |      478 |      172 |     0 |
| Canvas 4     |      487 |      196 |     0 |
| Canvas 5     |      478 |      164 |     0 |
| Presentation |      195 |       52 |     0 |
| Lab          |      324 |       48 |     0 |

Nested financial and valuation panels now skip the initial fade. The demo walkthrough blocks application bundles and checks the scenario's rendered opacity. React streaming still needs inline scripts. LCP varies between runs; these measurements do not establish an end-to-end latency improvement.

At tag `v1.0.0` (before the cinematic site restoration), marketing HTML, CSS and JS totaled 10,717 bytes before compression (previous single document: 121,675). The hero asset is 44,690 bytes instead of 508,832. These are file sizes, not full-page transfer totals.

## Historical measurements (pre-1.0)

### Page load (`d7b8a2b` → December 2026 baseline)

| Route                  | JS (gz) before | JS (gz) now | LCP before | LCP now | CLS before | CLS now |
| :--------------------- | -------------: | ----------: | ---------: | ------: | ---------: | ------: |
| `/login`               |         302 KB |      282 KB |      68 ms |   40 ms |      0.000 |   0.000 |
| `/` Cockpit            |         453 KB |      442 KB |      68 ms |   68 ms |      0.006 |   0.006 |
| `/thesis/[id]?step=1`  |         450 KB |      439 KB |     168 ms |   72 ms |      0.000 |   0.000 |
| `/thesis/[id]?step=2`  |         459 KB |      449 KB |     196 ms |   68 ms |      0.054 |   0.000 |
| `/thesis/[id]?step=3`  |         487 KB |      477 KB |     204 ms |   80 ms |      0.058 |   0.000 |
| `/thesis/[id]?step=4`  |         496 KB |      486 KB |     212 ms |  200 ms |      0.047 |   0.000 |
| `/thesis/[id]?step=5`  |         489 KB |      477 KB |      68 ms |   64 ms |      0.013 |   0.000 |
| `/thesis/[id]/present` |         248 KB |      194 KB |      52 ms |   52 ms |      0.000 |   0.000 |
| `/lab`                 |         456 KB |      323 KB |      68 ms |   60 ms |      0.000 |   0.000 |

`/login` and `/register` are static; canvas steps render on the server; `/lab` loads charts on demand. Throttled numbers were not re-measured in this pass. Local SSR TTFB stays at 5–15 ms on every route.

2026-12-12 re-measure after usage counters shipped: JS (gz) is +1 KB per route (283 / 443 / 440 / 450 / 478 / 486 / 478 / 195 / 324 KB in table order). The beacon keeps `zod` off first load by fetching its `kanonFetch` transport 3 s after load. CLS is unchanged. LCP on steps 3–4 varied between 72 and 196 ms across three runs on the same build, so differences under ~120 ms there are noise.

## 2. Production path

| Request                   |    TLS |      TTFB | Edge → function                  |
| :------------------------ | -----: | --------: | :------------------------------- |
| `app.kanon.hk/login`      | ~0.6 s | 1.0–1.5 s | `sfo1::sin1`, `no-store`, `MISS` |
| `app.kanon.hk/api/health` | ~0.6 s | 1.0–2.2 s | `sfo1::sin1`                     |

Measured through a US-exit proxy, so the edge entry is `sfo1`; direct mainland traffic should enter `hkg1`. Either way ~98% of perceived latency is network + serverless, not code.

## 3. Bundle composition

- Every route ships a 218 KB gz shared baseline (`/_not-found` included): `react-dom` 71 KB, Next runtime 43 KB, `zod` 33 KB.
- `framer-motion` 49 KB gz on 5 routes; `react-aria` 42 + 26 KB gz; `cmdk` + Radix 20 KB gz.
- `/lab` first-load includes `recharts` + d3: 121 KB gz on one route.

## 4. Code size

- 96,146 production lines + 30,432 test/guard/eval lines across `apps`, `packages`, `scripts` (`.ts/.tsx/.mjs/.cjs/.css`, migrations excluded); `d7b8a2b` was 95,891 + 29,660.
- Clone duplication (≥ 6 identical significant lines): 1.4%. Size reflects feature count, not copy-paste.
- Largest blocks: DB repositories 13.9k · math 11.5k · API routes 9.7k (58 routes, ~167 lines each) · research-steps 7.0k · guard scripts 8.9k.

## 5. Ranked cuts

|   # | Cut                                                                                                                     | Status                                                                                                                                             |
| --: | :---------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | Serve `/login` `/register` statically; check entry region and cold starts for real users                                | Static shipped; production TTFB still dominated by network + cold start                                                                            |
|   2 | Server-render canvas step content so LCP is not gated on hydration                                                      | Shipped — steps 1–3 LCP 168–204 ms → 68–80 ms local                                                                                                |
|   3 | Shrink the shared client baseline: `zod/mini` on the client, CSS motion or `LazyMotion` instead of full `framer-motion` | Measured, rejected: `LazyMotion` + `domMax` (17 `layoutId`s) +5 KB on motion routes, +84 KB on `/present`; `zod/mini` would split shared contracts |
|   4 | Lazy-load `recharts` on `/lab`                                                                                          | Shipped — `/lab` 456 → 323 KB gz                                                                                                                   |
|   5 | Shared API body validation (`readValidatedBody`) and AI metering (`meterAiUsage`)                                       | Shipped for 27 body-parsing routes and all 3 AI routes; full factory open                                                                          |
|   6 | Retire low-use features                                                                                                 | Product decision — only lever that moves line count by multiples                                                                                   |
