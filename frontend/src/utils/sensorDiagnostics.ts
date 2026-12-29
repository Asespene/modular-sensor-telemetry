import type { TelemetryRecord } from '../types/telemetry';

export interface SensorDiagnostics {
  sampleCount: number;
  numericCount: number;
  rateHz: number | null;
  jitterMs: number | null;
  droppedPackets: number;
  rebootCount: number;
  availabilityPct: number;
  min: number | null;
  max: number | null;
  avg: number | null;
  peakToPeak: number | null;
  stdDev: number | null;
  deltaPerSec: number | null;
}

export interface SpecBounds {
  min: string;
  max: string;
}

export type SpecStatus = 'unset' | 'pass' | 'fail';

export function computeSensorDiagnostics(history: TelemetryRecord[]): SensorDiagnostics {
  const sampleCount = history.length;
  if (sampleCount === 0) {
    return {
      sampleCount: 0,
      numericCount: 0,
      rateHz: null,
      jitterMs: null,
      droppedPackets: 0,
      rebootCount: 0,
      availabilityPct: 0,
      min: null,
      max: null,
      avg: null,
      peakToPeak: null,
      stdDev: null,
      deltaPerSec: null,
    };
  }

  let okCount = 0;
  let droppedPackets = 0;
  let rebootCount = 0;
  const intervalsMs: number[] = [];
  const numericValues: number[] = [];

  for (let i = 0; i < history.length; i += 1) {
    const rec = history[i];
    if (rec.quality === 'ok' && typeof rec.value === 'number' && Number.isFinite(rec.value)) {
      okCount += 1;
    }
    if (typeof rec.value === 'number' && Number.isFinite(rec.value)) {
      numericValues.push(rec.value);
    }

    if (i > 0) {
      const prev = history[i - 1];
      const prevMs = Date.parse(prev.received_at);
      const currMs = Date.parse(rec.received_at);
      if (!Number.isNaN(prevMs) && !Number.isNaN(currMs) && currMs > prevMs) {
        intervalsMs.push(currMs - prevMs);
      }

      const rebooted = rec.uptime_ms < prev.uptime_ms || rec.sequence < prev.sequence;
      if (rebooted) {
        rebootCount += 1;
      } else if (rec.sequence > prev.sequence + 1) {
        droppedPackets += rec.sequence - prev.sequence - 1;
      }
    }
  }

  let rateHz: number | null = null;
  let jitterMs: number | null = null;
  if (intervalsMs.length > 0) {
    const avgInterval = intervalsMs.reduce((s, v) => s + v, 0) / intervalsMs.length;
    if (avgInterval > 0) {
      rateHz = 1000 / avgInterval;
    }
    if (intervalsMs.length > 1) {
      const variance =
        intervalsMs.reduce((s, v) => s + (v - avgInterval) ** 2, 0) / intervalsMs.length;
      jitterMs = Math.sqrt(variance);
    } else {
      jitterMs = 0;
    }
  }

  const numericCount = numericValues.length;
  let min: number | null = null;
  let max: number | null = null;
  let avg: number | null = null;
  let peakToPeak: number | null = null;
  let stdDev: number | null = null;

  if (numericCount > 0) {
    min = Math.min(...numericValues);
    max = Math.max(...numericValues);
    avg = numericValues.reduce((s, v) => s + v, 0) / numericCount;
    peakToPeak = max - min;
    if (numericCount > 1) {
      const variance =
        numericValues.reduce((s, v) => s + (v - avg!) ** 2, 0) / numericCount;
      stdDev = Math.sqrt(variance);
    } else {
      stdDev = 0;
    }
  }

  // Delta/s between the two most recent numeric readings.
  let deltaPerSec: number | null = null;
  const numericRecords = history.filter(
    (r): r is TelemetryRecord & { value: number } =>
      typeof r.value === 'number' && Number.isFinite(r.value),
  );
  if (numericRecords.length >= 2) {
    const prevRec = numericRecords[numericRecords.length - 2];
    const lastRec = numericRecords[numericRecords.length - 1];
    const dtSec = (Date.parse(lastRec.received_at) - Date.parse(prevRec.received_at)) / 1000;
    if (dtSec > 0) {
      deltaPerSec = (lastRec.value - prevRec.value) / dtSec;
    }
  }

  return {
    sampleCount,
    numericCount,
    rateHz,
    jitterMs,
    droppedPackets,
    rebootCount,
    availabilityPct: (okCount / sampleCount) * 100,
    min,
    max,
    avg,
    peakToPeak,
    stdDev,
    deltaPerSec,
  };
}

export function evaluateSpec(value: number | null, bounds?: SpecBounds): SpecStatus {
  if (!bounds) return 'unset';
  const hasMin = bounds.min.trim() !== '';
  const hasMax = bounds.max.trim() !== '';
  if (!hasMin && !hasMax) return 'unset';
  if (value === null || Number.isNaN(value)) return 'fail';

  const minNum = hasMin ? Number(bounds.min) : -Infinity;
  const maxNum = hasMax ? Number(bounds.max) : Infinity;
  if (Number.isNaN(minNum) || Number.isNaN(maxNum)) return 'unset';

  return value >= minNum && value <= maxNum ? 'pass' : 'fail';
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportHistoryAsCsv(sensorId: string, history: TelemetryRecord[]): void {
  const headers = [
    'received_at',
    'device_id',
    'sensor_id',
    'sensor_type',
    'metric',
    'unit',
    'sequence',
    'uptime_ms',
    'quality',
    'value',
  ];
  const rows = history.map((r) =>
    [
      r.received_at,
      r.device_id,
      r.sensor_id,
      r.sensor_type,
      r.metric,
      r.unit,
      String(r.sequence),
      String(r.uptime_ms),
      r.quality,
      r.value === null ? '' : String(r.value),
    ]
      .map((cell) => `"${cell.replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = [headers.join(','), ...rows].join('\n');
  triggerDownload(`${sensorId}-telemetry.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportHistoryAsNdjson(sensorId: string, history: TelemetryRecord[]): void {
  const ndjson = history.map((r) => JSON.stringify(r)).join('\n') + '\n';
  triggerDownload(`${sensorId}-telemetry.ndjson`, ndjson, 'application/x-ndjson;charset=utf-8');
}
