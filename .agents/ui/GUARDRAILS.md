# UI Guardrails

Strict pass/fail rules for every screen in `frontend/`.

## Pass Rules
1. **Use CSS variables from `TOKENS.md`:** Never hardcode random hex colors in components.
2. **One control per action:** Never duplicate refresh/sync buttons or repeat navigation items in multiple rails.
3. **Every element must earn its space:** Do not add fake search bars, placeholder region dropdowns, or static documentation panels.
4. **Phone-ready PWA:** Every screen must work at `360px` width with zero horizontal overflow, safe-area insets, and hover effects gated behind `@media (hover: hover) and (pointer: fine)`.
5. **Honest sensor states:** `value === null` must always render as `"Unavailable"` and leave a gap in the chart (never `0`).
6. **Accessible motion:** Support `prefers-reduced-motion` and keep UI transitions under `250ms`.

## Verification Checklist
- `cd frontend && npm run build` passes with 0 TypeScript errors.
- Preview the screen on `/dev/<screen>` with mock data before wiring to live endpoints.
- Check both desktop (`1280px`) and mobile (`360px`) layouts.
