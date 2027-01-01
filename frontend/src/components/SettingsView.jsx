import React, { useState, useEffect, useCallback } from 'react';
import { apiFetch, readApiError } from '../api';
import {
  Shield,
  Server,
  RefreshCw,
  Zap
} from 'lucide-react';

export default function SettingsView({ backendOnline = true }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [loadingHealth, setLoadingHealth] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoadingHealth(true);
    setHealthError('');
    try {
      const res = await apiFetch('/api/health');
      if (!res.ok) {
        throw new Error(await readApiError(res, `Health check failed (${res.status})`));
      }
      const data = await res.json();
      setHealth(data);
    } catch (error) {
      setHealth(null);
      setHealthError(error.message || 'Unable to reach /api/health.');
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const statusColor = (status) => {
    if (status === 'UP') return 'var(--accent-emerald)';
    if (status === 'DEGRADED') return 'var(--accent-amber)';
    if (status === 'DOWN') return 'var(--accent-rose)';
    return 'var(--text-muted)';
  };

  const dotClass = (status) => {
    if (status === 'UP') return 'status-dot green';
    if (status === 'DEGRADED') return 'status-dot amber';
    return 'status-dot rose';
  };

  const backend = health?.backend;
  const database = health?.database;
  const zap = health?.zap;
  const juiceShop = health?.juiceShop;

  return (
    <div className="page-container" style={{ maxWidth: '840px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em', marginBottom: '0.25rem' }}>
          Platform Settings
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Review safety constraints and live backend service health from <code>GET /api/health</code>.
        </p>
      </div>

      {/* Safety & Ethics Controls */}
      <div className="cyber-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
          <Shield size={20} color="var(--accent-cyan)" />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>Ethical Safety Mandates</h3>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, color: '#ffffff', fontSize: '0.88rem' }}>Enforce Strict Non-Destructive Mode</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Blocks credential brute-forcing, denial-of-service, and intrusive data mutations.
              </div>
            </div>
            <span className="badge badge-success">ACTIVE & ENFORCED</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, color: '#ffffff', fontSize: '0.88rem' }}>Explicit Authorization Scope Check</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Requires confirmation of target ownership or explicit testing authorization before every scan.
              </div>
            </div>
            <span className="badge badge-success">MANDATORY</span>
          </div>
        </div>
      </div>

      {/* Live Backend & Lab Health Telemetry */}
      <div className="cyber-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Server size={20} color="var(--accent-cyan)" />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>System & Laboratory Health Telemetry</h3>
          </div>
          {health?.timestamp && (
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {new Date(health.timestamp).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {healthError && (
            <div role="alert" style={{ padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--accent-rose)', background: 'rgba(244, 63, 94, 0.12)', color: 'var(--accent-rose)', fontSize: '0.82rem' }}>
              {healthError}
            </div>
          )}

          {!health && !healthError && (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              {loadingHealth ? 'Loading live health telemetry...' : (backendOnline ? 'No health data available.' : 'Backend is offline.')}
            </div>
          )}

          {health && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              <div style={{ background: 'rgba(7, 11, 20, 0.6)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>BACKEND SERVICE</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: '#ffffff', marginTop: '0.2rem' }}>
                  {backend ? `Port: ${backend.port ?? 'N/A'} (Java ${backend.javaVersion ?? 'N/A'})` : 'N/A'}
                </div>
                <div style={{ color: statusColor(backend?.status), fontWeight: 700, fontSize: '0.75rem', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span className={dotClass(backend?.status)} /> {backend?.status || 'UNKNOWN'} {backend?.framework ? `(${backend.framework})` : ''}
                </div>
              </div>

              <div style={{ background: 'rgba(7, 11, 20, 0.6)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>DATABASE ENGINE</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: '#ffffff', marginTop: '0.2rem' }}>
                  {database?.database || 'N/A'}
                </div>
                <div style={{ color: statusColor(database?.status), fontWeight: 700, fontSize: '0.75rem', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span className={dotClass(database?.status)} /> {database?.status || 'UNKNOWN'} {database?.engine ? `(${database.engine})` : ''}
                </div>
                {database?.error && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-rose)', marginTop: '0.25rem' }}>{database.error}</div>
                )}
              </div>

              <div style={{ background: 'rgba(7, 11, 20, 0.6)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>OWASP ZAP DAEMON</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: '#ffffff', marginTop: '0.2rem' }}>
                  {zap?.baseUrl || 'N/A'}
                </div>
                <div style={{ color: statusColor(zap?.status), fontWeight: 700, fontSize: '0.75rem', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span className={dotClass(zap?.status)} /> {zap?.status || 'UNKNOWN'} {zap?.version ? `(Version ${zap.version})` : ''}
                </div>
                {zap?.error && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-rose)', marginTop: '0.25rem' }}>{zap.error}</div>
                )}
              </div>

              <div style={{ background: 'rgba(7, 11, 20, 0.6)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>TARGET APPLICATION</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: '#ffffff', marginTop: '0.2rem' }}>
                  {juiceShop?.url || 'N/A'}
                </div>
                <div style={{ color: statusColor(juiceShop?.status), fontWeight: 700, fontSize: '0.75rem', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span className={dotClass(juiceShop?.status)} /> {juiceShop?.status || 'UNKNOWN'} {juiceShop?.httpStatus ? `(HTTP ${juiceShop.httpStatus})` : ''}
                </div>
                {juiceShop?.error && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-rose)', marginTop: '0.25rem' }}>{juiceShop.error}</div>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <button
              onClick={loadHealth}
              disabled={loadingHealth}
              className="btn btn-secondary"
              style={{ fontSize: '0.8rem' }}
            >
              <RefreshCw size={13} className={loadingHealth ? 'spin' : ''} /> {loadingHealth ? 'Checking...' : 'Refresh Health Status'}
            </button>
          </div>
        </div>
      </div>

      {/* Scanner Preferences Note */}
      <div className="cyber-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
          <Zap size={20} color="var(--accent-cyan)" />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>Scanner Configuration</h3>
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
          Crawler, SQLi, XSS, and ZAP timeouts and scope allowlists are configured on the backend via <code>application.properties</code>, <code>application-dev.properties</code>, and environment variables. In-app editing is not enabled yet.
        </p>
      </div>
    </div>
  );
}
