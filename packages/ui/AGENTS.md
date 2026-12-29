# @kanon/ui

Design tokens and presentational components. No imports from core, AI or web.

| Path                      | Holds                                                                        |
| ------------------------- | ---------------------------------------------------------------------------- |
| `src/styles/tokens.css`   | Every color, radius, shadow and motion value. The only place for raw colors. |
| `src/styles/voices.css`   | The five step pigments and the ambient light that follows the active step.   |
| `src/styles/score.css`    | The score view: rows, range bars, Agent exchange.                            |
| `src/lib/room-motion.tsx` | `moveRoom`, `RoomPart`, `SharedElement`: every page, step and panel change.  |
| `src/components`          | Primitives, forms, overlays, layout, data display and Agent pieces.          |

- Read [editorial craft](../../.rules/editorial-craft.md) before visual work.
- Color carries meaning: a `--voice-*` pigment always names a research step or diagnosis dimension.
- Use one sheet, whitespace, then hairlines. Shadows belong to floating layers only.
- Every value must work in light, dark and `prefers-reduced-motion`.
- Components take plain props and localized strings from the caller. Export them from `src/index.ts`.
