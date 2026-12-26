import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildWebSocketUrl,
  fetchLatestAll,
  fetchSensorHistory,
} from '../api/telemetryClient';
import {
  MAX_HISTORY_POINTS,
  makeSensorKey,
  type ConnectionStatus,
  type SensorKey,
  type SensorSeries,
  type TelemetryRecord,
} from '../types/telemetry';

export interface TelemetryStreamState {
  sensors: Record<SensorKey, SensorSeries>;
  wsStatus: ConnectionStatus;
  snapshotMissing: boolean;
  error: string | null;
  nowMs: number;
  refreshSnapshot: () => Promise<void>;
}

function isTelemetryRecord(value: unknown): value is TelemetryRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.device_id === 'string' &&
    typeof candidate.sensor_id === 'string' &&
    typeof candidate.sensor_type === 'string' &&
    typeof candidate.received_at === 'string'
  );
}

export function useTelemetryStream(): TelemetryStreamState {
  const [sensors, setSensors] = useState<Record<SensorKey, SensorSeries>>({});
  const [wsStatus, setWsStatus] = useState<ConnectionStatus>('connecting');
  const [snapshotMissing, setSnapshotMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const mountedRef = useRef(true);

  const loadSnapshot = useCallback(async (signal?: AbortSignal) => {
    try {
      const { records, endpointMissing } = await fetchLatestAll(signal);
      if (!mountedRef.current) return;

      setSnapshotMissing(endpointMissing);
      setError(null);

      if (records.length === 0) return;

      setSensors((prev) => {
        const next = { ...prev };
        for (const rec of records) {
          const key = makeSensorKey(rec.device_id, rec.sensor_id);
          const existing = next[key];
          next[key] = {
            key,
            latest: rec,
            history: existing ? existing.history : [rec],
          };
        }
        return next;
      });

      await Promise.all(
        records.map(async (rec) => {
          try {
            const history = await fetchSensorHistory(
              rec.device_id,
              rec.sensor_id,
              MAX_HISTORY_POINTS,
              signal,
            );
            if (!mountedRef.current || history.length === 0) return;
            const key = makeSensorKey(rec.device_id, rec.sensor_id);
            setSensors((prev) => {
              const current = prev[key];
              if (!current) return prev;
              return {
                ...prev,
                [key]: {
                  ...current,
                  history: history.slice(-MAX_HISTORY_POINTS),
                },
              };
            });
          } catch {
            // Individual history fetch failures should not break live streaming.
          }
        }),
      );
    } catch (err) {
      if (signal?.aborted || !mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to reach backend');
    }
  }, []);

  // Tick every second so ONLINE -> STALE -> OFFLINE transitions update without new packets.
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Initial REST snapshot + auto-reconnecting WebSocket subscription.
  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    void loadSnapshot(controller.signal);

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (!mountedRef.current) return;
      setWsStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      ws = new WebSocket(buildWebSocketUrl());

      ws.onopen = () => {
        if (!mountedRef.current) return;
        attempt = 0;
        setWsStatus('live');
        setError(null);
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const parsed: unknown = JSON.parse(String(event.data));
          if (!isTelemetryRecord(parsed)) return;

          const key = makeSensorKey(parsed.device_id, parsed.sensor_id);
          setSensors((prev) => {
            const existing = prev[key];
            const prevHistory = existing ? existing.history : [];
            const nextHistory = [...prevHistory, parsed].slice(-MAX_HISTORY_POINTS);
            return {
              ...prev,
              [key]: {
                key,
                latest: parsed,
                history: nextHistory,
              },
            };
          });
        } catch {
          // Ignore malformed frames.
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setWsStatus('reconnecting');
        attempt += 1;
        const delayMs = Math.min(5000, 1000 * Math.pow(2, Math.min(attempt - 1, 3)));
        reconnectTimer = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      mountedRef.current = false;
      controller.abort();
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      ws?.close();
    };
  }, [loadSnapshot]);

  const refreshSnapshot = useCallback(async () => {
    await loadSnapshot();
  }, [loadSnapshot]);

  return {
    sensors,
    wsStatus,
    snapshotMissing,
    error,
    nowMs,
    refreshSnapshot,
  };
}
