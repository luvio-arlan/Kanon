# Performance Baseline

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3 after warm-up, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`. Earlier baselines live in git history.

## Research workspace (2026-12-31 UTC)

Local production build in Chrome with an isolated demo account and simulated upstream data. No page in this run logged a console error. The table shows median transfers and paint times with cache disabled. Layout shift is the sum observed during page load. Timings exclude production network latency.

| Route        | JS (KiB) | Total (KiB) | LCP (ms) | Layout shift |
| :----------- | -------: | ----------: | -------: | -----------: |
| Login        |      356 |         487 |       44 |            0 |
| Home         |      449 |         612 |      200 |        0.002 |
| Canvas 1     |      679 |         835 |      160 |            0 |
| Canvas 2     |      679 |         836 |      164 |            0 |
| Canvas 3     |      679 |         840 |      172 |            0 |
| Canvas 4     |      679 |         838 |      168 |            0 |
| Canvas 5     |      679 |         833 |      120 |            0 |
| Presentation |      340 |         481 |       52 |            0 |
| Lab          |      357 |         492 |      112 |            0 |

Canvas transfers include idle prefetch. Script transfers grew by 22 KiB since December 29. Layout shift on the valuation step fell from 0.072 to 0. The diagnosis row stays in place while the quote loads. A separate browser test delays the quote and checks that the reference price field moves less than 2 pixels before the researcher adopts it.

- **Interactions** at 1440 × 900 and 2× CPU slowdown covered 25 actions including inspecting and dismissing a price and keyboard help. The first frame took 18–55 ms and the worst frame took 67 ms. No long tasks were observed. `interaction.json` also records intentional layout changes when a panel opens or closes.
- **Attribution** at the same CPU setting took 205, 114 and 54 ms from requesting a fresh local audit to displaying the first cited finding. `agent-evidence.json` records each run. This timing excludes remote model generation.
- **Layout** covered 56 states at 375 and 1440 pixels in both themes with `KANON_SWEEP_SHOTS=1 pnpm ux:sweep`. The DOM checks reported zero findings. The login, registration and sample pages also passed 36 combinations across six viewport widths and two themes with `node scripts/verify-ui-truncation.mjs <local-url> [chromium-path]`.

## Local production build — KANON 3.0 (2026-12-29)

Chrome, unthrottled. JS is transferred script bytes, not parsed size. Zero console errors on all routes.

| Route        | JS (KiB) | 2026-12-28 | Total (KiB) | LCP (ms) |   CLS |
| ------------ | -------: | ---------: | ----------: | -------: | ----: |
| Login        |      349 |        342 |         479 |       48 |     0 |
| Home         |      446 |        442 |         608 |      228 | 0.002 |
| Canvas 1     |      657 |        468 |         812 |      136 |     0 |
| Canvas 2     |      657 |        480 |         813 |      164 |     0 |
| Canvas 3     |      657 |        509 |         815 |      136 |     0 |
| Canvas 4     |      657 |        522 |         814 |      144 | 0.072 |
| Canvas 5     |      657 |        507 |         810 |      128 |     0 |
| Presentation |      340 |        331 |         480 |       48 |     0 |
| Lab          |      355 |        351 |         489 |      104 |     0 |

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
