import type { TelemetryRecord } from '../types/telemetry';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';

export interface SnapshotResult {
  records: TelemetryRecord[];
  endpointMissing: boolean;
}

export async function fetchLatestAll(signal?: AbortSignal): Promise<SnapshotResult> {
  const response = await fetch(`${API_BASE}/sensors/latest`, { signal });

  if (response.status === 404) {
    return { records: [], endpointMissing: true };
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch latest sensors (${response.status})`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Expected /sensors/latest to return a JSON array');
  }

  return { records: data as TelemetryRecord[], endpointMissing: false };
}

export async function fetchSensorHistory(
  deviceId: string,
  sensorId: string,
  limit = 40,
  signal?: AbortSignal,
): Promise<TelemetryRecord[]> {
  const url = `${API_BASE}/devices/${encodeURIComponent(deviceId)}/sensors/${encodeURIComponent(sensorId)}/history?limit=${limit}`;
  const response = await fetch(url, { signal });

  if (response.status === 404) {
    return [];
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch history (${response.status})`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    return [];
  }

  // Backend returns newest-first (ORDER BY id DESC); reverse to chronological order for charts.
  return (data as TelemetryRecord[]).slice().reverse();
}

export function buildWebSocketUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit) {
    return explicit;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
