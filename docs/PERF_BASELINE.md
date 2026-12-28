# Performance Baseline

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3 after warm-up, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`. Earlier baselines live in git history.

## Local production build — KANON 2.0 (2026-12-27)

Chrome, unthrottled. JS is transferred script bytes, not parsed size. "Before 2.0" is commit `70fd742`, measured the same day on the same machine. Zero console errors on all routes.

| Route        | JS (KiB) | Before 2.0 | Total (KiB) | LCP (ms) |   CLS |
| ------------ | -------: | ---------: | ----------: | -------: | ----: |
| Login        |      345 |        344 |         479 |       36 |     0 |
| Home         |      442 |        437 |         601 |       68 |     0 |
| Canvas 1     |      464 |        450 |         613 |       84 |     0 |
| Canvas 2     |      476 |        462 |         625 |      180 |     0 |
| Canvas 3     |      505 |        490 |         656 |      184 |     0 |
| Canvas 4     |      518 |        504 |         668 |      200 | 0.001 |
| Canvas 5     |      503 |        490 |         649 |      164 |     0 |
| Presentation |      327 |        329 |         462 |       52 |     0 |
| Lab          |      352 |        351 |         481 |       36 |     0 |

The five-dimension diagnosis and the Agent dock add 5–14 KiB to the home and canvas routes; the dock itself loads on first open. On mount, pages call `/api/market/quotes` once; login calls `/api/auth/me` and canvas step 3 also loads `intake`. Single-run LCP differences under ~120 ms are local noise.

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
