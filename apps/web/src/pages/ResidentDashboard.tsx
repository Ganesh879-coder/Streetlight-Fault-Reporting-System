import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Camera, FileText, MapPin, CheckCircle, Clock, ShieldCheck, LogOut } from 'lucide-react';

interface ResidentDashboardProps {
  onNavigate: (tab: string) => void;
}

export const ResidentDashboard: React.FC<ResidentDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();

  return (
    <div className="dashboard-container">
      {/* Welcome Banner */}
      <div className="welcome-banner">
        <div className="welcome-profile">
          <div className="user-avatar">
            {user?.fullName?.charAt(0).toUpperCase() || 'R'}
          </div>
          <div>
            <div className="welcome-label">Resident Account</div>
            <h2 className="welcome-name">{user?.fullName || 'Resident'}</h2>
            <div className="welcome-meta">
              <span className="badge-location">
                <MapPin size={10} /> Macche, Belagavi
              </span>
              <span className="account-role-tag">
                <ShieldCheck size={12} /> Verified Resident
              </span>
            </div>
          </div>
        </div>

        <button
          className="btn-secondary"
          onClick={logout}
          style={{ padding: '8px 14px', fontSize: '0.85rem' }}
          title="Sign out of your session"
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Quick Action Grid */}
      <div className="action-grid">
        <div className="action-card primary" onClick={() => onNavigate('capture')}>
          <div className="action-icon-wrap">
            <Camera size={24} />
          </div>
          <div>
            <h3 className="action-title">Report Streetlight Fault</h3>
            <p className="action-desc">
              Snap a live photo of a dark or damaged streetlight with device GPS coordinates.
            </p>
          </div>
          <span className="action-link">Open Viewfinder →</span>
        </div>

        <div className="action-card" onClick={() => onNavigate('reports')}>
          <div className="action-icon-wrap">
            <FileText size={24} />
          </div>
          <div>
            <h3 className="action-title">My Submitted Reports</h3>
            <p className="action-desc">
              Track verification progress, review technician updates, and see repair status.
            </p>
          </div>
          <span className="action-link">View Reports Timeline →</span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <Clock size={12} style={{ display: 'inline', marginRight: 4 }} />
            Active Submissions
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">0</div>
          <div className="metric-label">
            <CheckCircle size={12} style={{ display: 'inline', marginRight: 4 }} />
            Resolved Repairs
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">100%</div>
          <div className="metric-label">
            <ShieldCheck size={12} style={{ display: 'inline', marginRight: 4 }} />
            Data Authenticity
          </div>
        </div>
      </div>

      {/* Community Notice */}
      <div className="notice-box">
        <h4>Macche Streetlight Maintenance Notice</h4>
        <p>
          Community fault reports submitted through Streetlight Care are automatically reviewed by
          the hybrid AI pipeline and dispatched to the Belagavi municipal electrical maintenance crew.
        </p>
      </div>
    </div>
  );
};
