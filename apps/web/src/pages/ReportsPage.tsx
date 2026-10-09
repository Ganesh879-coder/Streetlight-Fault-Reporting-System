import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Report,
  ReportStatus,
  FAULT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
} from '@streetlight-care/shared';
import {
  FileText,
  Plus,
  RefreshCw,
  Clock,
  MapPin,
  ChevronRight,
  AlertCircle,
  Moon,
  ZapOff,
  Sun,
  AlertTriangle,
  TrendingDown,
  HelpCircle,
} from 'lucide-react';

interface ReportsPageProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ onNavigate }) => {
  const { isAuthenticated } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');

  const fetchReports = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/reports/my', {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to load reports.');
      }
      setReports(data.data.reports || []);
    } catch (err: any) {
      console.error('Fetch reports error:', err);
      setError(err.message || 'Unable to load reports from server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchReports();
    }
  }, [isAuthenticated]);

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'OUTAGE':
        return <Moon size={16} />;
      case 'FLICKERING':
        return <ZapOff size={16} />;
      case 'BROKEN_FIXTURE':
        return <AlertTriangle size={16} />;
      case 'DAY_BURNING':
        return <Sun size={16} />;
      case 'POLE_DAMAGE':
        return <TrendingDown size={16} />;
      default:
        return <HelpCircle size={16} />;
    }
  };

  const filteredReports = reports.filter((r) => {
    if (filter === 'active') {
      return r.status !== ReportStatus.RESOLVED && r.status !== ReportStatus.REJECTED;
    }
    if (filter === 'resolved') {
      return r.status === ReportStatus.RESOLVED;
    }
    return true;
  });

  if (!isAuthenticated) {
    return (
      <div className="auth-gate-card">
        <FileText size={44} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
        <h2>Sign In to View Reports</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '12px 0 24px' }}>
          Please sign in to view your streetlight reporting history and live repair tracking updates.
        </p>
        <button className="btn-primary" onClick={() => onNavigate('login')}>
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="reports-page-container">
      {/* Top Bar */}
      <div className="reports-header-bar flex-between">
        <div>
          <h1 className="page-title">My Streetlight Reports</h1>
          <p className="page-subtitle">
            Track real-time status and technician verification for your submissions in Macche.
          </p>
        </div>
        <button
          id="btn-report-fault-top"
          className="btn-primary"
          onClick={() => onNavigate('capture')}
          title="Capture and report a streetlight fault"
        >
          <Plus size={18} />
          <span>Report Fault</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="reports-filter-bar flex-between mt-4">
        <div className="filter-tabs">
          <button
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Reports ({reports.length})
          </button>
          <button
            className={`filter-tab ${filter === 'active' ? 'active' : ''}`}
            onClick={() => setFilter('active')}
          >
            In Progress ({reports.filter((r) => r.status !== ReportStatus.RESOLVED && r.status !== ReportStatus.REJECTED).length})
          </button>
          <button
            className={`filter-tab ${filter === 'resolved' ? 'active' : ''}`}
            onClick={() => setFilter('resolved')}
          >
            Resolved ({reports.filter((r) => r.status === ReportStatus.RESOLVED).length})
          </button>
        </div>

        <button
          className="btn-icon-subtle"
          onClick={fetchReports}
          disabled={isLoading}
          title="Refresh report list"
        >
          <RefreshCw size={16} className={isLoading ? 'spin' : ''} />
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="loading-state-card">
          <div className="spinner" />
          <p>Loading your reports from database...</p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="alert-box error mt-4">
          <AlertCircle size={20} />
          <div>
            <strong>Error Loading Reports</strong>
            <p>{error}</p>
            <button className="btn-secondary btn-sm mt-2" onClick={fetchReports}>
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredReports.length === 0 && (
        <div className="empty-reports-card" id="empty-reports-view">
          <FileText size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
          <h3>No Streetlight Reports Found</h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 460, margin: '8px auto 20px' }}>
            {filter === 'all'
              ? 'You have not submitted any streetlight fault reports yet. Help keep Macche safe and brightly lit by snapping photos of faulty poles!'
              : `No reports matching the '${filter}' filter.`}
          </p>
          <button
            id="btn-empty-start-report"
            className="btn-primary"
            onClick={() => onNavigate('capture')}
          >
            <Plus size={16} />
            <span>Report Your First Fault</span>
          </button>
        </div>
      )}

      {/* Reports Grid / List */}
      {!isLoading && !error && filteredReports.length > 0 && (
        <div className="reports-list-grid mt-4">
          {filteredReports.map((report) => {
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
                className="report-item-card"
                onClick={() => onNavigate('report-detail', report.id)}
                id={`report-card-${report.reportCode.toLowerCase()}`}
              >
                <div className="report-card-top flex-between">
                  <div className="report-code-chip">
                    <span className="report-code-text">{report.reportCode}</span>
                  </div>
                  <span
                    className="report-status-badge"
                    style={{
                      color: statusMeta.color,
                      backgroundColor: `${statusMeta.color}18`,
                      borderColor: `${statusMeta.color}35`,
                    }}
                  >
                    {statusMeta.residentLabel || statusMeta.label}
                  </span>
                </div>

                <div className="report-card-body flex-row gap-3 mt-3">
                  {report.evidenceId && (
                    <div className="report-card-thumb-wrap">
                      <img
                        src={`/api/v1/evidence/${report.evidenceId}/image`}
                        alt="Evidence thumbnail"
                        className="report-card-thumb"
                        loading="lazy"
                      />
                    </div>
                  )}

                  <div className="report-card-info flex-1">
                    <div className="report-category-row flex-center gap-2">
                      <span className="cat-icon-inline">{getCategoryIcon(report.category)}</span>
                      <strong className="cat-title">{categoryMeta.title}</strong>
                    </div>

                    <p className="report-snippet mt-1">
                      {report.description.length > 100
                        ? `${report.description.substring(0, 100)}...`
                        : report.description}
                    </p>

                    <div className="report-footer-meta flex-between mt-2">
                      <span className="meta-loc flex-center gap-1 font-mono">
                        <MapPin size={12} />
                        {report.latitude.toFixed(4)}°, {report.longitude.toFixed(4)}°
                      </span>
                      <span className="meta-date flex-center gap-1">
                        <Clock size={12} />
                        {new Date(report.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="report-card-arrow flex-between mt-3 pt-2">
                  <span className="view-timeline-link">View Status Timeline</span>
                  <ChevronRight size={16} color="var(--accent-cyan)" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
