import { useMemo, useState } from 'react';
import { PinnedSensorPanel } from './components/PinnedSensorPanel';
import { SensorCard } from './components/SensorCard';
import { useTelemetryStream } from './hooks/useTelemetryStream';
import {
  ONLINE_THRESHOLD_MS,
  STALE_THRESHOLD_MS,
  getFreshnessState,
  type SensorKey,
  type SensorSeries,
} from './types/telemetry';

type StatusFilter = 'all' | 'online' | 'attention';

const PINNED_STORAGE_KEY = 'mst:pinned-sensors';

function readInitialPinnedKeys(): SensorKey[] {
  try {
    const raw = window.localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is SensorKey => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function savePinnedKeys(keys: SensorKey[]): void {
  try {
    window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function App() {
  const { sensors, wsStatus, snapshotMissing, error, nowMs, refreshSnapshot } =
    useTelemetryStream();
  const [selectedDevice, setSelectedDevice] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [pinnedKeys, setPinnedKeys] = useState<SensorKey[]>(readInitialPinnedKeys);
  const [activeTabKey, setActiveTabKey] = useState<SensorKey | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

  const sensorList = useMemo(
    () => Object.values(sensors).sort((a, b) => a.key.localeCompare(b.key)),
    [sensors],
  );

  const devices = useMemo(() => {
    const unique = new Set(sensorList.map((s) => s.latest.device_id));
    return Array.from(unique).sort();
  }, [sensorList]);

  const sensorTypes = useMemo(() => {
    const unique = new Set(sensorList.map((s) => s.latest.sensor_type));
    return Array.from(unique).sort();
  }, [sensorList]);

  const counts = useMemo(() => {
    let online = 0;
    let attention = 0;

    for (const s of sensorList) {
      const freshness = getFreshnessState(s.latest.received_at, nowMs);
      const isUnavailable = s.latest.value === null || s.latest.quality !== 'ok';
      if (freshness === 'ONLINE' && !isUnavailable) {
        online += 1;
      } else {
        attention += 1;
      }
    }

    return {
      total: sensorList.length,
      nodes: devices.length,
      online,
      attention,
    };
  }, [sensorList, devices.length, nowMs]);

  const filteredSensors = useMemo(() => {
    return sensorList.filter((s) => {
      if (selectedDevice !== 'all' && s.latest.device_id !== selectedDevice) {
        return false;
      }
      if (selectedType !== 'all' && s.latest.sensor_type !== selectedType) {
        return false;
      }
      if (statusFilter !== 'all') {
        const freshness = getFreshnessState(s.latest.received_at, nowMs);
        const isUnavailable = s.latest.value === null || s.latest.quality !== 'ok';
        const isHealthy = freshness === 'ONLINE' && !isUnavailable;
        if (statusFilter === 'online' && !isHealthy) return false;
        if (statusFilter === 'attention' && isHealthy) return false;
      }
      return true;
    });
  }, [sensorList, selectedDevice, selectedType, statusFilter, nowMs]);

  const pinnedTabs = useMemo(() => {
    return pinnedKeys
      .map((key) => sensors[key])
      .filter((s): s is SensorSeries => Boolean(s));
  }, [pinnedKeys, sensors]);

  const pinnedSet = useMemo(() => new Set(pinnedTabs.map((t) => t.key)), [pinnedTabs]);

  const resolvedActiveTabKey: SensorKey | null = useMemo(() => {
    if (pinnedTabs.length === 0) return null;
    if (activeTabKey && pinnedSet.has(activeTabKey)) return activeTabKey;
    return pinnedTabs[0].key;
  }, [pinnedTabs, activeTabKey, pinnedSet]);

  const handlePinSensor = (key: SensorKey) => {
    setPinnedKeys((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      savePinnedKeys(next);
      return next;
    });
    setActiveTabKey(key);
  };

  const handleCloseTab = (key: SensorKey) => {
    setPinnedKeys((prev) => {
      const idx = prev.indexOf(key);
      const next = prev.filter((k) => k !== key);
      savePinnedKeys(next);

      if (activeTabKey === key) {
        const fallback = next[Math.min(idx, next.length - 1)] ?? null;
        setActiveTabKey(fallback);
      }
      return next;
    });
  };

  const hasActiveFilter =
    selectedDevice !== 'all' || selectedType !== 'all' || statusFilter !== 'all';

  const resetFilters = () => {
    setSelectedDevice('all');
    setSelectedType('all');
    setStatusFilter('all');
    setSidebarOpen(false);
  };

  return (
    <div className="console-shell">
      <header className="global-nav">
        <div className="global-nav-left">
          <button
            type="button"
            className="nav-menu-btn"
            aria-label="Toggle navigation"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect y="2" width="16" height="1.8" rx="0.9" />
              <rect y="7.1" width="16" height="1.8" rx="0.9" />
              <rect y="12.2" width="16" height="1.8" rx="0.9" />
            </svg>
          </button>

          <a
            href="#top"
            className="console-brand"
            onClick={(e) => {
              e.preventDefault();
              resetFilters();
            }}
          >
            <span className="brand-mark">mst</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-service">Telemetry</span>
          </a>
        </div>

        <div className="global-nav-right">
          <span className={`nav-ws-status ws-${wsStatus}`}>
            <span className="status-dot" aria-hidden="true" />
            {wsStatus === 'live' ? 'Live' : wsStatus}
          </span>
        </div>
      </header>

      <div className="console-body">
        {sidebarOpen && (
          <div
            className="sidebar-backdrop"
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside className={`console-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
          <div className="sidebar-header">
            <span className="sidebar-title">Telemetry Console</span>
            <button
              type="button"
              className="sidebar-close"
              aria-label="Close navigation"
              onClick={() => setSidebarOpen(false)}
            >
              ×
            </button>
          </div>

          <nav className="sidebar-nav" aria-label="Console navigation">
            <div className="sidebar-section">
              <button
                type="button"
                className={`sidebar-link ${!hasActiveFilter ? 'is-active' : ''}`}
                onClick={resetFilters}
              >
                Overview
              </button>
            </div>

            <div className="sidebar-section">
              <div className="sidebar-heading">Nodes ({devices.length})</div>
              {devices.length === 0 ? (
                <div className="sidebar-empty">No active nodes</div>
              ) : (
                devices.map((deviceId) => (
                  <button
                    key={deviceId}
                    type="button"
                    className={`sidebar-link ${selectedDevice === deviceId ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectedDevice((cur) => (cur === deviceId ? 'all' : deviceId));
                      setSidebarOpen(false);
                    }}
                  >
                    {deviceId}
                  </button>
                ))
              )}
            </div>

            <div className="sidebar-section">
              <div className="sidebar-heading">Sensor types ({sensorTypes.length})</div>
              {sensorTypes.length === 0 ? (
                <div className="sidebar-empty">None detected</div>
              ) : (
                sensorTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`sidebar-link ${selectedType === type ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectedType((cur) => (cur === type ? 'all' : type));
                      setSidebarOpen(false);
                    }}
                  >
                    {type}
                  </button>
                ))
              )}
            </div>
          </nav>

          <div className="sidebar-footer">
            <div className="sidebar-health-row">
              <span className="sidebar-health-label">Stream</span>
              <span className={`status-inline status-${wsStatus}`}>
                <span className="status-dot" aria-hidden="true" />
                {wsStatus.toUpperCase()}
              </span>
            </div>
            <div className="sidebar-health-row">
              <span className="sidebar-health-label">Snapshot</span>
              <span className="sidebar-health-value">
                {snapshotMissing ? 'Not wired' : 'Ready'}
              </span>
            </div>
            <div className="sidebar-health-note">
              Online &le; {ONLINE_THRESHOLD_MS / 1000}s · Stale &le; {STALE_THRESHOLD_MS / 1000}s
            </div>
          </div>
        </aside>

        <main className="console-main" id="top">
          {error && (
            <div className="console-alert alert-error" role="alert">
              <strong>Connection error:</strong> {error}
            </div>
          )}

          {snapshotMissing && sensorList.length === 0 && (
            <div className="console-alert alert-info">
              <code>GET /sensors/latest</code> is not active yet. Listening live on <code>/ws</code>.
            </div>
          )}

          <section className="console-panel">
            <header className="panel-header">
              <h2>Resources</h2>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void refreshSnapshot()}
              >
                Sync
              </button>
            </header>

            <div className="panel-body">
              <div className="resource-grid">
                <button
                  type="button"
                  className={`resource-tile ${statusFilter === 'all' ? 'is-selected' : ''}`}
                  onClick={() => setStatusFilter('all')}
                >
                  <span className="tile-label">Sensors</span>
                  <span className="tile-count">{counts.total}</span>
                </button>
                <button
                  type="button"
                  className={`resource-tile ${statusFilter === 'online' ? 'is-selected' : ''}`}
                  onClick={() =>
                    setStatusFilter((cur) => (cur === 'online' ? 'all' : 'online'))
                  }
                >
                  <span className="tile-label">Online</span>
                  <span className="tile-count count-online">{counts.online}</span>
                </button>
                <button
                  type="button"
                  className={`resource-tile ${statusFilter === 'attention' ? 'is-selected' : ''}`}
                  onClick={() =>
                    setStatusFilter((cur) => (cur === 'attention' ? 'all' : 'attention'))
                  }
                >
                  <span className="tile-label">Attention</span>
                  <span className={`tile-count ${counts.attention > 0 ? 'count-stale' : ''}`}>
                    {counts.attention}
                  </span>
                </button>
                <div className="resource-tile is-static">
                  <span className="tile-label">Nodes</span>
                  <span className="tile-count">{counts.nodes}</span>
                </div>
              </div>
            </div>
          </section>

          {pinnedTabs.length > 0 && resolvedActiveTabKey && (
            <PinnedSensorPanel
              tabs={pinnedTabs}
              activeKey={resolvedActiveTabKey}
              nowMs={nowMs}
              onSelectTab={setActiveTabKey}
              onCloseTab={handleCloseTab}
            />
          )}

          <section className="console-panel">
            <header className="panel-header">
              <div className="panel-header-group">
                <h2>Live sensors ({filteredSensors.length})</h2>
                {filteredSensors.length > 0 && (
                  <span className="panel-hint">Click any sensor to open a tab</span>
                )}
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={resetFilters}
                >
                  Reset filters
                </button>
              )}
            </header>

            <div className="panel-body">
              {filteredSensors.length === 0 ? (
                <div className="empty-state">
                  <h3>Waiting for telemetry</h3>
                  <p>
                    Start the bridge or POST a record to <code>/telemetry</code>. New sensors appear automatically.
                  </p>
                </div>
              ) : (
                <div className="sensor-grid">
                  {filteredSensors.map((series) => (
                    <SensorCard
                      key={series.key}
                      series={series}
                      nowMs={nowMs}
                      isPinned={pinnedSet.has(series.key)}
                      onPin={() => handlePinSensor(series.key)}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
