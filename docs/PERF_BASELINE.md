# Performance Baseline

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3 after warm-up, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`. Earlier baselines live in git history.

## Local production build — KANON 3.0 (2026-12-29)

Chrome, unthrottled. JS is transferred script bytes, not parsed size. Zero console errors on all routes.

| Route        | JS (KiB) | 2026-12-28 | Total (KiB) | LCP (ms) |   CLS |
| ------------ | -------: | ---------: | ----------: | -------: | ----: |
| Login        |      349 |        342 |         479 |       48 |     0 |
| Home         |      446 |        442 |         608 |      188 | 0.002 |
| Canvas 1     |      657 |        468 |         812 |      204 |     0 |
| Canvas 2     |      657 |        480 |         813 |      232 |     0 |
| Canvas 3     |      657 |        509 |         815 |      224 |     0 |
| Canvas 4     |      657 |        522 |         814 |      260 |     0 |
| Canvas 5     |      657 |        507 |         810 |      224 |     0 |
| Presentation |      340 |        331 |         480 |       72 |     0 |
| Lab          |      355 |        351 |         489 |      116 |     0 |

Canvas pages now fetch the other steps and the Agent in idle time after the first paint, about 190 KiB, so opening them never waits for code; steps 1 and 2 paint about 0.1 s later than on 2026-12-28.

On mount, pages call `/api/market/quotes` once; login calls `/api/auth/me` and canvas step 3 also loads `intake`. Single-run LCP differences under ~120 ms are local noise.

## Interaction smoothness (2026-12-29)

`pnpm perf` also drives 21 everyday interactions (open a dossier, change step, Agent, sidebar, command menu, settings, sheets) at 1440 × 900 @2x with 2× CPU throttling and writes `apps/web/test-results/interaction.json`. It fails when a single frame or the summed long tasks of one interaction exceed 150 ms.

| Three runs                    |                         Result |
| ----------------------------- | -----------------------------: |
| First frame after the input   |                       15–45 ms |
| Worst frame, overlays         |                       17–33 ms |
| Worst frame, page or step     | 33–67 ms (one outlier: 117 ms) |
| Long tasks                    |      one of 53 ms in 63 checks |
| Worst frame before the change |         283 ms (Agent closing) |

What fixed it: load code before the animation starts, one transition per action, animate only transform and opacity, keep the old picture until the next one is ready.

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
