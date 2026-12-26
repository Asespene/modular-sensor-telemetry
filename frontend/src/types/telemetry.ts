export type TelemetryQuality = 'ok' | 'unavailable' | (string & {});

export interface TelemetryRecord {
  schema_version: number;
  device_id: string;
  sequence: number;
  uptime_ms: number;
  sensor_id: string;
  sensor_type: string;
  metric: string;
  unit: string;
  quality: TelemetryQuality;
  received_at: string;
  value: number | null;
}

export type SensorKey = `${string}:${string}`;

export type FreshnessState = 'ONLINE' | 'STALE' | 'OFFLINE';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'disconnected';

export interface SensorSeries {
  key: SensorKey;
  latest: TelemetryRecord;
  history: TelemetryRecord[];
}

/**
 * Freshness thresholds tied to the baseline 1 Hz (1000 ms) sensor send interval:
 * - ONLINE:  <= 5s  (up to 5 missed intervals)
 * - STALE:   > 5s and <= 15s (6-15 missed intervals)
 * - OFFLINE: > 15s  (> 15 missed intervals)
 */
export const SEND_INTERVAL_MS = 1000;
export const ONLINE_THRESHOLD_MS = 5 * SEND_INTERVAL_MS;
export const STALE_THRESHOLD_MS = 15 * SEND_INTERVAL_MS;
export const MAX_HISTORY_POINTS = 60;

export function makeSensorKey(deviceId: string, sensorId: string): SensorKey {
  return `${deviceId}:${sensorId}`;
}

export function getFreshnessState(receivedAtIso: string, nowMs: number): FreshnessState {
  const receivedMs = Date.parse(receivedAtIso);
  if (Number.isNaN(receivedMs)) {
    return 'OFFLINE';
  }
  const ageMs = Math.max(0, nowMs - receivedMs);
  if (ageMs <= ONLINE_THRESHOLD_MS) {
    return 'ONLINE';
  }
  if (ageMs <= STALE_THRESHOLD_MS) {
    return 'STALE';
  }
  return 'OFFLINE';
}

export function formatRelativeAge(receivedAtIso: string, nowMs: number): string {
  const receivedMs = Date.parse(receivedAtIso);
  if (Number.isNaN(receivedMs)) {
    return 'unknown';
  }
  const ageSec = Math.max(0, Math.floor((nowMs - receivedMs) / 1000));
  if (ageSec < 1) return 'just now';
  if (ageSec < 60) return `${ageSec}s ago`;
  const mins = Math.floor(ageSec / 60);
  if (mins < 60) return `${mins}m ${ageSec % 60}s ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}
