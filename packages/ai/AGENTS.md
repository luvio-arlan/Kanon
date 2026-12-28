# @kanon/ai

Server-only: SEC ingestion, retrieval, research tools, the investment committee and evals. The client never imports it at runtime.

| Path                              | Holds                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/agent/tools`                 | One tool catalog shared by the in-app Agent and MCP (`ic_*`).                              |
| `src/agent/ask-ic.ts`             | Question answering with sentence-level citation checks.                                    |
| `src/agent/run-research-agent.ts` | The committee run: deterministic tools first, then the model.                              |
| `src/models`                      | Model registry and vendor adapters: JSON mode, thinking switches, readable errors.         |
| `src/verification`                | Number and claim checks against the cited source.                                          |
| `src/sec`, `src/retrieval`        | EDGAR parsing, chunking and bilingual search.                                              |
| `evals`                           | Offline golden set (`pnpm eval`) and live runs (`pnpm eval:live`, costs money: ask first). |

## Add a research tool

1. Define it with `defineResearchTool` in `src/agent/tools`: a Zod input, a finding and a citation.
2. Append it to `catalog.ts`. It reaches the Agent and MCP from there; add its `ic_*` name to the contract script in `scripts/contracts`.
3. Compute numbers with `@kanon/core` math. A tool never lets the model supply facts.

## Rules that have bitten before

- A model may return no text at all when reasoning uses the whole output budget. Fall back to local evidence and keep the usage record.
- Wrap external text as untrusted evidence. Filter `localOnly` material before any model call.
- Label local results as local; never present them as a model answer.
