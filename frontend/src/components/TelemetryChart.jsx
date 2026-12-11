function getPointColor(status, fallbackColor) {
  const normalized = String(status || '').toUpperCase();
  if (['BURST', 'RED', 'CRITICAL'].includes(normalized)) return '#b91c1c';
  if (['LEAK', 'AMBER', 'WARNING'].includes(normalized)) return '#b45309';
  return fallbackColor;
}

export default function TelemetryChart({ readings = [], maxFlowLimit = 60 }) {
  // API returns newest-first; reverse so time moves left-to-right
  const ordered = [...readings].reverse();

  const width = 760;
  const height = 220;
  const padLeft = 48;
  const padRight = 48;
  const padTop = 20;
  const padBottom = 34;

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const maxPressure = Math.max(
    4,
    ...ordered.map((r) => Number(r.pressure_bar) || 0)
  );
  const maxFlow = Math.max(
    Number(maxFlowLimit) + 15 || 80,
    ...ordered.map((r) => Number(r.flow_rate_lpm) || 0)
  );

  const getX = (idx) => {
    if (ordered.length <= 1) return padLeft + plotWidth / 2;
    return padLeft + (idx / (ordered.length - 1)) * plotWidth;
  };

  const getPressureY = (bar) => {
    const ratio = Math.min(Math.max((Number(bar) || 0) / maxPressure, 0), 1);
    return padTop + plotHeight - ratio * plotHeight;
  };

  const getFlowY = (lpm) => {
    const ratio = Math.min(Math.max((Number(lpm) || 0) / maxFlow, 0), 1);
    return padTop + plotHeight - ratio * plotHeight;
  };

  const pressurePoints = ordered
    .map((r, i) => `${getX(i).toFixed(1)},${getPressureY(r.pressure_bar).toFixed(1)}`)
    .join(' ');

  const flowPoints = ordered
    .map((r, i) => `${getX(i).toFixed(1)},${getFlowY(r.flow_rate_lpm).toFixed(1)}`)
    .join(' ');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <section
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-earth)',
        borderRadius: '6px',
        padding: '1rem 1.15rem',
      }}
    >
      {/* Header & Series Legend */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '0.75rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '0.92rem', fontWeight: 700 }}>
            Mainline Pressure &amp; Discharge Trend
          </h2>
          <p style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
            Last {ordered.length} recorded sensor pulses (oldest → newest)
          </p>
        </div>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.75rem', fontWeight: 600 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--soil-terracotta)' }}>
            <span
              style={{
                width: '12px',
                height: '3px',
                backgroundColor: 'var(--soil-terracotta)',
                display: 'inline-block',
              }}
            />
            Pressure (BAR)
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--crop-green)' }}>
            <span
              style={{
                width: '12px',
                height: '3px',
                backgroundColor: 'var(--crop-green)',
                display: 'inline-block',
              }}
            />
            Discharge (L/MIN)
          </span>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div
          style={{
            backgroundColor: 'var(--bg-tint)',
            border: '1px dashed var(--border-strong)',
            borderRadius: '4px',
            padding: '2rem 1rem',
            textAlign: 'center',
            fontSize: '0.82rem',
            color: 'var(--ink-secondary)',
          }}
        >
          No readings to plot yet. Use the simulator buttons below to generate trend points.
        </div>
      ) : (
        <div style={{ width: '100%', overflowX: 'auto' }}>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: '100%', height: 'auto', minWidth: '520px', display: 'block' }}
            role="img"
            aria-label="Mainline pressure and irrigation discharge line chart"
          >
            {/* Horizontal Gridlines & Dual Y-Axis Labels */}
            {gridTicks.map((tick) => {
              const y = padTop + plotHeight - tick * plotHeight;
              const pressureLabel = (tick * maxPressure).toFixed(1);
              const flowLabel = Math.round(tick * maxFlow);

              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e5dfd2"
                    strokeWidth="1"
                  />
                  {/* Left Axis: Pressure (BAR) */}
                  <text
                    x={padLeft - 8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="#9c522b"
                  >
                    {pressureLabel}
                  </text>
                  {/* Right Axis: Discharge (L/MIN) */}
                  <text
                    x={width - padRight + 8}
                    y={y + 3}
                    textAnchor="start"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="#1e4d35"
                  >
                    {flowLabel}
                  </text>
                </g>
              );
            })}

            {/* Axis Titles */}
            <text
              x={padLeft - 8}
              y={11}
              textAnchor="end"
              fontSize="9"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
              fill="#9c522b"
            >
              BAR
            </text>
            <text
              x={width - padRight + 8}
              y={11}
              textAnchor="start"
              fontSize="9"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
              fill="#1e4d35"
            >
              L/MIN
            </text>

            {/* Discharge Line (Crop Green) */}
            {ordered.length > 1 && (
              <polyline
                fill="none"
                stroke="#1e4d35"
                strokeWidth="2.2"
                strokeDasharray="5 3"
                points={flowPoints}
              />
            )}

            {/* Pressure Line (Soil Terracotta) */}
            {ordered.length > 1 && (
              <polyline
                fill="none"
                stroke="#9c522b"
                strokeWidth="2.5"
                points={pressurePoints}
              />
            )}

            {/* Data Points & X-Axis Timestamps */}
            {ordered.map((r, i) => {
              const cx = getX(i);
              const cyPressure = getPressureY(r.pressure_bar);
              const cyFlow = getFlowY(r.flow_rate_lpm);
              const showTimeLabel =
                ordered.length <= 6 ||
                i === 0 ||
                i === ordered.length - 1 ||
                i % Math.ceil(ordered.length / 5) === 0;

              return (
                <g key={r.id || i}>
                  <circle
                    cx={cx}
                    cy={cyFlow}
                    r="3.5"
                    fill={getPointColor(r.status, '#1e4d35')}
                  />
                  <circle
                    cx={cx}
                    cy={cyPressure}
                    r="4"
                    fill={getPointColor(r.status, '#9c522b')}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />
                  {showTimeLabel && r.recorded_at && (
                    <text
                      x={cx}
                      y={height - 10}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fill="#4e5951"
                    >
                      {new Date(r.recorded_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}