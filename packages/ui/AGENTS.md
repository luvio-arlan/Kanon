# @kanon/ui

Design tokens and presentational components. No imports from core, AI or web.

| Path                    | Holds                                                                        |
| ----------------------- | ---------------------------------------------------------------------------- |
| `src/styles/tokens.css` | Every color, radius, shadow and motion value. The only place for raw colors. |
| `src/styles/score.css`  | The staggered entrance, the score view and Agent dock motion.                |
| `src/components`        | Primitives, forms, overlays, layout, data display and Agent pieces.          |

- Read [editorial craft](../../.rules/editorial-craft.md) before visual work.
- Use one sheet, hairlines and whitespace. Shadows belong to floating layers only.
- Every value must work in light, dark and `prefers-reduced-motion`.
- Components take plain props and localized strings from the caller. Export them from `src/index.ts`.
