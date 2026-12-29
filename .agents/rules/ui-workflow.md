# UI Screen Workflow

When designing or editing any screen in `frontend/`:

1. Read `.agents/ui/TOKENS.md`, `.agents/ui/GUARDRAILS.md`, and `.agents/ui/SCREENS.md` first.
2. Work on one screen at a time and keep `.agents/ui/SCREENS.md` updated.
3. Prototype new screens under `frontend/src/dev/` (accessible at `/dev/<screen>` in Vite dev mode) with realistic mock telemetry before wiring to live endpoints.
4. Preserve existing hooks, WebSocket behavior, and telemetry contract types unless asked to change them.
5. Verify with `cd frontend && npm run build` (zero TypeScript or build errors).
