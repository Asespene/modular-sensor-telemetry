import { useMemo, useState } from 'react';
import {
  formatRelativeAge,
  getFreshnessState,
  type SensorKey,
  type SensorSeries,
} from '../types/telemetry';
import {
  computeSensorDiagnostics,
  evaluateSpec,
  exportHistoryAsCsv,
  exportHistoryAsNdjson,
  type SpecBounds,
} from '../utils/sensorDiagnostics';
import { Sparkline } from './Sparkline';

interface PinnedSensorPanelProps {
  tabs: SensorSeries[];
  activeKey: SensorKey;
  nowMs: number;
  onSelectTab: (key: SensorKey) => void;
  onCloseTab: (key: SensorKey) => void;
}

function formatNumber(value: number | null): string {
  if (value === null || Number.isNaN(value)) return 'Unavailable';
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatUptime(uptimeMs: number): string {
  const totalSec = Math.floor(uptimeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

interface SensorDetailPaneProps {
  series: SensorSeries;
  nowMs: number;
  specBounds: SpecBounds;
  onSpecChange: (bounds: SpecBounds) => void;
  compact?: boolean;
}

function SensorDetailPane({
  series,
  nowMs,
  specBounds,
  onSpecChange,
  compact = false,
}: SensorDetailPaneProps) {
  const { latest, history } = series;
  const freshness = getFreshnessState(latest.received_at, nowMs);
  const relativeAge = formatRelativeAge(latest.received_at, nowMs);
  const isUnavailable = latest.value === null || latest.quality !== 'ok';
  const diag = useMemo(() => computeSensorDiagnostics(history), [history]);
  const specStatus = evaluateSpec(latest.value, specBounds);

  return (
    <div className={`pinned-pane ${compact ? 'is-compact' : ''}`}>
      <div className="pinned-pane-head">
        <div className="pinned-header-title">
          <h2>{latest.sensor_id}</h2>
          <span className="sensor-meta-chip">
            {latest.device_id} · {latest.sensor_type} · {latest.metric}
          </span>
        </div>

        <div className="pinned-header-actions">
          {specStatus !== 'unset' && (
            <span className={`spec-badge spec-${specStatus}`}>
              {specStatus === 'pass' ? 'IN SPEC' : 'OUT OF SPEC'}
            </span>
          )}
          <span className={`status-inline status-${freshness.toLowerCase()}`}>
            <span className="status-dot" aria-hidden="true" />
            {freshness}
          </span>
          <span
            className={`quality-tag ${latest.quality === 'ok' ? 'quality-ok' : 'quality-bad'}`}
          >
            {latest.quality}
          </span>
        </div>
      </div>

      <div className="pinned-body">
        <div className="pinned-metric-col">
          <div className="pinned-reading-row">
            <div className={`pinned-value ${isUnavailable ? 'is-unavailable' : ''}`}>
              {formatNumber(latest.value)}
            </div>
            {!isUnavailable && <span className="pinned-unit">{latest.unit}</span>}
          </div>

          <div className="spec-inputs" aria-label="Expected value bounds">
            <label>
              <span>Min spec</span>
              <input
                type="number"
                step="any"
                placeholder="—"
                value={specBounds.min}
                onChange={(e) => onSpecChange({ ...specBounds, min: e.target.value })}
              />
            </label>
            <label>
              <span>Max spec</span>
              <input
                type="number"
                step="any"
                placeholder="—"
                value={specBounds.max}
                onChange={(e) => onSpecChange({ ...specBounds, max: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="pinned-chart-col">
          <Sparkline history={history} unit={latest.unit} height={compact ? 96 : 124} />
        </div>
      </div>

      <div className="diag-grid">
        <div className="diag-group">
          <div className="diag-group-title">Link &amp; Reboot Diagnostics</div>
          <dl className="diag-stats">
            <div>
              <dt>Rate</dt>
              <dd>{diag.rateHz === null ? '—' : `${diag.rateHz.toFixed(2)} Hz`}</dd>
            </div>
            <div>
              <dt>Jitter</dt>
              <dd>{diag.jitterMs === null ? '—' : `±${Math.round(diag.jitterMs)} ms`}</dd>
            </div>
            <div>
              <dt>Dropped</dt>
              <dd className={diag.droppedPackets > 0 ? 'metric-warn' : ''}>
                {diag.droppedPackets}
              </dd>
            </div>
            <div>
              <dt>Reboots</dt>
              <dd className={diag.rebootCount > 0 ? 'metric-bad' : ''}>
                {diag.rebootCount}
              </dd>
            </div>
            <div>
              <dt>Availability</dt>
              <dd className={diag.availabilityPct < 95 ? 'metric-warn' : ''}>
                {diag.availabilityPct.toFixed(0)}%
              </dd>
            </div>
            <div>
              <dt>Uptime</dt>
              <dd>{formatUptime(latest.uptime_ms)}</dd>
            </div>
          </dl>
        </div>

        <div className="diag-group">
          <div className="diag-group-title">Signal Noise &amp; Range</div>
          <dl className="diag-stats">
            <div>
              <dt>Min / Max</dt>
              <dd>
                {diag.min === null ? '—' : `${formatNumber(diag.min)} / ${formatNumber(diag.max)}`}
              </dd>
            </div>
            <div>
              <dt>Avg</dt>
              <dd>{diag.avg === null ? '—' : diag.avg.toFixed(1)}</dd>
            </div>
            <div>
              <dt>Peak-to-Peak</dt>
              <dd>{diag.peakToPeak === null ? '—' : formatNumber(diag.peakToPeak)}</dd>
            </div>
            <div>
              <dt>Noise (σ)</dt>
              <dd>{diag.stdDev === null ? '—' : `±${diag.stdDev.toFixed(2)}`}</dd>
            </div>
            <div>
              <dt>Rate (Δ/s)</dt>
              <dd>
                {diag.deltaPerSec === null
                  ? '—'
                  : `${diag.deltaPerSec >= 0 ? '+' : ''}${diag.deltaPerSec.toFixed(1)}`}
              </dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{relativeAge}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

export function PinnedSensorPanel({
  tabs,
  activeKey,
  nowMs,
  onSelectTab,
  onCloseTab,
}: PinnedSensorPanelProps) {
  const [pausedSeries, setPausedSeries] = useState<SensorSeries | null>(null);
  const [showPackets, setShowPackets] = useState<boolean>(false);
  const [splitCompare, setSplitCompare] = useState<boolean>(false);
  const [specMap, setSpecMap] = useState<Record<SensorKey, SpecBounds>>({});

  const liveActive = tabs.find((t) => t.key === activeKey) ?? tabs[0];
  if (!liveActive) return null;

  const isPaused = pausedSeries !== null && pausedSeries.key === liveActive.key;
  const displayedPrimary = isPaused ? pausedSeries : liveActive;
  const secondaryTab =
    splitCompare && tabs.length >= 2
      ? tabs.find((t) => t.key !== liveActive.key) ?? null
      : null;

  const getSpec = (key: SensorKey): SpecBounds => specMap[key] ?? { min: '', max: '' };
  const updateSpec = (key: SensorKey, bounds: SpecBounds) => {
    setSpecMap((prev) => ({ ...prev, [key]: bounds }));
  };

  const togglePause = () => {
    if (isPaused) {
      setPausedSeries(null);
    } else {
      setPausedSeries({
        ...liveActive,
        history: [...liveActive.history],
      });
    }
  };

  const recentPackets = displayedPrimary.history.slice(-20).reverse();

  return (
    <section className="console-panel pinned-panel" aria-label="Pinned sensors">
      <div className="pinned-tabs-bar" role="tablist" aria-label="Pinned sensor tabs">
        {tabs.map((tab) => {
          const isActive = tab.key === liveActive.key;
          const tabFreshness = getFreshnessState(tab.latest.received_at, nowMs);
          const compactVal =
            tab.latest.value === null ? 'N/A' : formatNumber(tab.latest.value);

          return (
            <div
              key={tab.key}
              className={`pinned-tab ${isActive ? 'is-active' : ''}`}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => {
                setPausedSeries(null);
                onSelectTab(tab.key);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPausedSeries(null);
                  onSelectTab(tab.key);
                }
              }}
            >
              <span
                className={`status-dot tab-dot status-${tabFreshness.toLowerCase()}`}
                aria-hidden="true"
              />
              <span className="tab-name">{tab.latest.sensor_id}</span>
              <span className="tab-val">{compactVal}</span>
              <button
                type="button"
                className="tab-close-btn"
                aria-label={`Close ${tab.latest.sensor_id} tab`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (pausedSeries?.key === tab.key) setPausedSeries(null);
                  onCloseTab(tab.key);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      <div className="pinned-toolbar">
        <div className="toolbar-group">
          <button
            type="button"
            className={`btn-secondary ${isPaused ? 'is-active-tool' : ''}`}
            onClick={togglePause}
          >
            {isPaused ? 'Resume stream' : 'Pause'}
          </button>
          {tabs.length >= 2 && (
            <button
              type="button"
              className={`btn-secondary ${splitCompare ? 'is-active-tool' : ''}`}
              onClick={() => setSplitCompare((s) => !s)}
            >
              {splitCompare ? 'Single view' : 'Split compare'}
            </button>
          )}
          <button
            type="button"
            className={`btn-secondary ${showPackets ? 'is-active-tool' : ''}`}
            onClick={() => setShowPackets((s) => !s)}
          >
            {showPackets ? 'Hide log' : `Packet log (${displayedPrimary.history.length})`}
          </button>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              exportHistoryAsCsv(displayedPrimary.latest.sensor_id, displayedPrimary.history)
            }
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              exportHistoryAsNdjson(displayedPrimary.latest.sensor_id, displayedPrimary.history)
            }
          >
            Export NDJSON
          </button>
        </div>
      </div>

      {isPaused && (
        <div className="paused-banner">
          Stream frozen on seq #{displayedPrimary.latest.sequence} (live latest is seq #{liveActive.latest.sequence}). Click <strong>Resume stream</strong> to catch up.
        </div>
      )}

      <div className={`panel-body ${secondaryTab ? 'split-compare-grid' : ''}`}>
        <SensorDetailPane
          series={displayedPrimary}
          nowMs={nowMs}
          specBounds={getSpec(displayedPrimary.key)}
          onSpecChange={(b) => updateSpec(displayedPrimary.key, b)}
          compact={Boolean(secondaryTab)}
        />
        {secondaryTab && (
          <SensorDetailPane
            series={secondaryTab}
            nowMs={nowMs}
            specBounds={getSpec(secondaryTab.key)}
            onSpecChange={(b) => updateSpec(secondaryTab.key, b)}
            compact
          />
        )}
      </div>

      {showPackets && (
        <div className="packet-log-section">
          <div className="packet-log-header">
            <span>Recent packets — {displayedPrimary.latest.sensor_id} (newest first)</span>
          </div>
          <div className="packet-table-wrap">
            <table className="packet-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Seq</th>
                  <th>Uptime</th>
                  <th>Value</th>
                  <th>Quality</th>
                </tr>
              </thead>
              <tbody>
                {recentPackets.map((rec, idx) => (
                  <tr key={`${rec.received_at}-${rec.sequence}-${idx}`}>
                    <td>{formatClock(rec.received_at)}</td>
                    <td>#{rec.sequence}</td>
                    <td>{formatUptime(rec.uptime_ms)}</td>
                    <td>{formatNumber(rec.value)} {rec.value !== null ? rec.unit : ''}</td>
                    <td>
                      <span
                        className={`quality-tag ${rec.quality === 'ok' ? 'quality-ok' : 'quality-bad'}`}
                      >
                        {rec.quality}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
