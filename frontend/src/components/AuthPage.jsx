import { useState } from 'react';
import { loginUser, registerUser } from '../api/client';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [farmCluster, setFarmCluster] = useState('PUNE RURAL IRRIGATION');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const user =
        mode === 'login'
          ? await loginUser({ email, password })
          : await registerUser({
              full_name: fullName,
              email,
              password,
              farm_cluster: farmCluster,
            });
      onAuthSuccess(user);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '0.6rem 0.75rem',
    borderRadius: '4px',
    border: '1px solid var(--border-strong)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--ink-primary)',
    fontFamily: 'var(--font-sans)',
    fontSize: '0.88rem',
    marginTop: '0.3rem',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 700,
    color: 'var(--ink-secondary)',
    letterSpacing: '0.03em',
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Field Banner */}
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

          <span
            className="mono"
            style={{
              fontSize: '0.75rem',
              backgroundColor: 'var(--crop-green-dark)',
              color: '#a7f3d0',
              padding: '0.3rem 0.65rem',
              borderRadius: '4px',
              border: '1px solid rgba(255,255,255,0.18)',
            }}
          >
            OPERATOR ACCESS PORTAL
          </span>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-earth)',
            borderTop: '4px solid var(--crop-green)',
            borderRadius: '6px',
            overflow: 'hidden',
          }}
        >
          {/* Mode Tabs */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              borderBottom: '1px solid var(--border-earth)',
              backgroundColor: 'var(--bg-tint)',
            }}
          >
            <button
              type="button"
              onClick={() => switchMode('login')}
              style={{
                padding: '0.85rem',
                border: 'none',
                borderBottom: mode === 'login' ? '3px solid var(--soil-terracotta)' : '3px solid transparent',
                backgroundColor: mode === 'login' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'login' ? 'var(--crop-green)' : 'var(--ink-secondary)',
                fontFamily: 'var(--font-sans)',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              OPERATOR LOGIN
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              style={{
                padding: '0.85rem',
                border: 'none',
                borderBottom:
                  mode === 'register' ? '3px solid var(--soil-terracotta)' : '3px solid transparent',
                backgroundColor: mode === 'register' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'register' ? 'var(--crop-green)' : 'var(--ink-secondary)',
                fontFamily: 'var(--font-sans)',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              NEW REGISTRATION
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                {mode === 'login' ? 'Sign In to Field Console' : 'Register Field Operator'}
              </h2>
              <p style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '0.2rem' }}>
                {mode === 'login'
                  ? 'Enter your credentials to monitor live pipeline pressure and leak alerts.'
                  : 'Create an account to manage irrigation sectors and sensor nodes.'}
              </p>
            </div>

            {error && (
              <div
                style={{
                  backgroundColor: 'var(--status-burst-bg)',
                  border: '1px solid var(--status-burst)',
                  color: 'var(--status-burst)',
                  padding: '0.65rem 0.8rem',
                  borderRadius: '4px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label style={labelStyle} htmlFor="full_name">
                    OPERATOR FULL NAME
                  </label>
                  <input
                    id="full_name"
                    type="text"
                    required
                    placeholder="e.g., Rajesh Patil"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle} htmlFor="farm_cluster">
                    IRRIGATION CLUSTER / SECTOR
                  </label>
                  <input
                    id="farm_cluster"
                    type="text"
                    required
                    placeholder="e.g., PUNE RURAL IRRIGATION"
                    value={farmCluster}
                    onChange={(e) => setFarmCluster(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </>
            )}

            <div>
              <label style={labelStyle} htmlFor="email">
                EMAIL ADDRESS
              </label>
              <input
                id="email"
                type="email"
                required
                placeholder="operator@aquagrid.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle} htmlFor="password">
                PASSWORD
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                marginTop: '0.35rem',
                backgroundColor: 'var(--crop-green)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '4px',
                padding: '0.7rem 1rem',
                fontFamily: 'var(--font-sans)',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.75 : 1,
              }}
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Access Telemetry Console'
                  : 'Create Account & Enter Console'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
              {mode === 'login' ? (
                <>
                  Need an operator account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--soil-terracotta)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Register here
                  </button>
                </>
              ) : (
                <>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--soil-terracotta)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Log in here
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}