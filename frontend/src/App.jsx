import { useEffect, useState, useCallback } from 'react';
import { fetchDevices } from './api/client';

function getStatusStyle(rawStatus) {
  const status = String(rawStatus || 'OFFLINE').toUpperCase();

  if (['GREEN', 'NORMAL', 'ONLINE', 'ACTIVE'].includes(status)) {
    return { label: 'NORMAL FLOW', color: 'var(--status-ok)', bg: 'var(--status-ok-bg)' };
  }
  if (['AMBER', 'LEAK', 'WARNING'].includes(status)) {
    return { label: 'SEEPAGE / LEAK', color: 'var(--status-leak)', bg: 'var(--status-leak-bg)' };
  }
  if (['RED', 'BURST', 'CRITICAL'].includes(status)) {
    return { label: 'LINE BURST', color: 'var(--status-burst)', bg: 'var(--status-burst-bg)' };
  }
  return { label: 'NODE OFFLINE', color: 'var(--status-offline)', bg: 'var(--status-offline-bg)' };
}

function App() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastSync, setLastSync] = useState(null);

  const loadDevices = useCallback(async () => {
    try {
      setError(null);
      const list = await fetchDevices();
      setDevices(list);
      setLastSync(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err.message || 'Unable to reach backend server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const primaryNode = devices[0] || null;
  const primaryNodeCode = primaryNode
    ? primaryNode.device_code || primaryNode.device_id || primaryNode.name || 'AQUA-NODE-01'
    : 'NO NODE FOUND';

  const lineStates = [
    { label: 'NORMAL FLOW', color: 'var(--status-ok)', bg: 'var(--status-ok-bg)' },
    { label: 'SEEPAGE / LEAK', color: 'var(--status-leak)', bg: 'var(--status-leak-bg)' },
    { label: 'LINE BURST', color: 'var(--status-burst)', bg: 'var(--status-burst-bg)' },
    { label: 'NODE OFFLINE', color: 'var(--status-offline)', bg: 'var(--status-offline-bg)' },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Agricultural Field Header */}
      <header
        style={{
          backgroundColor: 'var(--crop-green)',
          color: '#f8faf8',
          borderBottom: '3px solid var(--soil-terracotta)',
          padding: '0.9rem 1.5rem',
        }}
      >
        <div
          style={{
            maxWidth: '1120px',
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#a7f3d0"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
              <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
            </svg>
            <div>
              <h1 style={{ fontSize: '1.2rem', fontWeight: 700, letterSpacing: '0.03em' }}>
                A.Q.U.A.–G.R.I.D.
              </h1>
              <p style={{ fontSize: '0.78rem', color: '#d1fae5' }}>
                Agricultural Irrigation Pipeline &amp; Field Leak Telemetry
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span
              className="mono"
              style={{
                fontSize: '0.75rem',
                backgroundColor: 'var(--crop-green-dark)',
                padding: '0.3rem 0.65rem',
                borderRadius: '4px',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            >
              CLUSTER: PUNE RURAL IRRIGATION
            </span>
            <span
              className="mono"
              style={{
                fontSize: '0.75rem',
                backgroundColor: 'var(--crop-green-dark)',
                color: error ? '#fca5a5' : '#a7f3d0',
                padding: '0.3rem 0.65rem',
                borderRadius: '4px',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            >
              {error ? 'API: DISCONNECTED' : `API: CONNECTED (${apiUrl})`}
            </span>
          </div>
        </div>
      </header>

      {/* Main Farm Telemetry Console */}
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: '1120px',
          margin: '0 auto',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
        }}
      >
        {/* Connection Error Alert (shown only if backend is off) */}
        {error && (
          <div
            style={{
              backgroundColor: 'var(--status-burst-bg)',
              border: '1px solid var(--status-burst)',
              color: 'var(--status-burst)',
              padding: '0.85rem 1.1rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <span>
              <strong>Backend Unreachable:</strong> {error}. Ensure your Node server is running on{' '}
              <code className="mono">{apiUrl}</code>.
            </span>
            <button
              onClick={loadDevices}
              style={{
                backgroundColor: 'var(--status-burst)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.35rem 0.75rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Irrigation Line Flow Schematic Banner */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-earth)',
            borderLeft: '4px solid var(--soil-terracotta)',
            borderRadius: '6px',
            padding: '1rem 1.25rem',
          }}
        >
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
            <span
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--soil-terracotta)',
                letterSpacing: '0.03em',
              }}
            >
              IRRIGATION DISTRIBUTION LINE
            </span>

            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              {lineStates.map((st) => (
                <span
                  key={st.label}
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: st.color,
                    backgroundColor: st.bg,
                    padding: '0.18rem 0.5rem',
                    borderRadius: '4px',
                  }}
                >
                  {st.label}
                </span>
              ))}
            </div>
          </div>

          {/* Visual Farm Pipe Path */}
          <div
            style={{
              backgroundColor: 'var(--bg-tint)',
              border: '1px dashed var(--border-strong)',
              borderRadius: '4px',
              padding: '0.85rem 1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              fontSize: '0.82rem',
            }}
          >
            <div>
              <strong>1. Water Source</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                Canal / Borewell Pump House
              </div>
            </div>
            <span className="mono" style={{ color: 'var(--crop-green)', fontWeight: 700 }}>
              ━━━━━━▶
            </span>
            <div>
              <strong>2. Field Sensor Node</strong>
              <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--crop-green)', fontWeight: 600 }}>
                {loading ? 'Syncing /api/devices...' : primaryNodeCode}
              </div>
            </div>
            <span className="mono" style={{ color: 'var(--crop-green)', fontWeight: 700 }}>
              ━━━━━━▶
            </span>
            <div>
              <strong>3. Crop Field Lateral</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                Drip &amp; Furrow Distribution
              </div>
            </div>
          </div>
        </section>

        {/* 4 Key Irrigation Telemetry Readouts */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1rem',
          }}
        >
          {[
            {
              label: 'ACTIVE FIELD NODES',
              value: loading ? '--' : String(devices.length).padStart(2, '0'),
              unit: 'NODES',
              sub: 'Registered in Neon PostgreSQL',
            },
            {
              label: 'MAINLINE PRESSURE',
              value: '--.--',
              unit: 'BAR',
              sub: 'Target range: 1.5 – 3.5 BAR',
            },
            {
              label: 'IRRIGATION DISCHARGE',
              value: '--.--',
              unit: 'L / MIN',
              sub: 'Field water delivery rate',
            },
            {
              label: 'LEAK / BURST ALERTS',
              value: '00',
              unit: 'ACTIVE',
              sub: 'Pipeline anomaly flags',
            },
          ].map((metric) => (
            <div
              key={metric.label}
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-earth)',
                borderTop: '3px solid var(--crop-green)',
                borderRadius: '6px',
                padding: '1rem 1.15rem',
              }}
            >
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--ink-muted)',
                  letterSpacing: '0.03em',
                }}
              >
                {metric.label}
              </div>
              <div
                className="mono"
                style={{
                  fontSize: '1.65rem',
                  fontWeight: 700,
                  color: 'var(--ink-primary)',
                  margin: '0.25rem 0',
                }}
              >
                {metric.value}{' '}
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--crop-green)' }}>
                  {metric.unit}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>{metric.sub}</div>
            </div>
          ))}
        </section>

        {/* Field Sensor Node Registry Table */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-earth)',
            borderRadius: '6px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderBottom: '1px solid var(--border-earth)',
              backgroundColor: 'var(--bg-tint)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <div>
              <h2 style={{ fontSize: '0.92rem', fontWeight: 700 }}>Registered Field Sensor Nodes</h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                {lastSync ? `Last synced at ${lastSync}` : 'Fetching live node registry...'}
              </p>
            </div>

            <button
              onClick={loadDevices}
              style={{
                backgroundColor: 'var(--crop-green)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.4rem 0.85rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Refresh Nodes
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr
                  style={{
                    textAlign: 'left',
                    borderBottom: '1px solid var(--border-earth)',
                    color: 'var(--ink-muted)',
                    fontSize: '0.72rem',
                  }}
                >
                  <th style={{ padding: '0.7rem 1.15rem' }}>NODE ID</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>FIELD / LOCATION</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>LINE STATUS</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>REGISTERED / LAST SEEN</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="4" style={{ padding: '1.25rem', color: 'var(--ink-secondary)' }}>
                      Loading sensor nodes from backend...
                    </td>
                  </tr>
                ) : devices.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{ padding: '1.25rem', color: 'var(--ink-secondary)' }}>
                      No sensor nodes returned from <code className="mono">/api/devices</code>.
                    </td>
                  </tr>
                ) : (
                  devices.map((dev, idx) => {
                    const nodeCode = dev.device_code || dev.device_id || dev.name || `NODE-${idx + 1}`;
                    const location = dev.location || dev.zone || dev.description || 'Mainline Intake Sector';
                    const badge = getStatusStyle(dev.status || dev.state);
                    const timestamp = dev.last_seen || dev.updated_at || dev.created_at;

                    return (
                      <tr
                        key={dev.id || nodeCode}
                        style={{ borderBottom: '1px solid var(--border-earth)' }}
                      >
                        <td className="mono" style={{ padding: '0.8rem 1.15rem', fontWeight: 700 }}>
                          {nodeCode}
                        </td>
                        <td style={{ padding: '0.8rem 1.15rem' }}>{location}</td>
                        <td style={{ padding: '0.8rem 1.15rem' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color: badge.color,
                              backgroundColor: badge.bg,
                              padding: '0.2rem 0.55rem',
                              borderRadius: '4px',
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="mono" style={{ padding: '0.8rem 1.15rem', color: 'var(--ink-secondary)', fontSize: '0.78rem' }}>
                          {timestamp ? new Date(timestamp).toLocaleString() : 'Active Session'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;