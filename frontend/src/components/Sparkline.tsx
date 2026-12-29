import type { TelemetryRecord } from '../types/telemetry';

interface SparklineProps {
  history: TelemetryRecord[];
  unit: string;
  height?: number;
}

const WIDTH = 360;
const PAD_X = 8;
const PAD_Y = 10;

export function Sparkline({ history, unit, height = 64 }: SparklineProps) {
  const numericValues = history
    .map((r) => r.value)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (numericValues.length === 0) {
    return (
      <div
        className="sparkline-empty"
        style={{ height }}
        aria-label="No numeric readings yet"
      >
        No numeric history
      </div>
    );
  }

  const rawMin = Math.min(...numericValues);
  const rawMax = Math.max(...numericValues);
  const span = rawMax - rawMin || 1;
  const count = history.length;

  const mapX = (index: number) => {
    if (count <= 1) return WIDTH - PAD_X;
    return PAD_X + (index / (count - 1)) * (WIDTH - PAD_X * 2);
  };

  const mapY = (val: number) => {
    const normalized = (val - rawMin) / span;
    return height - PAD_Y - normalized * (height - PAD_Y * 2);
  };

  // Split into contiguous valid segments so null (unavailable) readings create visible gaps.
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];

  history.forEach((rec, idx) => {
    if (typeof rec.value === 'number' && Number.isFinite(rec.value)) {
      current.push({ x: mapX(idx), y: mapY(rec.value) });
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  });
  if (current.length > 0) {
    segments.push(current);
  }

  const lastSegment = segments[segments.length - 1];
  const lastPoint = lastSegment ? lastSegment[lastSegment.length - 1] : null;

  return (
    <div className="sparkline-wrap">
      <svg
        className="sparkline-svg"
        style={{ height }}
        viewBox={`0 0 ${WIDTH} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Rolling chart from ${rawMin} to ${rawMax} ${unit}`}
      >
        <line
          x1={PAD_X}
          y1={height - PAD_Y}
          x2={WIDTH - PAD_X}
          y2={height - PAD_Y}
          className="sparkline-baseline"
        />
        {segments.map((seg, idx) => {
          const points = seg.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          return (
            <polyline
              key={idx}
              fill="none"
              points={points}
              className="sparkline-line"
            />
          );
        })}
        {lastPoint && (
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r="3.4"
            className="sparkline-dot"
          />
        )}
      </svg>
      <div className="sparkline-bounds">
        <span>min {rawMin}</span>
        <span>{history.length} pts</span>
        <span>max {rawMax}</span>
      </div>
    </div>
  );
}
