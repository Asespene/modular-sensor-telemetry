# Screen Storyboard

Tracks every screen in `modular-sensor-telemetry`. Visual canvas lives in `.agents/ui/storyboard.excalidraw` and reference screenshots live in `.agents/ui/references/`.

## Screens

| Screen | Status | Live Route | Dev Preview Route | Notes |
| --- | --- | --- | --- | --- |
| Overview Console | built | `/` | `/dev/overview` | Baseline previews: `.agents/ui/previews/overview-desktop.png` and `overview-mobile.png` |
| Sensor Detail | planned | `/devices/:deviceId/sensors/:sensorId` | `/dev/sensor-detail` | Larger rolling chart, raw history table, min/max/avg stats |
| Mobile Drone Field View | planned | `/` (responsive `<= 768px`) | `/dev/overview` (at `360x800`) | Compact 1-column cards for outdoor phone testing |

## Workflow
1. Add or update the screen entry in this table and `.agents/ui/storyboard.excalidraw`.
2. Drop any inspiration screenshots in `.agents/ui/references/`.
3. Build or iterate on the screen in `frontend/src/dev/` under `/dev/<screen>` using mock data.
4. Once approved, wire it into production routes and run `cd frontend && npm run build`.
