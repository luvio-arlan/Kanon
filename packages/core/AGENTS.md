# @kanon/core

Pure domain layer: schemas, contracts, math, database. No React, no model calls.

| Path                           | Holds                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/math`                     | Financial formulas as pure functions. Pass the date in; never read the clock.                                                 |
| `src/math/diagnosis`           | The five-dimension diagnosis used by the score view, canvas, sample page, Agent and MCP.                                      |
| `src/math/display`             | The single formatter for odds, percentages and states (`formatOdds`, `formatPct`). Money uses `formatMoney` from `@kanon/ui`. |
| `src/schemas`, `src/contracts` | Zod shapes shared by server and client.                                                                                       |
| `src/db`                       | Drizzle schema, migrations and stores. Import it as `@kanon/core/db`, from the web app layer only.                            |

## Add a diagnosis rule

1. Pick the dimension file (`judgement-`, `evidence-`, `valuation-`, `accounting-` or `discipline-rules.ts`).
2. Return a finding with `basis`, `source`, `nextCheck`, `question` and `step`. State facts; never suggest a trade.
3. If the input is missing, add a `skipped` entry with the reason. Never count it as checked.
4. Cover the hit, the miss and the missing-data case in `diagnosis.test.ts`.

Every surface picks the rule up from here; do not re-derive findings in the UI.

Test one file with `pnpm --filter @kanon/core exec vitest run src/math/diagnosis`.
