import { useEffect, useState, useCallback } from 'react';
import {
  fetchDevices,
  createDevice,
  fetchDeviceReadings,
  postDeviceReading,
  fetchAlerts,
  resolveAlert,
  getStoredUser,
  clearAuthSession,
} from './api/client';
import TelemetryChart from './components/TelemetryChart';
import AuthPage from './components/AuthPage';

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
  const [user, setUser] = useState(() => getStoredUser());
  const [devices, setDevices] = useState([]);
  const [selectedUid, setSelectedUid] = useState(null);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState(null);
  const [lastSync, setLastSync] = useState(null);

  // Add-Node Form State
  const [showAddNode, setShowAddNode] = useState(false);
  const [newNodeUid, setNewNodeUid] = useState('');
  const [newNodeName, setNewNodeName] = useState('');
  const [newNodeLocation, setNewNodeLocation] = useState('');
  const [newMinFlow, setNewMinFlow] = useState('5');
  const [newMaxFlow, setNewMaxFlow] = useState('60');
  const [savingNode, setSavingNode] = useState(false);
  const [nodeFormError, setNodeFormError] = useState(null);

  const [alerts, setAlerts] = useState([]);
const [resolvingId, setResolvingId] = useState(null);

const handleResolveAlert = async (alertId) => {
  try {
    setResolvingId(alertId);
    await resolveAlert(alertId);
    await loadTelemetry();
  } catch (err) {
    setError(err.message);
  } finally {
    setResolvingId(null);
  }
};

  const handleLogout = useCallback(() => {
    clearAuthSession();
    setUser(null);
    setDevices([]);
    setSelectedUid(null);
    setReadings([]);
    setError(null);
  }, []);

  const loadTelemetry = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const deviceList = await fetchDevices();
      setDevices(deviceList);

      const targetUid =
        selectedUid && deviceList.some((d) => d.device_uid === selectedUid)
          ? selectedUid
          : deviceList[0]?.device_uid || null;

      if (targetUid && targetUid !== selectedUid) {
        setSelectedUid(targetUid);
      }

      if (targetUid) {
        const latestReadings = await fetchDeviceReadings(targetUid, 20);
        setReadings(latestReadings);
      if (targetUid) {
        const latestReadings = await fetchDeviceReadings(targetUid, 20);
        setReadings(latestReadings);

        // ADD THESE TWO LINES:
        const zoneAlerts = await fetchAlerts(targetUid);
        setAlerts(zoneAlerts);
      } else {
        setReadings([]);
        setAlerts([]); // ADD THIS LINE
      }
      } else {
        setReadings([]);
      }

      setLastSync(new Date().toLocaleTimeString());
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      setError(err.message || 'Unable to reach backend server');
    } finally {
      setLoading(false);
    }
  }, [user, selectedUid, handleLogout]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    loadTelemetry();
    const intervalId = setInterval(loadTelemetry, 10000);
    return () => clearInterval(intervalId);
  }, [user, loadTelemetry]);

  if (!user) {
    return <AuthPage onAuthSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  const activeNode =
    devices.find((d) => d.device_uid === selectedUid) || devices[0] || null;
  const latestReading = readings[0] || null;
  const activeStatusBadge = getStatusStyle(latestReading?.status || activeNode?.status);

  const handleSelectZone = async (uid) => {
    if (uid === selectedUid) return;
    setSelectedUid(uid);
    try {
      const zoneReadings = await fetchDeviceReadings(uid, 20);
      setReadings(zoneReadings);
      const handleSelectZone = async (uid) => {
    if (uid === selectedUid) return;
    setSelectedUid(uid);
    try {
      const zoneReadings = await fetchDeviceReadings(uid, 20);
      setReadings(zoneReadings);

      // ADD THESE TWO LINES:
      const zoneAlerts = await fetchAlerts(uid);
      setAlerts(zoneAlerts);
    } catch (err) {
      setError(err.message);
    }
  };
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRegisterNode = async (e) => {
    e.preventDefault();
    setNodeFormError(null);
    setSavingNode(true);
    try {
      const created = await createDevice({
        device_uid: newNodeUid,
        name: newNodeName,
        location: newNodeLocation,
        min_flow_lpm: Number(newMinFlow),
        max_flow_lpm: Number(newMaxFlow),
      });
      setNewNodeUid('');
      setNewNodeName('');
      setNewNodeLocation('');
      setNewMinFlow('5');
      setNewMaxFlow('60');
      setShowAddNode(false);
      setSelectedUid(created.device_uid);
      await loadTelemetry();
    } catch (err) {
      setNodeFormError(err.message || 'Failed to register node');
    } finally {
      setSavingNode(false);
    }
  };

  const handleSimulatePulse = async (preset) => {
    if (!activeNode?.device_uid || simulating) return;
    try {
      setSimulating(true);
      const previousVolume = Number(readings[0]?.total_volume_liters) || 120;
      await postDeviceReading(activeNode.device_uid, {
        pressure_bar: preset.pressure_bar,
        flow_rate_lpm: preset.flow_rate_lpm,
        total_volume_liters: Number((previousVolume + preset.flow_rate_lpm * 0.25).toFixed(2)),
      });
      await loadTelemetry();
    } catch (err) {
      setError(err.message);
    } finally {
      setSimulating(false);
    }
  };

  const anomalyAlerts = readings.filter((r) =>
    ['LEAK', 'AMBER', 'BURST', 'RED'].includes(String(r.status).toUpperCase())
  );
  const openAlerts = alerts.filter((a) => a.status === 'OPEN');
  const resolvedAlerts = alerts.filter((a) => a.status === 'RESOLVED');
  const lineStates = [
    { label: 'NORMAL FLOW', color: 'var(--status-ok)', bg: 'var(--status-ok-bg)' },
    { label: 'SEEPAGE / LEAK', color: 'var(--status-leak)', bg: 'var(--status-leak-bg)' },
    { label: 'LINE BURST', color: 'var(--status-burst)', bg: 'var(--status-burst-bg)' },
    { label: 'NODE OFFLINE', color: 'var(--status-offline)', bg: 'var(--status-offline-bg)' },
  ];

  const inputStyle = {
    width: '100%',
    padding: '0.5rem 0.65rem',
    borderRadius: '4px',
    border: '1px solid var(--border-strong)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--ink-primary)',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.82rem',
    marginTop: '0.25rem',
  };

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

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <span
              className="mono"
              style={{
                fontSize: '0.73rem',
                backgroundColor: 'var(--crop-green-dark)',
                padding: '0.3rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            >
              CLUSTER: {user.farm_cluster || 'PUNE RURAL IRRIGATION'}
            </span>
            <span
              className="mono"
              style={{
                fontSize: '0.73rem',
                backgroundColor: 'var(--crop-green-dark)',
                color: error ? '#fca5a5' : '#a7f3d0',
                padding: '0.3rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            >
              {error ? 'API: DISCONNECTED' : `OPERATOR: ${user.full_name.toUpperCase()}`}
            </span>
            <button
              onClick={handleLogout}
              style={{
                backgroundColor: 'var(--soil-terracotta)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.32rem 0.7rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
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
              <strong>Backend Alert:</strong> {error} ({apiUrl})
            </span>
            <button
              onClick={loadTelemetry}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--soil-terracotta)',
                  letterSpacing: '0.03em',
                }}
              >
                ACTIVE IRRIGATION ZONE
              </span>
              {devices.length > 1 && (
                <select
                  aria-label="Select active irrigation node"
                  value={activeNode?.device_uid || ''}
                  onChange={(e) => handleSelectZone(e.target.value)}
                  className="mono"
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    border: '1px solid var(--border-strong)',
                    backgroundColor: 'var(--bg-tint)',
                    color: 'var(--crop-green)',
                    cursor: 'pointer',
                  }}
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.device_uid}>
                      {d.device_uid} — {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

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
              gap: '0.75rem',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <strong>2. {activeNode?.name || 'Field Sensor Node'}</strong>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: activeStatusBadge.color,
                    backgroundColor: activeStatusBadge.bg,
                    padding: '0.12rem 0.45rem',
                    borderRadius: '4px',
                  }}
                >
                  {activeStatusBadge.label}
                </span>
              </div>
              <div
                className="mono"
                style={{ fontSize: '0.75rem', color: 'var(--crop-green)', fontWeight: 600 }}
              >
                {loading
                  ? 'Syncing...'
                  : `${activeNode?.device_uid || 'NO NODE'} • ${activeNode?.location || ''}`}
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

        {/* 4 Live Irrigation Telemetry Readouts */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1rem',
          }}
        >
          {[
            {
              label: 'REGISTERED FIELD NODES',
              value: loading ? '--' : String(devices.length).padStart(2, '0'),
              unit: 'NODES',
              sub: activeNode ? `Viewing: ${activeNode.device_uid}` : 'Registered in Neon PostgreSQL',
              accent: 'var(--crop-green)',
            },
            {
              label: 'MAINLINE PRESSURE',
              value: latestReading ? Number(latestReading.pressure_bar).toFixed(2) : '--.--',
              unit: 'BAR',
              sub: 'Optimal crop range: 1.5 – 3.5 BAR',
              accent: 'var(--crop-green)',
            },
            {
              label: 'IRRIGATION DISCHARGE',
              value: latestReading ? Number(latestReading.flow_rate_lpm).toFixed(2) : '--.--',
              unit: 'L / MIN',
              sub: activeNode
                ? `Thresholds: ${activeNode.min_flow_lpm} – ${activeNode.max_flow_lpm} L/MIN`
                : 'Field water delivery rate',
              accent: 'var(--crop-green)',
            },
            {
           label: 'LEAK / BURST ALERTS',
           value: loading ? '--' : String(openAlerts.length).padStart(2, '0'),
           unit: 'OPEN',
           sub:
             openAlerts.length > 0
               ? `Unresolved issues on ${activeNode?.device_uid || 'line'}`
               : 'No open incidents on this line',
           accent: openAlerts.length > 0 ? 'var(--status-burst)' : 'var(--crop-green)',
         },
          ].map((metric) => (
            <div
              key={metric.label}
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-earth)',
                borderTop: `3px solid ${metric.accent}`,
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
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: metric.accent }}>
                  {metric.unit}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>{metric.sub}</div>
            </div>
          ))}
        </section>

        {/* Dual-Series Pressure & Discharge Trend Chart */}
        <TelemetryChart readings={readings} maxFlowLimit={activeNode?.max_flow_lpm} />

        {/* Field Leak & Anomaly Alert Feed */}
        {/* Field Leak & Anomaly Alert Feed */}
