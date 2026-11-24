import React, { useState, useEffect, useMemo } from 'react';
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
  MapPin,
  ChevronRight,
  AlertCircle,
  Moon,
  ZapOff,
  Sun,
  AlertTriangle,
  TrendingDown,
  HelpCircle,
  Search,
  Calendar,
} from 'lucide-react';

interface ReportsPageProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ onNavigate }) => {
  const { isAuthenticated } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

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

  // Distinct localities present in resident's reports
  const availableLocalities = useMemo(() => {
    const set = new Set<string>();
    reports.forEach((r) => {
      if (r.wardVillage) set.add(r.wardVillage);
    });
    return Array.from(set).sort();
  }, [reports]);

  // Filtered and sorted reports
  const filteredReports = useMemo(() => {
    return reports
      .filter((r) => {
        // Status Filter
        if (statusFilter === 'pending') {
          if (r.status !== ReportStatus.SUBMITTED && r.status !== ReportStatus.AI_REVIEW && r.status !== ReportStatus.PENDING_VERIFICATION) {
            return false;
          }
        } else if (statusFilter === 'in_progress') {
          if (r.status !== ReportStatus.IN_PROGRESS && r.status !== ReportStatus.VERIFIED) {
            return false;
          }
        } else if (statusFilter === 'resolved') {
          if (r.status !== ReportStatus.RESOLVED) {
            return false;
          }
        } else if (statusFilter === 'rejected') {
          if (r.status !== ReportStatus.REJECTED && r.status !== ReportStatus.DUPLICATE) {
            return false;
          }
        }

        // Locality Filter
        if (localityFilter !== 'all' && r.wardVillage !== localityFilter) {
          return false;
        }

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchCode = r.reportCode?.toLowerCase().includes(q);
          const matchDesc = r.description?.toLowerCase().includes(q);
          const matchAddr = r.addressText?.toLowerCase().includes(q);
          const matchLoc = r.wardVillage?.toLowerCase().includes(q);
          if (!matchCode && !matchDesc && !matchAddr && !matchLoc) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.createdAt).getTime();
        const timeB = new Date(b.createdAt).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
      });
  }, [reports, statusFilter, localityFilter, searchQuery, sortOrder]);

  if (!isAuthenticated) {
    return (
      <div className="auth-gate-card">
        <FileText size={44} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
        <h2>Sign In to View Complaints</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '12px 0 24px' }}>
          Please sign in to view your streetlight reporting history and live repair tracking updates in Belagavi.
        </p>
        <button className="btn-primary" onClick={() => onNavigate('login')}>
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="reports-page-container">
      {/* Top Header */}
      <div className="reports-header-bar flex-between flex-wrap gap-2">
        <div>
          <h1 className="page-title">My Streetlight Complaints</h1>
          <p className="page-subtitle">
            Track real-time status, technician updates, and verification history for your Belagavi reports.
          </p>
        </div>
        <button
          id="btn-report-fault-top"
          className="btn-primary"
          onClick={() => onNavigate('new-report')}
          title="Submit a new streetlight fault"
        >
          <Plus size={18} />
          <span>Report New Fault</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="reports-filter-bar flex-between flex-wrap gap-2 mt-4">
        <div className="filter-tabs">
          <button
            className={`filter-tab ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All ({reports.length})
          </button>
          <button
            className={`filter-tab ${statusFilter === 'pending' ? 'active' : ''}`}
            onClick={() => setStatusFilter('pending')}
          >
            Pending ({reports.filter((r) => r.status === ReportStatus.SUBMITTED || r.status === ReportStatus.AI_REVIEW || r.status === ReportStatus.PENDING_VERIFICATION).length})
          </button>
          <button
            className={`filter-tab ${statusFilter === 'in_progress' ? 'active' : ''}`}
            onClick={() => setStatusFilter('in_progress')}
          >
            In Progress ({reports.filter((r) => r.status === ReportStatus.IN_PROGRESS || r.status === ReportStatus.VERIFIED).length})
          </button>
          <button
            className={`filter-tab ${statusFilter === 'resolved' ? 'active' : ''}`}
            onClick={() => setStatusFilter('resolved')}
          >
            Solved ({reports.filter((r) => r.status === ReportStatus.RESOLVED).length})
          </button>
          <button
            className={`filter-tab ${statusFilter === 'rejected' ? 'active' : ''}`}
            onClick={() => setStatusFilter('rejected')}
          >
            Rejected/Duplicate ({reports.filter((r) => r.status === ReportStatus.REJECTED || r.status === ReportStatus.DUPLICATE).length})
          </button>
        </div>

        <button
          className="btn-icon-subtle"
          onClick={fetchReports}
          disabled={isLoading}
          title="Refresh complaint list"
        >
          <RefreshCw size={16} className={isLoading ? 'spin' : ''} />
        </button>
      </div>

      {/* Search & Secondary Filter Bar */}
      <div className="reports-search-bar flex-between flex-wrap gap-2 mt-3">
        <div className="search-input-wrap flex-1">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search by complaint code (e.g. SLC-2026-...), description, or landmark..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              className="btn-clear-search"
              onClick={() => setSearchQuery('')}
              title="Clear search"
            >
              ×
            </button>
          )}
        </div>

        {availableLocalities.length > 0 && (
          <select
            className="filter-select"
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
          >
            <option value="all">All Localities</option>
            {availableLocalities.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        )}

        <select
          className="filter-select"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
        >
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="loading-state-card mt-4">
          <div className="spinner" />
          <p>Loading your complaints from municipal database...</p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="alert-box error mt-4">
          <AlertCircle size={20} />
          <div>
            <strong>Error Loading Complaints</strong>
            <p>{error}</p>
            <button className="btn-secondary btn-sm mt-2" onClick={fetchReports}>
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredReports.length === 0 && (
        <div className="empty-reports-card mt-4" id="empty-reports-view">
          <FileText size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
          <h3>No Complaints Found</h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 460, margin: '8px auto 20px' }}>
            {searchQuery || statusFilter !== 'all' || localityFilter !== 'all'
              ? 'No complaints match the current filter or search criteria.'
              : 'You have not submitted any streetlight fault reports yet. Help keep Belagavi streets bright and safe by reporting outages!'}
          </p>
          <button
            id="btn-empty-start-report"
            className="btn-primary"
            onClick={() => onNavigate('new-report')}
          >
            <Plus size={16} />
            <span>Report Streetlight Fault</span>
          </button>
        </div>
      )}

      {/* Complaints Grid */}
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
                      {report.description.length > 110
                        ? `${report.description.substring(0, 110)}...`
                        : report.description}
                    </p>

                    <div className="report-footer-meta flex-between mt-2 text-xs">
                      <span className="meta-loc flex-center gap-1 font-mono">
                        <MapPin size={12} />
                        {report.wardVillage || 'Belagavi'} ({report.latitude.toFixed(4)}°, {report.longitude.toFixed(4)}°)
                      </span>
                      <span className="meta-date flex-center gap-1">
                        <Calendar size={12} />
                        {new Date(report.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="report-card-arrow flex-between mt-3 pt-2">
                  <span className="view-timeline-link">View Full Timeline & Remarks</span>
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
