# Performance & Size Baseline — 2026-12-13

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`.

## 1. Page load (same machine, `d7b8a2b` → current)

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
