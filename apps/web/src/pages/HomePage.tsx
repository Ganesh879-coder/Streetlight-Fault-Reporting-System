import React, { useEffect, useState } from 'react';
import {
  Camera,
  AlertTriangle,
  Zap,
  Activity,
  ArrowRight,
  Database,
  Cpu,
  Layers,
} from 'lucide-react';
import {
  UserRole,
  FaultCategory,
  FAULT_CATEGORY_LABELS,
  ReportStatus,
  HealthCheckResponse,
} from '@streetlight-care/shared';
import { StatusBadge } from '../components/StatusBadge';

import { useAuth } from '../context/AuthContext';

interface HomePageProps {
  onNavigate: (tab: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { role } = useAuth();
  const currentRole = role || UserRole.RESIDENT;
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth();
  }, []);

  const fetchHealth = async () => {
    setLoadingHealth(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/v1/health');
      if (!res.ok) {
        throw new Error(`HTTP error ${res.status}`);
      }
      const data = await res.json();
      setHealth(data.data);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : 'Failed to reach API');
    } finally {
      setLoadingHealth(false);
    }
  };

  const faultCategories = Object.values(FaultCategory);

  return (
    <div className="home-page">
      {/* Hero Banner */}
      <section className="hero-card">
        <div className="hero-motto">
          <Zap size={14} /> Report • Verify • Repair
        </div>
        <h1 className="hero-heading">
          Smart Streetlight Care for Macche, Belagavi
        </h1>
        <p className="hero-description">
          A community-driven infrastructure platform engineered for CSE. Residents report broken
          streetlights with camera & GPS evidence, while municipal administrators manage repairs
          backed by multi-signal AI verification.
        </p>

        <div className="cta-row">
          <button className="btn-primary" onClick={() => onNavigate('capture')}>
            <Camera size={18} />
            Report a Fault Now
          </button>
          <button className="btn-secondary" onClick={() => onNavigate('reports')}>
            View Community Reports
            <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* System Health Strip */}
      <section className="health-strip" aria-label="System Health">
        <div className="health-status-badge">
          <span
            className={`pulse-dot ${
              loadingHealth
                ? 'degraded'
                : health?.status === 'healthy'
                ? 'healthy'
                : health?.status === 'degraded'
                ? 'degraded'
                : 'unhealthy'
            }`}
          />
          <span>
            <strong>System Status:</strong>{' '}
            {loadingHealth
              ? 'Probing services...'
              : health?.status === 'healthy'
              ? 'Fully Operational'
              : health?.status === 'degraded'
              ? 'Degraded (Postgres/Storage)'
              : 'Offline / Connecting'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {health?.services && (
            <>
              <span title={`Database: ${health.services.database.status}`}>
                <Database size={13} style={{ display: 'inline', marginRight: 3, verticalAlign: -1 }} />
                DB: {health.services.database.status}
              </span>
              <span title={`AI Engine: ${health.services.aiEngine.provider}`}>
                <Cpu size={13} style={{ display: 'inline', marginRight: 3, verticalAlign: -1 }} />
                AI: {health.services.aiEngine.provider}
              </span>
            </>
          )}
          <button
            onClick={fetchHealth}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-cyan)',
              cursor: 'pointer',
              fontSize: '0.8rem',
              textDecoration: 'underline',
            }}
          >
            Refresh
          </button>
        </div>
      </section>

      {healthError && (
        <div
          style={{
            background: 'rgba(244, 63, 94, 0.1)',
            border: '1px solid var(--accent-rose)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            color: '#fca5a5',
            fontSize: '0.85rem',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertTriangle size={16} />
          <span>API Notice: {healthError}. Backend server initializing at http://localhost:5000.</span>
        </div>
      )}

      {/* Lifecycle Flow Rail */}
      <div className="section-title-wrap">
        <h2 className="section-title">
          <Layers size={18} color="var(--accent-cyan)" />
          Report Verification Lifecycle
        </h2>
      </div>
      <div className="lifecycle-rail">
        <div className="step-card">
          <div className="step-num">STEP 01</div>
          <div className="step-title">Resident Capture</div>
          <div className="step-text">Rear camera capture + high-accuracy GPS coordinates.</div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge status={ReportStatus.SUBMITTED} isResidentView={currentRole === UserRole.RESIDENT} />
          </div>
        </div>

        <div className="step-card">
          <div className="step-num">STEP 02</div>
          <div className="step-title">AI Pipeline Review</div>
          <div className="step-text">Automated classification, duplicate check, and authenticity risk scoring.</div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge status={ReportStatus.AI_REVIEW} isResidentView={currentRole === UserRole.RESIDENT} />
          </div>
        </div>

        <div className="step-card">
          <div className="step-num">STEP 03</div>
          <div className="step-title">Admin Verification</div>
          <div className="step-text">Municipal authority reviews evidence and approves dispatch.</div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge status={ReportStatus.VERIFIED} isResidentView={currentRole === UserRole.RESIDENT} />
          </div>
        </div>

        <div className="step-card">
          <div className="step-num">STEP 04</div>
          <div className="step-title">Field Repair</div>
          <div className="step-text">Technicians fix streetlight; before/after proof documented.</div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge status={ReportStatus.RESOLVED} isResidentView={currentRole === UserRole.RESIDENT} />
          </div>
        </div>
      </div>

      {/* Fault Categories Grid */}
      <div className="section-title-wrap">
        <h2 className="section-title">
          <Activity size={18} color="var(--accent-cyan)" />
          Reportable Fault Categories
        </h2>
      </div>

      <div className="grid-cards">
        {faultCategories.map((cat) => {
          const info = FAULT_CATEGORY_LABELS[cat];
          return (
            <div key={cat} className="fault-card" onClick={() => onNavigate('capture')}>
              <div>
                <div className="fault-card-icon">
                  <Zap size={20} />
                </div>
                <h3 className="fault-card-title">{info.title}</h3>
                <p className="fault-card-desc">{info.description}</p>
              </div>
              <div style={{ marginTop: 14, fontSize: '0.8rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                Select & Report →
              </div>
            </div>
          );
        })}
      </div>

      {/* Role Demonstration Footer Card */}
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.4)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Active View Mode: <strong style={{ color: '#ffffff' }}>{currentRole}</strong> • Location Geofence: <strong>Macche, Belagavi (15.8617° N, 74.4578° E)</strong>
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          VTU Community Project for CSE • Streetlight Care v0.1.0
        </div>
      </div>
    </div>
  );
};
