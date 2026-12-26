import { useMemo, useState } from 'react';
import { SensorCard } from './components/SensorCard';
import { useTelemetryStream } from './hooks/useTelemetryStream';
import {
  ONLINE_THRESHOLD_MS,
  STALE_THRESHOLD_MS,
  getFreshnessState,
} from './types/telemetry';

export function App() {
  const { sensors, wsStatus, snapshotMissing, error, nowMs, refreshSnapshot } =
    useTelemetryStream();
  const [selectedDevice, setSelectedDevice] = useState<string>('all');

  const sensorList = useMemo(
    () =>
      Object.values(sensors).sort((a, b) => a.key.localeCompare(b.key)),
    [sensors],
  );

  const devices = useMemo(() => {
    const unique = new Set(sensorList.map((s) => s.latest.device_id));
    return Array.from(unique).sort();
  }, [sensorList]);

  const filteredSensors = useMemo(() => {
    if (selectedDevice === 'all') return sensorList;
    return sensorList.filter((s) => s.latest.device_id === selectedDevice);
  }, [sensorList, selectedDevice]);

  const onlineCount = useMemo(
    () =>
      sensorList.filter(
        (s) => getFreshnessState(s.latest.received_at, nowMs) === 'ONLINE',
      ).length,
    [sensorList, nowMs],
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-title">
          <h1>Sensor Telemetry</h1>
          <p className="topbar-subtitle">
            {sensorList.length} active · {onlineCount} online
          </p>
        </div>

        <div className="topbar-controls">
          <span className={`ws-badge ws-${wsStatus}`}>
            <span className="status-dot" aria-hidden="true" />
            WS {wsStatus}
          </span>
          <button
            type="button"
            className="btn-refresh"
            onClick={() => void refreshSnapshot()}
          >
            Sync
          </button>
        </div>
      </header>

      {error && (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      )}

      {snapshotMissing && sensorList.length === 0 && (
        <div className="banner banner-info">
          Initial REST snapshot endpoint <code>GET /sensors/latest</code> is not active yet. Listening live on <code>/ws</code> for incoming records.
        </div>
      )}

      {devices.length > 1 && (
        <nav className="device-filter" aria-label="Filter by device">
          <button
            type="button"
            className={`filter-chip ${selectedDevice === 'all' ? 'is-active' : ''}`}
            onClick={() => setSelectedDevice('all')}
          >
            All nodes ({sensorList.length})
          </button>
          {devices.map((deviceId) => (
            <button
              key={deviceId}
              type="button"
              className={`filter-chip ${selectedDevice === deviceId ? 'is-active' : ''}`}
              onClick={() => setSelectedDevice(deviceId)}
            >
              {deviceId}
            </button>
          ))}
        </nav>
      )}

      <main className="sensor-grid">
        {filteredSensors.length === 0 ? (
          <section className="empty-state">
            <h2>Waiting for telemetry</h2>
            <p>
              Connect a sensor node or POST a record to <code>/telemetry</code>. New sensors appear here automatically.
            </p>
          </section>
        ) : (
          filteredSensors.map((series) => (
            <SensorCard key={series.key} series={series} nowMs={nowMs} />
          ))
        )}
      </main>

      <footer className="app-footer">
        <span>
          Freshness: ONLINE &le; {ONLINE_THRESHOLD_MS / 1000}s · STALE &le;{' '}
          {STALE_THRESHOLD_MS / 1000}s · OFFLINE &gt; {STALE_THRESHOLD_MS / 1000}s
        </span>
      </footer>
    </div>
  );
}

export default App;
