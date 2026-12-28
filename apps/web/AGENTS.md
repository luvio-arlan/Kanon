# @kanon/web

| Path                  | Holds                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/app`             | Pages, route handlers, server bootstrap. The only layer that imports `@kanon/core/db`.                |
| `src/features/<name>` | One product area: `components`, `hooks`, `lib`. Others import it through `index.ts` or `public-*.ts`. |
| `src/shared`          | Code used by several features. Never imports a feature.                                               |
| `e2e/golden`          | Playwright flows at 1440px, where the Agent is a docked panel (`e2e/support/agent-dock.ts`).          |

- Pure helpers used by a server page live outside `"use client"` files; server code cannot call a client export.
- Extend a logged-in E2E flow instead of adding another login: the suite sits near the login rate limit.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
