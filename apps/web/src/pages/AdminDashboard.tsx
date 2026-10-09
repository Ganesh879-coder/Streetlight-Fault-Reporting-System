import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Report,
  ReportStatus,
  FAULT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  ALLOWED_STATUS_TRANSITIONS,
} from '@streetlight-care/shared';
import {
  ShieldAlert,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  LogOut,
  Sparkles,
  RefreshCw,
  Edit3,
  ExternalLink,
  Send,
  X,
} from 'lucide-react';

interface AdminDashboardProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [adminPing, setAdminPing] = useState<string | null>(null);
  const [loadingPing, setLoadingPing] = useState<boolean>(true);

  // Report Queue state
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Status Update Modal state
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [nextStatus, setNextStatus] = useState<ReportStatus>(ReportStatus.PENDING_VERIFICATION);
  const [remarks, setRemarks] = useState<string>('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    verifyAdminAuth();
    fetchAdminReports();
  }, []);

  const verifyAdminAuth = async () => {
    try {
      const res = await fetch('/api/v1/admin/ping', {
        headers: { Accept: 'application/json' },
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

  const fetchAdminReports = async () => {
    setIsLoadingReports(true);
    try {
      const res = await fetch('/api/v1/admin/reports?limit=50', {
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReports(data.data.reports || []);
        setTotalCount(data.data.total || 0);
      }
    } catch (err) {
      console.error('Error fetching admin reports:', err);
    } finally {
      setIsLoadingReports(false);
    }
  };

  const handleOpenStatusModal = (report: Report) => {
    setSelectedReport(report);
    const allowed = ALLOWED_STATUS_TRANSITIONS[report.status] || [];
    setNextStatus(allowed[0] || report.status);
    setRemarks('');
    setUpdateError(null);
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;

    if (remarks.trim().length < 3) {
      setUpdateError('Please enter a clear remark of at least 3 characters.');
      return;
    }

    setIsUpdatingStatus(true);
    setUpdateError(null);

    try {
      const res = await fetch(`/api/v1/admin/reports/${selectedReport.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          newStatus: nextStatus,
          remarks: remarks.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to update status.');
      }

      // Close modal and refresh reports
      setSelectedReport(null);
      fetchAdminReports();
    } catch (err: any) {
      console.error('Error updating status:', err);
      setUpdateError(err.message || 'Server error updating status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const pendingCount = reports.filter((r) => r.status === ReportStatus.SUBMITTED || r.status === ReportStatus.PENDING_VERIFICATION).length;
  const verifiedCount = reports.filter((r) => r.status === ReportStatus.VERIFIED || r.status === ReportStatus.IN_PROGRESS).length;
  const resolvedCount = reports.filter((r) => r.status === ReportStatus.RESOLVED).length;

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
          <span>{loadingPing ? 'Validating server session...' : adminPing}</span>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Session: Active & Verified
        </span>
      </div>

      {/* Admin KPI Metrics */}
      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-num">{totalCount}</div>
          <div className="metric-label">
            <Activity size={12} style={{ display: 'inline', marginRight: 4 }} />
            Total Incoming Reports
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">{pendingCount}</div>
          <div className="metric-label">
            <Layers size={12} style={{ display: 'inline', marginRight: 4 }} />
            Pending Verification
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">{verifiedCount}</div>
          <div className="metric-label">
            <AlertTriangle size={12} style={{ display: 'inline', marginRight: 4 }} />
            Active Field Repairs
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-num">{resolvedCount}</div>
          <div className="metric-label">
            <CheckCircle2 size={12} style={{ display: 'inline', marginRight: 4 }} />
            Repairs Confirmed
          </div>
        </div>
      </div>

      {/* Live Report Verification Queue */}
      <div className="admin-queue-section mt-4">
        <div className="flex-between mb-3">
          <div>
            <h3 className="section-title">Community Report Triage Queue</h3>
            <p className="card-subheading">
              Real-time incoming submissions from residents in Macche, Belagavi.
            </p>
          </div>
          <button
            className="btn-refresh"
            onClick={fetchAdminReports}
            disabled={isLoadingReports}
            title="Refresh queue"
          >
            <RefreshCw size={14} className={isLoadingReports ? 'spin' : ''} />
            <span>Refresh Queue</span>
          </button>
        </div>

        {isLoadingReports ? (
          <div className="loading-state-card">
            <div className="spinner-sm" />
            <p>Loading reports queue from PostgreSQL...</p>
          </div>
        ) : reports.length === 0 ? (
          <div className="empty-reports-card" style={{ padding: '32px 16px' }}>
            <Layers size={36} color="var(--accent-cyan)" />
            <h4 className="mt-2">No Reports Pending</h4>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              The report triage queue is currently clear for Macche ward.
            </p>
          </div>
        ) : (
          <div className="admin-reports-table-wrap">
            <table className="admin-reports-table">
              <thead>
                <tr>
                  <th>Report Code</th>
                  <th>Resident</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Location</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((rep) => {
                  const statusMeta = REPORT_STATUS_LABELS[rep.status] || {
                    label: rep.status,
                    color: '#38bdf8',
                  };
                  const catMeta = FAULT_CATEGORY_LABELS[rep.category] || {
                    title: rep.category,
                  };

                  return (
                    <tr key={rep.id} id={`admin-row-${rep.reportCode.toLowerCase()}`}>
                      <td>
                        <strong className="code-text-mono">{rep.reportCode}</strong>
                      </td>
                      <td>
                        <span className="resident-name-text">{rep.userFullName || 'Resident'}</span>
                      </td>
                      <td>
                        <span className="badge-category-mini">{catMeta.title}</span>
                      </td>
                      <td>
                        <span
                          className="status-pill-sm"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: `${statusMeta.color}15`,
                            borderColor: `${statusMeta.color}35`,
                          }}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td>
                        <span className="coords-mini font-mono">
                          {rep.latitude.toFixed(4)}°, {rep.longitude.toFixed(4)}°
                        </span>
                      </td>
                      <td>
                        <span className="date-mini">
                          {new Date(rep.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td>
                        <div className="action-btns-row">
                          <button
                            className="btn-action-sm btn-update-status"
                            onClick={() => handleOpenStatusModal(rep)}
                            title="Update report status"
                            id={`btn-update-status-${rep.reportCode.toLowerCase()}`}
                          >
                            <Edit3 size={13} />
                            <span>Update</span>
                          </button>
                          <button
                            className="btn-action-sm"
                            onClick={() => onNavigate('report-detail', rep.id)}
                            title="Inspect details"
                          >
                            <ExternalLink size={13} />
                            <span>Inspect</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive Status Transition Modal */}
      {selectedReport && (
        <div className="modal-backdrop" id="status-update-modal">
          <div className="modal-card">
            <div className="modal-header flex-between">
              <div>
                <span className="badge-pill-cyan">Status Transition</span>
                <h3>Update Report {selectedReport.reportCode}</h3>
              </div>
              <button
                className="btn-close-modal"
                onClick={() => setSelectedReport(null)}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleStatusSubmit} className="modal-body mt-3">
              {updateError && (
                <div className="alert-box error mb-3">
                  <AlertTriangle size={16} />
                  <span>{updateError}</span>
                </div>
              )}

              <div className="form-group mb-3">
                <label className="field-label">Current Status</label>
                <div className="current-status-display">
                  <span className="font-semibold">{selectedReport.status}</span>
                  <span className="text-muted ml-2">
                    ({REPORT_STATUS_LABELS[selectedReport.status]?.label})
                  </span>
                </div>
              </div>

              <div className="form-group mb-3">
                <label className="field-label" htmlFor="select-next-status">
                  Allowed Target Status *
                </label>
                <select
                  id="select-next-status"
                  className="input-select"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                  required
                >
                  {(ALLOWED_STATUS_TRANSITIONS[selectedReport.status] || []).map((target) => (
                    <option key={target} value={target}>
                      {REPORT_STATUS_LABELS[target]?.label || target} ({target})
                    </option>
                  ))}
                </select>
                <div className="field-hint">
                  Strictly enforced state machine rules prevent illegal status hops.
                </div>
              </div>

              <div className="form-group mb-3">
                <label className="field-label" htmlFor="modal-remarks">
                  Inspection Remarks / Action Notes *
                </label>
                <textarea
                  id="modal-remarks"
                  className="input-textarea"
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="E.g., Inspected luminaire: confirmed severed feeder line. Scheduled technician repair for tomorrow morning."
                  required
                />
                <div className="field-hint">
                  Remarks will be permanently recorded in the immutable status history audit trail.
                </div>
              </div>

              <div className="modal-actions flex-between mt-4">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setSelectedReport(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-confirm-status-update"
                  className="btn-primary"
                  disabled={isUpdatingStatus || remarks.trim().length < 3}
                >
                  {isUpdatingStatus ? (
                    <>
                      <div className="spinner-sm" />
                      <span>Updating in PostgreSQL...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Confirm Status Transition</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
