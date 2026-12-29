import { useState } from 'react';
import { PinnedSensorPanel } from '../components/PinnedSensorPanel';
import { SensorCard } from '../components/SensorCard';
import {
  ONLINE_THRESHOLD_MS,
  STALE_THRESHOLD_MS,
  makeSensorKey,
  type SensorKey,
  type SensorSeries,
  type TelemetryRecord,
} from '../types/telemetry';

function makeMockSeries(
  deviceId: string,
  sensorId: string,
  sensorType: string,
  metric: string,
  unit: string,
  values: Array<number | null>,
  ageSeconds: number,
): SensorSeries {
  const now = Date.now();
  const history: TelemetryRecord[] = values.map((val, idx) => {
    const offsetSec = ageSeconds + (values.length - 1 - idx);
    return {
      schema_version: 1,
      device_id: deviceId,
      sequence: 100 + idx,
      uptime_ms: (100 + idx) * 1000,
      sensor_id: sensorId,
      sensor_type: sensorType,
      metric,
      unit,
      quality: val === null ? 'unavailable' : 'ok',
      received_at: new Date(now - offsetSec * 1000).toISOString(),
      value: val,
    };
  });

  return {
    key: makeSensorKey(deviceId, sensorId),
    latest: history[history.length - 1],
    history,
  };
}

export function OverviewPreview() {
  const nowMs = Date.now();
  const mockSeries: SensorSeries[] = [
    makeMockSeries('node-01', 'pot-01', 'potentiometer', 'raw_adc', 'count', [310, 345, 420, 512, 490, 530, 610, 620], 1),
    makeMockSeries('node-01', 'motion-01', 'motion', 'motion_detected', 'state', [0, 0, 1, 1, 0, 0, 1, 0], 1),
    makeMockSeries('drone-01', 'rain-01', 'rain', 'rain_detected', 'state', [0, 0, 0, 1, 1, null, null], 8),
    makeMockSeries('drone-01', 'dist-01', 'vl53l1x', 'distance', 'mm', [410, 405, 398, 402, 415], 24),
  ];

  const [pinnedKeys, setPinnedKeys] = useState<SensorKey[]>([
    mockSeries[0].key,
    mockSeries[1].key,
    mockSeries[2].key,
  ]);
  const [activeKey, setActiveKey] = useState<SensorKey>(mockSeries[0].key);

  const pinnedTabs = pinnedKeys
    .map((key) => mockSeries.find((s) => s.key === key))
    .filter((s): s is SensorSeries => Boolean(s));

  const pinnedSet = new Set(pinnedTabs.map((t) => t.key));

  const handlePin = (key: SensorKey) => {
    setPinnedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setActiveKey(key);
  };

  const handleClose = (key: SensorKey) => {
    setPinnedKeys((prev) => {
      const next = prev.filter((k) => k !== key);
      if (activeKey === key && next.length > 0) {
        setActiveKey(next[0]);
      }
      return next;
    });
  };

  return (
    <div className="console-shell">
      <header className="global-nav">
        <div className="global-nav-left">
          <span className="console-brand">
            <span className="brand-mark">mst</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-service">Telemetry</span>
          </span>
        </div>
        <div className="global-nav-right">
          <span className="nav-ws-status ws-live">
            <span className="status-dot" aria-hidden="true" />
            Live
          </span>
        </div>
      </header>

      <div className="console-body">
        <aside className="console-sidebar">
          <div className="sidebar-header">
            <span className="sidebar-title">Telemetry Console</span>
          </div>

          <nav className="sidebar-nav" aria-label="Console navigation">
            <div className="sidebar-section">
              <button type="button" className="sidebar-link is-active">
                Overview
              </button>
            </div>
            <div className="sidebar-section">
              <div className="sidebar-heading">Nodes (2)</div>
              <button type="button" className="sidebar-link">node-01</button>
              <button type="button" className="sidebar-link">drone-01</button>
            </div>
            <div className="sidebar-section">
              <div className="sidebar-heading">Sensor types (4)</div>
              <button type="button" className="sidebar-link">motion</button>
              <button type="button" className="sidebar-link">potentiometer</button>
              <button type="button" className="sidebar-link">rain</button>
              <button type="button" className="sidebar-link">vl53l1x</button>
            </div>
          </nav>

          <div className="sidebar-footer">
            <div className="sidebar-health-row">
              <span className="sidebar-health-label">Stream</span>
              <span className="status-inline status-live">
                <span className="status-dot" aria-hidden="true" />
                LIVE
              </span>
            </div>
            <div className="sidebar-health-row">
              <span className="sidebar-health-label">Snapshot</span>
              <span className="sidebar-health-value">Ready</span>
            </div>
            <div className="sidebar-health-note">
              Online &le; {ONLINE_THRESHOLD_MS / 1000}s · Stale &le; {STALE_THRESHOLD_MS / 1000}s
            </div>
          </div>
        </aside>

        <main className="console-main">
          <section className="console-panel">
            <header className="panel-header">
              <h2>Resources</h2>
              <button type="button" className="btn-primary">Sync</button>
            </header>
            <div className="panel-body">
              <div className="resource-grid">
                <div className="resource-tile is-selected">
                  <span className="tile-label">Sensors</span>
                  <span className="tile-count">4</span>
                </div>
                <div className="resource-tile">
                  <span className="tile-label">Online</span>
                  <span className="tile-count count-online">2</span>
                </div>
                <div className="resource-tile">
                  <span className="tile-label">Attention</span>
                  <span className="tile-count count-stale">2</span>
                </div>
                <div className="resource-tile is-static">
                  <span className="tile-label">Nodes</span>
                  <span className="tile-count">2</span>
                </div>
              </div>
            </div>
          </section>

          {pinnedTabs.length > 0 && (
            <PinnedSensorPanel
              tabs={pinnedTabs}
              activeKey={activeKey}
              nowMs={nowMs}
              onSelectTab={setActiveKey}
              onCloseTab={handleClose}
            />
          )}

          <section className="console-panel">
            <header className="panel-header">
              <div className="panel-header-group">
                <h2>Live sensors (4)</h2>
                <span className="panel-hint">Click any sensor to open a tab</span>
              </div>
            </header>
            <div className="panel-body">
              <div className="sensor-grid">
                {mockSeries.map((series) => (
                  <SensorCard
                    key={series.key}
                    series={series}
                    nowMs={nowMs}
                    isPinned={pinnedSet.has(series.key)}
                    onPin={() => handlePin(series.key)}
                  />
                ))}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
