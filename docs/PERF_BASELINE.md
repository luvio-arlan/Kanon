# Performance & Size Baseline — 2026-12-09 (`e1a24d6`)

Re-measure with `pnpm perf` (local prod build, demo seed, median of 3, cache disabled; `KANON_PERF_THROTTLE=1` adds 4× CPU + 10 Mbps / 60 ms RTT). Output: `apps/web/test-results/perf.json`.

## 1. Page load

| Route                  | JS (gz) | LCP local | LCP throttled | Load throttled |
| :--------------------- | ------: | --------: | ------------: | -------------: |
| `/login`               |  302 KB |     56 ms |        392 ms |         730 ms |
| `/` Cockpit            |  452 KB |     88 ms |        568 ms |         868 ms |
| `/thesis/[id]?step=1`  |  450 KB |    192 ms |       1260 ms |         816 ms |
| `/thesis/[id]?step=3`  |  487 KB |    208 ms |       1328 ms |        1126 ms |
| `/thesis/[id]?step=4`  |  496 KB |    220 ms |       1324 ms |         858 ms |
| `/thesis/[id]/present` |  248 KB |     56 ms |        380 ms |         664 ms |
| `/lab`                 |  456 KB |     64 ms |        380 ms |         879 ms |

Local SSR TTFB is 7–15 ms on every route.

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

- 99,234 production lines + 29,542 test/guard lines (962 files, migrations excluded from duplication scan).
- Clone duplication (≥ 6 identical significant lines): 1.4%. Size reflects feature count, not copy-paste.
- Largest blocks: DB repositories 13.9k · math 11.5k · API routes 9.7k (58 routes, ~167 lines each) · research-steps 7.0k · guard scripts 8.9k.

## 5. Ranked cuts

|   # | Cut                                                                                                                     | Evidence                                              | Expected                     |
| --: | :---------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- | :--------------------------- |
|   1 | Serve `/login` `/register` statically from the edge; check entry region and cold starts for real users                  | TTFB 1.0 s prod vs 7 ms local                         | First byte ~10× faster       |
|   2 | Server-render canvas step content so LCP is not gated on hydration                                                      | LCP 1.3 s vs FCP ~0.1 s local                         | Canvas LCP ≤ 0.5 s throttled |
|   3 | Shrink the shared client baseline: `zod/mini` on the client, CSS motion or `LazyMotion` instead of full `framer-motion` | 218 KB gz on every route                              | Login ≤ 120 KB gz            |
|   4 | Lazy-load `recharts` on `/lab` or reuse the SVG chart path                                                              | 121 KB gz single-route chunk                          | `/lab` −120 KB gz            |
|   5 | Route factory for API handlers (auth · CSRF · RLS · Zod · error map)                                                    | 167 lines/route avg — unverified share of boilerplate | To be sized                  |
|   6 | Retire low-use features                                                                                                 | Only lever that moves line count by multiples         | Product decision             |
