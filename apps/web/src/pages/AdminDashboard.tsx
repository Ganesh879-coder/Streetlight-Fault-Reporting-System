import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  ShieldAlert,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  LogOut,
  Sparkles,
} from 'lucide-react';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [adminPing, setAdminPing] = useState<string | null>(null);
  const [loadingPing, setLoadingPing] = useState<boolean>(true);

  useEffect(() => {
    verifyAdminAuth();
  }, []);

  const verifyAdminAuth = async () => {
    try {
      const res = await fetch('/api/v1/admin/ping', {
        headers: { 'Accept': 'application/json' },
        credentials: 'include',
      });
      if (res.ok) {
        const json = await res.json();
        setAdminPing(json.data.message);
      } else {
        setAdminPing('Failed to verify administrative authorization.');
      }
    } catch {
      setAdminPing('API connection error.');
    } finally {
      setLoadingPing(false);
    }
  };

  return (
    <div className="dashboard-container">
      {/* Administrator Header */}
      <div className="welcome-banner admin-banner">
        <div className="welcome-profile">
          <div className="user-avatar admin-avatar">
            <ShieldAlert size={24} />
          </div>
          <div>
            <div className="welcome-label admin-label">Municipal Authority Console</div>
            <h2 className="welcome-name">{user?.fullName || 'Administrator'}</h2>
            <div className="welcome-meta">
              <span className="badge-location">
                <MapPin size={10} /> Macche Ward Admin
              </span>
              <span className="admin-status-badge">
                <CheckCircle2 size={12} /> Database Role: {user?.role}
              </span>
            </div>
          </div>
        </div>

        <button
          className="btn-secondary"
          onClick={logout}
          style={{ padding: '8px 14px', fontSize: '0.85rem' }}
          title="Sign out of administrative console"
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Live Admin Authorization Status */}
      <div
        style={{
          background: 'rgba(16, 185, 129, 0.1)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 16px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6ee7b7' }}>
          <Sparkles size={16} />
          <span>
            {loadingPing ? 'Validating server session...' : adminPing}
          </span>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Session: Active & Verified
        </span>
      </div>

      {/* Admin KPI Metrics */}
      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <Activity size={12} style={{ display: 'inline', marginRight: 4 }} />
            Total Incoming Reports
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <Layers size={12} style={{ display: 'inline', marginRight: 4 }} />
            Pending Verification
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <AlertTriangle size={12} style={{ display: 'inline', marginRight: 4 }} />
            Suspicion Anomalies
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <CheckCircle2 size={12} style={{ display: 'inline', marginRight: 4 }} />
            Repairs Confirmed
          </div>
        </div>
      </div>

      {/* Administrative Actions */}
      <div className="action-grid" style={{ marginTop: '20px' }}>
        <div className="action-card" onClick={() => onNavigate('reports')}>
          <div className="action-icon-wrap" style={{ background: 'rgba(2, 132, 199, 0.15)', color: 'var(--accent-cyan)' }}>
            <Layers size={24} />
          </div>
          <div>
            <h3 className="action-title">Report Triage & Verification</h3>
            <p className="action-desc">
              Review resident photo uploads, verify fault types, inspect AI risk telemetry, and dispatch maintenance crews.
            </p>
          </div>
          <span className="action-link">Open Triage List →</span>
        </div>

        <div className="action-card" onClick={() => onNavigate('map')}>
          <div className="action-icon-wrap" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
            <MapPin size={24} />
          </div>
          <div>
            <h3 className="action-title">Macche Streetlight Map</h3>
            <p className="action-desc">
              Interactive Leaflet geospatial map displaying real-time cluster pins, fault severity heatmaps, and technician routes.
            </p>
          </div>
          <span className="action-link">Open Geospatial Map →</span>
        </div>
      </div>
    </div>
  );
};
