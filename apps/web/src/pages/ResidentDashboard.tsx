import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ResidentStats, Report, REPORT_STATUS_LABELS, FAULT_CATEGORY_LABELS } from '@streetlight-care/shared';
import {
  Camera,
  FileText,
  MapPin,
  CheckCircle,
  Clock,
  ShieldCheck,
  LogOut,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  Plus,
  Compass,
  Map as MapIcon,
  Settings,
} from 'lucide-react';
import { MaccheMap } from '../components/MaccheMap';
import { ProfileModal } from '../components/ProfileModal';

interface ResidentDashboardProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const ResidentDashboard: React.FC<ResidentDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<ResidentStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);

  const fetchStats = async () => {
    setIsLoadingStats(true);
    try {
      const res = await fetch('/api/v1/reports/my/stats', { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success) {
        setStats(json.data.stats);
      } else {
        throw new Error(json.error?.message || 'Failed to load resident statistics');
      }
    } catch (err: any) {
      console.warn('Dashboard stats fetch error:', err);
    } finally {
      setIsLoadingStats(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  return (
    <div className="dashboard-container">
      {/* Welcome Banner */}
      <div className="welcome-banner">
        <div className="welcome-profile">
          <div className="user-avatar" onClick={() => setIsProfileOpen(true)} style={{ cursor: 'pointer' }}>
            {user?.fullName?.charAt(0).toUpperCase() || 'R'}
          </div>
          <div>
            <div className="welcome-label">Resident Citizen Account</div>
            <h2 className="welcome-name">{user?.fullName || 'Resident Citizen'}</h2>
            <div className="welcome-meta">
              <span className="badge-location">
                <MapPin size={10} /> Belagavi City • Macche Ward
              </span>
              <span className="account-role-tag">
                <ShieldCheck size={12} /> Verified Resident
              </span>
            </div>
          </div>
        </div>

        <div className="welcome-actions flex-center gap-2">
          <button
            className="btn-secondary"
            onClick={() => setIsProfileOpen(true)}
            style={{ padding: '8px 14px', fontSize: '0.85rem' }}
            title="Edit profile & change password"
          >
            <Settings size={15} />
            <span>Settings</span>
          </button>
          <button
            className="btn-secondary"
            onClick={logout}
            style={{ padding: '8px 14px', fontSize: '0.85rem' }}
            title="Sign out of your session"
          >
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Primary Call-to-Action Bar */}
      <div className="dashboard-cta-bar">
        <div className="cta-text">
          <h3>Spotted a Dark or Broken Streetlight?</h3>
          <p>Submit a fault with high-accuracy GPS and photo evidence to dispatch Belagavi municipal maintenance crews.</p>
        </div>
        <button
          className="btn-primary btn-lg cta-button"
          onClick={() => onNavigate('new-report')}
          id="btn-dashboard-report-fault"
        >
          <Camera size={20} />
          <span>Report a Streetlight Fault</span>
        </button>
      </div>

      {/* Live Resident KPIs */}
      <div className="dashboard-section-header flex-between mt-4">
        <h3 className="section-title">My Reporting Overview</h3>
        <button
          className="btn-icon-subtle"
          onClick={fetchStats}
          disabled={isLoadingStats}
          title="Refresh counters"
        >
          <RefreshCw size={14} className={isLoadingStats ? 'spin' : ''} />
        </button>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-num" id="stat-total-submitted">
            {stats ? stats.totalSubmitted : '—'}
          </div>
          <div className="metric-label">
            <FileText size={13} style={{ display: 'inline', marginRight: 4, color: 'var(--accent-cyan)' }} />
            Total Submitted
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-num" id="stat-pending-triage" style={{ color: 'var(--accent-amber)' }}>
            {stats ? stats.pendingCount : '—'}
          </div>
          <div className="metric-label">
            <Clock size={13} style={{ display: 'inline', marginRight: 4, color: 'var(--accent-amber)' }} />
            Pending Verification
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-num" id="stat-in-progress" style={{ color: 'var(--accent-blue)' }}>
            {stats ? stats.inProgressCount : '—'}
          </div>
          <div className="metric-label">
            <Clock size={13} style={{ display: 'inline', marginRight: 4, color: 'var(--accent-blue)' }} />
            In-Progress Repairs
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-num" id="stat-solved-count" style={{ color: 'var(--accent-emerald)' }}>
            {stats ? stats.solvedCount : '—'}
          </div>
          <div className="metric-label">
            <CheckCircle size={13} style={{ display: 'inline', marginRight: 4, color: 'var(--accent-emerald)' }} />
            Solved Complaints
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="action-grid mt-4">
        <div className="action-card primary" onClick={() => onNavigate('new-report')} id="card-action-new-report">
          <div className="action-icon-wrap">
            <Plus size={24} />
          </div>
          <div>
            <h3 className="action-title">Step-by-Step Fault Report</h3>
            <p className="action-desc">
              Select defect category, snap or upload photo, select pole on mini-map, and submit tracking code.
            </p>
          </div>
          <span className="action-link">Open Reporting Wizard →</span>
        </div>

        <div className="action-card" onClick={() => onNavigate('reports')} id="card-action-my-reports">
          <div className="action-icon-wrap">
            <FileText size={24} />
          </div>
          <div>
            <h3 className="action-title">My Complaints & History</h3>
            <p className="action-desc">
              Search submitted complaints, filter by status, review verification updates, and see repair proof.
            </p>
          </div>
          <span className="action-link">View All Complaints →</span>
        </div>

        <div className="action-card" onClick={() => onNavigate('map')} id="card-action-view-map">
          <div className="action-icon-wrap">
            <MapIcon size={24} />
          </div>
          <div>
            <h3 className="action-title">Belagavi Status Map</h3>
            <p className="action-desc">
              Explore citywide streetlight network, filter by ward or status, and report issues directly from any pole.
            </p>
          </div>
          <span className="action-link">Open Interactive Map →</span>
        </div>
      </div>

      {/* Recent Complaints History Section */}
      <div className="dashboard-section mt-5">
        <div className="dashboard-section-header flex-between">
          <div>
            <h3 className="section-title">Recent Complaint History</h3>
            <p className="text-muted text-xs">Your 5 most recently filed streetlight fault submissions</p>
          </div>
          <button className="btn-text-subtle" onClick={() => onNavigate('reports')}>
            <span>View All</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {isLoadingStats ? (
          <div className="loading-state-card" style={{ padding: '24px' }}>
            <div className="spinner-sm" />
            <p style={{ marginTop: 8, fontSize: '0.85rem' }}>Loading recent activity...</p>
          </div>
        ) : stats?.recentReports && stats.recentReports.length > 0 ? (
          <div className="recent-reports-list mt-3">
            {stats.recentReports.map((report: Report) => {
              const statusMeta = REPORT_STATUS_LABELS[report.status] || {
                label: report.status,
                residentLabel: report.status,
                color: '#38bdf8',
              };
              const categoryMeta = FAULT_CATEGORY_LABELS[report.category] || {
                title: report.category,
              };

              return (
                <div
                  key={report.id}
                  className="recent-report-row flex-between"
                  onClick={() => onNavigate('report-detail', report.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="flex-center gap-3">
                    <div className="report-code-badge font-mono">{report.reportCode}</div>
                    <div>
                      <div className="font-semibold text-sm">{categoryMeta.title}</div>
                      <div className="text-muted text-xs flex-center gap-2">
                        <span>{report.wardVillage || 'Belagavi City'}</span>
                        <span>•</span>
                        <span>{new Date(report.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex-center gap-3">
                    <span
                      className="status-pill"
                      style={{
                        color: statusMeta.color,
                        backgroundColor: `${statusMeta.color}15`,
                        borderColor: `${statusMeta.color}40`,
                      }}
                    >
                      {statusMeta.residentLabel || statusMeta.label}
                    </span>
                    <ChevronRight size={16} color="var(--accent-cyan)" />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-recent-card mt-3">
            <CheckCircle size={32} color="var(--accent-cyan)" style={{ opacity: 0.7, marginBottom: 8 }} />
            <p className="font-semibold">No Complaints Submitted Yet</p>
            <p className="text-muted text-xs">When you report streetlight faults in Belagavi, their live tracking status will appear here.</p>
            <button
              className="btn-secondary btn-sm mt-3"
              onClick={() => onNavigate('new-report')}
            >
              <Plus size={14} />
              <span>Report First Fault</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive Map Section */}
      <div className="dashboard-section mt-5">
        <div className="dashboard-section-header flex-between mb-3">
          <div>
            <h3 className="section-title">Belagavi City Streetlight Status Map</h3>
            <p className="text-muted text-xs">Live map showing active streetlight network, complaints, and repair progress</p>
          </div>
          <button className="btn-secondary btn-sm" onClick={() => onNavigate('map')}>
            <Compass size={14} />
            <span>Full Map View</span>
          </button>
        </div>

        <div className="dashboard-map-wrapper">
          <MaccheMap
            height="420px"
            onSelectReport={(rep) => onNavigate('report-detail', rep.id)}
          />
        </div>
      </div>

      {/* Civic & Safety Notice */}
      <div className="notice-box mt-5">
        <div className="flex-center gap-2 mb-2">
          <AlertTriangle size={18} color="var(--accent-amber)" />
          <h4 style={{ margin: 0 }}>Belagavi City Corporation (CCB) Electrical Maintenance Notice</h4>
        </div>
        <p>
          Fault reports submitted through Streetlight Care are automatically reviewed, geolocated, and dispatched to
          municipal repair crews. Hazardous complaints (exposed wiring or fallen poles) receive emergency priority.
          <strong> Never touch fallen conductors or broken poles. Maintain at least 10 meters distance.</strong>
        </p>
      </div>

      {/* Profile Settings Modal */}
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
    </div>
  );
};
