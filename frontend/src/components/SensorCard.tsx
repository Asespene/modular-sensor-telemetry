import {
  formatRelativeAge,
  getFreshnessState,
  type SensorSeries,
} from '../types/telemetry';
import { Sparkline } from './Sparkline';

interface SensorCardProps {
  series: SensorSeries;
  nowMs: number;
  isPinned?: boolean;
  onPin?: () => void;
}

function formatReading(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return 'Unavailable';
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function SensorCard({
  series,
  nowMs,
  isPinned = false,
  onPin,
}: SensorCardProps) {
  const { latest, history } = series;
  const freshness = getFreshnessState(latest.received_at, nowMs);
  const relativeAge = formatRelativeAge(latest.received_at, nowMs);
  const isUnavailable = latest.value === null || latest.quality !== 'ok';

  return (
    <article
      className={`sensor-card freshness-${freshness.toLowerCase()} ${isPinned ? 'is-pinned' : ''} ${onPin ? 'is-clickable' : ''}`}
      onClick={onPin}
      onKeyDown={(e) => {
        if (onPin && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onPin();
        }
      }}
      role={onPin ? 'button' : undefined}
      tabIndex={onPin ? 0 : undefined}
      aria-pressed={onPin ? isPinned : undefined}
    >
      <header className="sensor-card-header">
        <div className="sensor-identity">
          <div className="sensor-id-row">
            <h3 className="sensor-id">{latest.sensor_id}</h3>
            {isPinned && <span className="pinned-tag">Pinned</span>}
          </div>
          <span className="sensor-meta-chip">
            {latest.device_id} · {latest.sensor_type}
          </span>
        </div>

        <div className="sensor-badges">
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
      </header>

      <div className="sensor-reading-row">
        <div className={`sensor-value ${isUnavailable ? 'is-unavailable' : ''}`}>
          {formatReading(latest.value)}
        </div>
        {!isUnavailable && <span className="sensor-unit">{latest.unit}</span>}
      </div>

      <Sparkline history={history} unit={latest.unit} />

      <footer className="sensor-card-footer">
        <span>{latest.metric}</span>
        <span>seq #{latest.sequence}</span>
        <span>{relativeAge}</span>
      </footer>
    </article>
  );
}
