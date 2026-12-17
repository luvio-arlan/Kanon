# Performance Baseline

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3 after warm-up, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`. Earlier baselines live in git history.

## Local production build — KANON 1.5 (2026-12-16)

Chrome, unthrottled. JS is transferred script bytes, not parsed size. Zero console errors on all routes.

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

Single-run LCP differences under ~120 ms are local noise. Local SSR TTFB is 5–15 ms on every route.

## Production path

| Request                   |    TLS |      TTFB | Edge → function |
| :------------------------ | -----: | --------: | :-------------- |
| `app.kanon.hk/login`      | ~0.6 s | 1.0–1.5 s | `sfo1::sin1`    |
| `app.kanon.hk/api/health` | ~0.6 s | 1.0–2.2 s | `sfo1::sin1`    |

Measured through a US-exit proxy; direct mainland traffic should enter `hkg1`. About 98% of perceived latency is network and serverless cold start, not code.

## Bundle composition

- Shared baseline on every route: `react-dom` 71 KB gz, Next runtime 43 KB, `zod` 33 KB.
- `framer-motion` 49 KB gz on 5 routes; `react-aria` 42 + 26 KB gz; `cmdk` + Radix 20 KB gz.
- `/lab` loads `recharts` + d3 (121 KB gz) on demand.
- HeroUI CSS is imported per component (11 components): main stylesheet 226 KiB raw / 29 KiB gz.

## Measured and rejected

- `LazyMotion` + `domMax` (17 `layoutId`s): +5 KB on motion routes, +84 KB on `/present`.
- `zod/mini` on the client: would split contracts shared with the server for a 33 KB gain.

Ship performance changes only when `pnpm perf` shows a gain.