<section
  style={{
    backgroundColor: 'var(--bg-surface)',
    border: '1px solid var(--border-earth)',
    borderLeft: `4px solid ${openAlerts.length > 0 ? 'var(--status-burst)' : 'var(--status-ok)'}`,
    borderRadius: '6px',
    padding: '1rem 1.15rem',
  }}
>
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '0.65rem',
    }}
  >
    <h2 style={{ fontSize: '0.92rem', fontWeight: 700 }}>
      Field Leak &amp; Burst Incident Tracker ({activeNode?.device_uid || 'ZONE'})
    </h2>
    <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
      OPEN: {openAlerts.length} • RESOLVED: {resolvedAlerts.length}
    </span>
  </div>

  {openAlerts.length === 0 ? (
    <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
      All clear on {activeNode?.device_uid || 'this line'} — no unresolved leaks or pipe bursts.
    </p>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      {openAlerts.map((alert) => {
        const badge = getStatusStyle(alert.severity);
        return (
          <div
            key={alert.id}
            style={{
              backgroundColor: badge.bg,
              border: `1px solid ${badge.color}`,
              borderRadius: '4px',
              padding: '0.65rem 0.85rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.65rem',
              fontSize: '0.82rem',
            }}
          >
            <div>
              <strong style={{ color: badge.color }}>[{badge.label}]</strong>{' '}
              <span>
                {alert.device_uid}: {alert.message}
              </span>
              <div
                className="mono"
                style={{ fontSize: '0.73rem', marginTop: '0.2rem', color: 'var(--ink-secondary)' }}
              >
                {Number(alert.pressure_bar).toFixed(2)} BAR |{' '}
                {Number(alert.flow_rate_lpm).toFixed(1)} L/MIN •{' '}
                {new Date(alert.created_at).toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              disabled={resolvingId === alert.id}
              onClick={() => handleResolveAlert(alert.id)}
              style={{
                backgroundColor: 'var(--crop-green)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.38rem 0.75rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: resolvingId === alert.id ? 'not-allowed' : 'pointer',
              }}
            >
              {resolvingId === alert.id ? 'Closing...' : 'Mark Resolved'}
            </button>
          </div>
        );
      })}
    </div>
  )}

  {resolvedAlerts.length > 0 && (
    <div
      style={{
        marginTop: '0.85rem',
        paddingTop: '0.65rem',
        borderTop: '1px dashed var(--border-earth)',
      }}
    >
      <div
        style={{
          fontSize: '0.72rem',
          fontWeight: 700,
          color: 'var(--ink-muted)',
          marginBottom: '0.35rem',
        }}
      >
        RECENTLY RESOLVED INCIDENTS
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        {resolvedAlerts.slice(0, 3).map((item) => (
          <div
            key={item.id}
            style={{
              fontSize: '0.76rem',
              color: 'var(--ink-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.4rem',
            }}
          >
            <span>
              <strong>[RESOLVED — {item.severity}]</strong> {item.device_uid} (
              {Number(item.pressure_bar).toFixed(2)} BAR)
            </span>
            <span className="mono" style={{ fontSize: '0.72rem' }}>
              Closed by {item.resolved_by} • {new Date(item.resolved_at).toLocaleTimeString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  )}
</section>

        {/* Registered Field Sensor Nodes Table + Add Node Drawer */}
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
                Click any row to switch active telemetry zone •{' '}
                {lastSync ? `Last synced at ${lastSync}` : 'Fetching live node registry...'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setShowAddNode((prev) => !prev);
                  setNodeFormError(null);
                }}
                style={{
                  backgroundColor: showAddNode ? 'var(--bg-surface)' : 'var(--soil-terracotta)',
                  color: showAddNode ? 'var(--ink-primary)' : '#ffffff',
                  border: showAddNode ? '1px solid var(--border-strong)' : 'none',
                  borderRadius: '4px',
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {showAddNode ? 'Cancel' : '+ Register Field Node'}
              </button>

              <button
                type="button"
                onClick={loadTelemetry}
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
                Refresh Telemetry
              </button>
            </div>
          </div>

          {/* Inline Register Field Node Form */}
          {showAddNode && (
            <form
              onSubmit={handleRegisterNode}
              style={{
                padding: '1.15rem',
                backgroundColor: 'var(--bg-tint)',
                borderBottom: '1px solid var(--border-earth)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem',
              }}
            >
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--crop-green)' }}>
                NEW IRRIGATION PIPELINE NODE REGISTRATION
              </div>

              {nodeFormError && (
                <div
                  style={{
                    backgroundColor: 'var(--status-burst-bg)',
                    border: '1px solid var(--status-burst)',
                    color: 'var(--status-burst)',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '4px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                  }}
                >
                  {nodeFormError}
                </div>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    NODE UID *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., AQUA-NODE-02"
                    value={newNodeUid}
                    onChange={(e) => setNewNodeUid(e.target.value)}
                    className="mono"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    VALVE / LINE NAME *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., South Drip Lateral 2"
                    value={newNodeName}
                    onChange={(e) => setNewNodeName(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    FIELD LOCATION *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Sugarcane Plot B"
                    value={newNodeLocation}
                    onChange={(e) => setNewNodeLocation(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    MIN FLOW (L/MIN)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={newMinFlow}
                    onChange={(e) => setNewMinFlow(e.target.value)}
                    className="mono"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    MAX FLOW (L/MIN)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    required
                    value={newMaxFlow}
                    onChange={(e) => setNewMaxFlow(e.target.value)}
                    className="mono"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  disabled={savingNode}
                  style={{
                    backgroundColor: 'var(--crop-green)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '0.5rem 1.1rem',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: savingNode ? 'not-allowed' : 'pointer',
                  }}
                >
                  {savingNode ? 'Saving to Neon...' : 'Save & Switch to Node'}
                </button>
              </div>
            </form>
          )}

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
                  <th style={{ padding: '0.7rem 1.15rem' }}>NODE UID</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>VALVE / FIELD LOCATION</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>FLOW LIMITS</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>LINE STATUS</th>
                  <th style={{ padding: '0.7rem 1.15rem' }}>LAST SEEN</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((dev) => {
                  const badge = getStatusStyle(dev.status);
                  const timestamp = dev.last_seen_at || dev.created_at;
                  const isSelected = activeNode?.device_uid === dev.device_uid;

                  return (
                    <tr
                      key={dev.id}
                      onClick={() => handleSelectZone(dev.device_uid)}
                      style={{
                        borderBottom: '1px solid var(--border-earth)',
                        backgroundColor: isSelected ? 'var(--bg-tint)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <td className="mono" style={{ padding: '0.8rem 1.15rem', fontWeight: 700 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <span>{dev.device_uid}</span>
                          {isSelected && (
                            <span
                              style={{
                                fontSize: '0.64rem',
                                backgroundColor: 'var(--crop-green)',
                                color: '#ffffff',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '3px',
                              }}
                            >
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '0.8rem 1.15rem' }}>
                        <strong>{dev.name}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                          {dev.location}
                        </div>
                      </td>
                      <td className="mono" style={{ padding: '0.8rem 1.15rem', fontSize: '0.78rem' }}>
                        {dev.min_flow_lpm} – {dev.max_flow_lpm} L/MIN
                      </td>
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
                      <td
                        className="mono"
                        style={{
                          padding: '0.8rem 1.15rem',
                          color: 'var(--ink-secondary)',
                          fontSize: '0.78rem',
                        }}
                      >
                        {timestamp ? new Date(timestamp).toLocaleString() : 'Never'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Sensor Readings + Telemetry Simulator */}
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
              gap: '0.75rem',
            }}
          >
            <div>
              <h2 style={{ fontSize: '0.92rem', fontWeight: 700 }}>
                Recent Sensor Telemetry Log ({activeNode?.device_uid || 'ZONE'})
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                Send a test telemetry pulse to {activeNode?.device_uid || 'selected node'} to verify
                live leak &amp; burst detection
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                disabled={simulating || !activeNode}
                onClick={() => handleSimulatePulse({ pressure_bar: 2.45, flow_rate_lpm: 24.8 })}
                style={{
                  backgroundColor: 'var(--status-ok-bg)',
                  color: 'var(--status-ok)',
                  border: '1px solid var(--status-ok)',
                  borderRadius: '4px',
                  padding: '0.35rem 0.7rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Normal Pulse
              </button>
              <button
                disabled={simulating || !activeNode}
                onClick={() => handleSimulatePulse({ pressure_bar: 1.25, flow_rate_lpm: 4.2 })}
                style={{
                  backgroundColor: 'var(--status-leak-bg)',
                  color: 'var(--status-leak)',
                  border: '1px solid var(--status-leak)',
                  borderRadius: '4px',
                  padding: '0.35rem 0.7rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Simulate Leak
              </button>
              <button
                disabled={simulating || !activeNode}
                onClick={() => handleSimulatePulse({ pressure_bar: 0.65, flow_rate_lpm: 72.5 })}
                style={{
                  backgroundColor: 'var(--status-burst-bg)',
                  color: 'var(--status-burst)',
                  border: '1px solid var(--status-burst)',
                  borderRadius: '4px',
                  padding: '0.35rem 0.7rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Simulate Burst
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr
                  style={{
                    textAlign: 'left',
                    borderBottom: '1px solid var(--border-earth)',
                    color: 'var(--ink-muted)',
                    fontSize: '0.72rem',
                  }}
                >
                  <th style={{ padding: '0.65rem 1.15rem' }}>TIMESTAMP</th>
                  <th style={{ padding: '0.65rem 1.15rem' }}>PRESSURE (BAR)</th>
                  <th style={{ padding: '0.65rem 1.15rem' }}>FLOW RATE (L/MIN)</th>
                  <th style={{ padding: '0.65rem 1.15rem' }}>TOTAL VOLUME (L)</th>
                  <th style={{ padding: '0.65rem 1.15rem' }}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {readings.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ padding: '1.15rem', color: 'var(--ink-secondary)' }}>
                      No sensor readings recorded yet for{' '}
                      <strong>{activeNode?.device_uid || 'this node'}</strong>. Click{' '}
                      <strong>+ Normal Pulse</strong> above to send the first reading to Neon
                      PostgreSQL.
                    </td>
                  </tr>
                ) : (
                  readings.map((r) => {
                    const badge = getStatusStyle(r.status);
                    return (
                      <tr key={r.id} style={{ borderBottom: '1px solid var(--border-earth)' }}>
                        <td className="mono" style={{ padding: '0.7rem 1.15rem', fontSize: '0.78rem' }}>
                          {new Date(r.recorded_at).toLocaleString()}
                        </td>
                        <td className="mono" style={{ padding: '0.7rem 1.15rem', fontWeight: 600 }}>
                          {Number(r.pressure_bar).toFixed(2)}
                        </td>
                        <td className="mono" style={{ padding: '0.7rem 1.15rem', fontWeight: 600 }}>
                          {Number(r.flow_rate_lpm).toFixed(2)}
                        </td>
                        <td className="mono" style={{ padding: '0.7rem 1.15rem' }}>
                          {Number(r.total_volume_liters).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.7rem 1.15rem' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              color: badge.color,
                              backgroundColor: badge.bg,
                              padding: '0.18rem 0.5rem',
                              borderRadius: '4px',
                            }}
                          >
                            {badge.label}
                          </span>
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