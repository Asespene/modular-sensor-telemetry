# UI Design Tokens

Single source of truth for the `modular-sensor-telemetry` console UI.
Mirror these values in `frontend/src/styles.css` CSS variables.

## Colors
- `--nav-bg`: `#232f3e` (top navigation bar)
- `--nav-border`: `#3d4f63`
- `--canvas-bg`: `#f2f3f3` (page background)
- `--surface`: `#ffffff` (panels, cards, sidebar)
- `--surface-subtle`: `#fafafa` (panel headers, chart backgrounds)
- `--border`: `#d5dbdb` (panel/card borders)
- `--border-light`: `#eaeded` (internal dividers)
- `--text`: `#16191f` (primary text)
- `--text-muted`: `#545b64` (secondary labels, metadata)
- `--link`: `#0073bb` (active nav, sensor titles, chart line)
- `--link-hover`: `#005288`
- `--aws-orange`: `#ec7211` (primary action button, live chart dot)
- `--aws-orange-hover`: `#eb5f07`
- `--online`: `#1d8102` (freshness `ONLINE`, quality `ok`)
- `--stale`: `#d97706` (freshness `STALE`, quality `unavailable`)
- `--offline`: `#d13212` (freshness `OFFLINE`, errors)

## Shape & Elevation
- Radius: `2px` across panels, cards, buttons, and tags.
- Panel shadow: `0 1px 1px rgba(0, 28, 36, 0.08)`.
- Mobile drawer shadow: `4px 0 16px rgba(0, 0, 0, 0.16)`.

## Typography
- System UI stack: `-apple-system, BlinkMacSystemFont, 'Amazon Ember', 'Inter', 'Segoe UI', Roboto, sans-serif`.
- Base size: `14px`, line-height `1.45`.
- Numeric values, timestamps, sequence counts: always `font-variant-numeric: tabular-nums`.

## Motion
- `--ease-out`: `cubic-bezier(0.23, 1, 0.32, 1)` (140ms press feedback `scale(0.97)`).
- `--ease-drawer`: `cubic-bezier(0.32, 0.72, 0, 1)` (240ms mobile sidebar drawer).
- Reduced motion: disable all transform transitions under `@media (prefers-reduced-motion: reduce)`.
