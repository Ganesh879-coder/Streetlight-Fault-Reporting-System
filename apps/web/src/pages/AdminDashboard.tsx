import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Report,
  ReportStatus,
  FaultCategory,
  AdminStats,
  FAULT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
  ALLOWED_STATUS_TRANSITIONS,
  isAllowedStatusTransition,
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
  Camera,
  Check,
  Search,
  Filter,
  BarChart2,
  Clock,
  Wrench,
  CheckCheck,
} from 'lucide-react';
import { MaccheMap } from '../components/MaccheMap';

interface AdminDashboardProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { user, logout } = useAuth();
  const [adminPing, setAdminPing] = useState<string | null>(null);
  const [loadingPing, setLoadingPing] = useState<boolean>(true);

  // Active Admin View Tab: 'overview' | 'map' | 'queue'
  const [activeTab, setActiveTab] = useState<'overview' | 'map' | 'queue'>('overview');

  // Stats State
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);

  // Reports Queue State
  const [reports, setReports] = useState<Report[]>([]);
  const [mapReports, setMapReports] = useState<Report[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Status Update Modal State
  const [statusModalReport, setStatusModalReport] = useState<Report | null>(null);
  const [nextStatus, setNextStatus] = useState<ReportStatus>(ReportStatus.PENDING_VERIFICATION);
  const [statusRemarks, setStatusRemarks] = useState<string>('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  // Resolution Modal (Before/After) State
  const [resolveModalReport, setResolveModalReport] = useState<Report | null>(null);
  const [resolveRemarks, setResolveRemarks] = useState<string>('');
  const [repairImageFile, setRepairImageFile] = useState<File | null>(null);
  const [repairImagePreview, setRepairImagePreview] = useState<string | null>(null);
  const [isSubmittingResolution, setIsSubmittingResolution] = useState<boolean>(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  useEffect(() => {
    verifyAdminAuth();
    fetchStats();
    fetchReportsQueue();
    fetchMapReports();
  }, []);

  // When filters change, reset to page 1 and fetch
  useEffect(() => {
    fetchReportsQueue();
  }, [currentPage, filterStatus, filterCategory, sortBy, sortOrder]);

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

  const fetchStats = async () => {
    setIsLoadingStats(true);
    try {
      const res = await fetch('/api/v1/admin/stats', {
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStats(data.data);
      }
    } catch (err) {
      console.error('Error fetching admin stats:', err);
    } finally {
      setIsLoadingStats(false);
    }
  };

  const fetchReportsQueue = async (searchOverride?: string) => {
    setIsLoadingReports(true);
    try {
      const activeSearch = searchOverride !== undefined ? searchOverride : searchTerm;
      const params = new URLSearchParams();
      params.set('page', currentPage.toString());
      params.set('limit', '15');
      if (filterStatus) params.set('status', filterStatus);
      if (filterCategory) params.set('category', filterCategory);
      if (activeSearch.trim()) params.set('search', activeSearch.trim());
      if (sortBy) params.set('sortBy', sortBy);
      if (sortOrder) params.set('sortOrder', sortOrder);

      const res = await fetch(`/api/v1/admin/reports?${params.toString()}`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReports(data.data.reports || []);
        setTotalCount(data.data.total || 0);
        setTotalPages(data.data.totalPages || 1);
      }
    } catch (err) {
      console.error('Error fetching admin reports queue:', err);
    } finally {
      setIsLoadingReports(false);
    }
  };

  const fetchMapReports = async () => {
    try {
      const res = await fetch('/api/v1/admin/reports?allForMap=true', {
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMapReports(data.data.reports || []);
      }
    } catch (err) {
      console.error('Error fetching map reports:', err);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchReportsQueue();
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setCurrentPage(1);
    fetchReportsQueue('');
  };

  // Status Modal Handlers
  const handleOpenStatusModal = (report: Report) => {
    setStatusModalReport(report);
    const allowed = ALLOWED_STATUS_TRANSITIONS[report.status] || [];
    setNextStatus(allowed[0] || report.status);
    setStatusRemarks('');
    setUpdateError(null);
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalReport) return;

    if (statusRemarks.trim().length < 3) {
      setUpdateError('Please enter an inspection remark of at least 3 characters.');
      return;
    }

    setIsUpdatingStatus(true);
    setUpdateError(null);

    try {
      const res = await fetch(`/api/v1/admin/reports/${statusModalReport.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          newStatus: nextStatus,
          remarks: statusRemarks.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to update status.');
      }

      setStatusModalReport(null);
      fetchStats();
      fetchReportsQueue();
      fetchMapReports();
    } catch (err: any) {
      setUpdateError(err.message || 'Server error updating status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Resolution Modal Handlers
  const handleOpenResolutionModal = (report: Report) => {
    setResolveModalReport(report);
    setResolveRemarks('');
    setRepairImageFile(null);
    setRepairImagePreview(null);
    setResolveError(null);
  };

  const handleRepairImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setRepairImageFile(file);
      setRepairImagePreview(URL.createObjectURL(file));
    }
  };

  const handleResolutionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveModalReport) return;

    if (resolveRemarks.trim().length < 3) {
      setResolveError('Please provide a resolution note of at least 3 characters.');
      return;
    }

    setIsSubmittingResolution(true);
    setResolveError(null);

    try {
      let repairEvidenceId: string | undefined;

      // 1. If repair photo attached, stage it first via evidence API
      if (repairImageFile) {
        const formData = new FormData();
        formData.append('image', repairImageFile);
        formData.append('latitude', resolveModalReport.latitude.toString());
        formData.append('longitude', resolveModalReport.longitude.toString());
        formData.append('gpsAccuracyMeters', '5.0');
        formData.append('clientCapturedAt', new Date().toISOString());

        const stageRes = await fetch('/api/v1/evidence', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        const stageData = await stageRes.json();
        if (!stageRes.ok || !stageData.success) {
          throw new Error(stageData.error?.message || 'Failed to stage repair evidence image.');
        }

        repairEvidenceId = stageData.data.evidence.id;
      }

      // 2. Resolve report
      const res = await fetch(`/api/v1/admin/reports/${resolveModalReport.id}/resolution`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          remarks: resolveRemarks.trim(),
          repairEvidenceId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to resolve report.');
      }

      setResolveModalReport(null);
      fetchStats();
      fetchReportsQueue();
      fetchMapReports();
    } catch (err: any) {
      setResolveError(err.message || 'Error processing repair resolution.');
    } finally {
      setIsSubmittingResolution(false);
    }
  };

  return (
    <div className="dashboard-container">
      {/* Administrator Console Header */}
      <div className="welcome-banner admin-banner">
        <div className="welcome-profile">
          <div className="user-avatar admin-avatar">
            <ShieldAlert size={26} />
          </div>
          <div>
            <div className="welcome-label admin-label">Municipal Authority Console</div>
            <h2 className="welcome-name">{user?.fullName || 'Administrator'}</h2>
            <div className="welcome-meta">
              <span className="badge-location">
                <MapPin size={11} /> Macche Ward Administrator
              </span>
              <span className="admin-status-badge">
                <CheckCircle2 size={12} /> RBAC Verified: {user?.role}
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
          padding: '10px 16px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6ee7b7' }}>
          <Sparkles size={15} />
          <span>{loadingPing ? 'Validating server session...' : adminPing}</span>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          PostgreSQL Session: Active & Secure
        </span>
      </div>

      {/* Main Admin Navigation Tabs */}
      <div className="admin-nav-tabs-bar mb-4">
        <button
          className={`admin-nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
          id="tab-admin-overview"
        >
          <BarChart2 size={16} />
          <span>Operational Overview</span>
        </button>
        <button
          className={`admin-nav-tab ${activeTab === 'map' ? 'active' : ''}`}
          onClick={() => setActiveTab('map')}
          id="tab-admin-map"
        >
          <MapPin size={16} />
          <span>Interactive Ward Map</span>
          {mapReports.length > 0 && (
            <span className="tab-pill-count">{mapReports.length}</span>
          )}
        </button>
        <button
          className={`admin-nav-tab ${activeTab === 'queue' ? 'active' : ''}`}
          onClick={() => setActiveTab('queue')}
          id="tab-admin-queue"
        >
          <Layers size={16} />
          <span>Triage & Reports Queue</span>
          {totalCount > 0 && (
            <span className="tab-pill-count">{totalCount}</span>
          )}
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: OPERATIONAL OVERVIEW & METRICS                      */}
      {/* ========================================================= */}
      {activeTab === 'overview' && (
        <div className="admin-overview-section animate-fade-in">
          {isLoadingStats ? (
            <div className="loading-state-card mb-4">
              <div className="spinner-sm" />
              <p>Loading operational metrics from PostgreSQL...</p>
            </div>
          ) : (
            <>
          {/* Top KPI Metrics Row */}
          <div className="metrics-row">
            <div className="metric-box">
              <div className="metric-num">{stats?.totalReports ?? totalCount}</div>
              <div className="metric-label">
                <Activity size={13} style={{ display: 'inline', marginRight: 4 }} />
                Total Incoming Reports
              </div>
            </div>

            <div className="metric-box">
              <div className="metric-num" style={{ color: '#f59e0b' }}>
                {stats?.pendingTriageCount ?? 0}
              </div>
              <div className="metric-label">
                <Clock size={13} style={{ display: 'inline', marginRight: 4 }} />
                Pending Verification
              </div>
            </div>

            <div className="metric-box">
              <div className="metric-num" style={{ color: '#38bdf8' }}>
                {stats?.activeRepairsCount ?? 0}
              </div>
              <div className="metric-label">
                <Wrench size={13} style={{ display: 'inline', marginRight: 4 }} />
                Active Field Repairs
              </div>
            </div>

            <div className="metric-box">
              <div className="metric-num" style={{ color: '#10b981' }}>
                {stats?.resolvedCount ?? 0}
              </div>
              <div className="metric-label">
                <CheckCheck size={13} style={{ display: 'inline', marginRight: 4 }} />
                Confirmed Repaired
              </div>
            </div>

            {stats && stats.criticalHazardsCount > 0 && (
              <div className="metric-box metric-hazard">
                <div className="metric-num" style={{ color: '#ef4444' }}>
                  {stats.criticalHazardsCount}
                </div>
                <div className="metric-label">
                  <AlertTriangle size={13} style={{ display: 'inline', marginRight: 4 }} />
                  Critical Safety Hazards
                </div>
              </div>
            )}
          </div>

          {/* Analytics Visual Breakdown Grid */}
          <div className="admin-analytics-grid mt-4">
            {/* Category Breakdown Card */}
            <div className="analytics-card">
              <div className="flex-between mb-3">
                <h4 className="card-title">Fault Category Distribution</h4>
                <span className="text-xs text-muted">Macche Ward</span>
              </div>
              <div className="category-bars-list">
                {stats &&
                  Object.entries(FAULT_CATEGORY_LABELS).map(([catKey, meta]) => {
                    const count = stats.categoryCounts[catKey as FaultCategory] || 0;
                    const total = stats.totalReports || 1;
                    const pct = Math.round((count / total) * 100);

                    return (
                      <div key={catKey} className="cat-bar-item mb-3">
                        <div className="flex-between text-xs mb-1">
                          <span className="font-semibold">{meta.title}</span>
                          <span className="text-muted">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                catKey === FaultCategory.EXPOSED_WIRING ||
                                catKey === FaultCategory.POLE_DAMAGE
                                  ? '#ef4444'
                                  : '#38bdf8',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Turnaround & 7-Day Activity Card */}
            <div className="analytics-card">
              <div className="flex-between mb-3">
                <h4 className="card-title">Maintenance Turnaround & Activity</h4>
                <span className="text-xs text-muted">Last 7 Days</span>
              </div>

              <div className="resolution-time-banner mb-4">
                <div className="flex-center gap-2">
                  <Clock size={20} color="var(--accent-cyan)" />
                  <div>
                    <div className="text-xs text-muted">AVERAGE TURNAROUND TIME</div>
                    <div className="res-hours-headline font-mono">
                      {stats?.avgResolutionTimeHours !== null &&
                      stats?.avgResolutionTimeHours !== undefined
                        ? `${stats.avgResolutionTimeHours} hrs`
                        : 'Under Monitoring'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 7-Day Trend Mini Table */}
              <h5 className="text-xs text-muted uppercase tracking-wider mb-2">
                Daily Incoming vs. Resolved
              </h5>
              <div className="weekly-activity-table-wrap">
                <table className="weekly-trend-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Submitted</th>
                      <th>Resolved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats?.weeklyActivity &&
                      stats.weeklyActivity.map((day) => (
                        <tr key={day.date}>
                          <td className="font-mono text-xs">{day.date}</td>
                          <td>
                            <span className="badge-submitted-mini">+{day.submitted}</span>
                          </td>
                          <td>
                            <span className="badge-resolved-mini">✓ {day.resolved}</span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Quick Jump Callout */}
          <div className="overview-cta-strip mt-4 flex-between flex-wrap gap-3">
            <div>
              <h4>Ready to take administrative action?</h4>
              <p className="text-muted text-sm">
                Inspect streetlight defects pin-by-pin or triage incoming citizen submissions.
              </p>
            </div>
            <div className="flex-center gap-2">
              <button
                className="btn-secondary"
                onClick={() => setActiveTab('map')}
              >
                <MapPin size={14} />
                <span>Open Ward Map</span>
              </button>
              <button
                className="btn-primary"
                onClick={() => setActiveTab('queue')}
              >
                <Layers size={14} />
                <span>Go to Triage Queue</span>
              </button>
            </div>
          </div>
          </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: INTERACTIVE LEAFLET WARD MAP                       */}
      {/* ========================================================= */}
      {activeTab === 'map' && (
        <div className="admin-map-section animate-fade-in">
          <div className="flex-between mb-3">
            <div>
              <h3 className="section-title">Macche Ward Interactive Fault Map</h3>
              <p className="card-subheading">
                Spatial streetlight telemetry, defect cluster pins, and quick-dispatch actions.
              </p>
            </div>
            <button
              className="btn-refresh"
              onClick={fetchMapReports}
              title="Refresh map pins"
            >
              <RefreshCw size={14} />
              <span>Refresh Map</span>
            </button>
          </div>

          <MaccheMap
            reports={mapReports}
            onSelectReport={(rep) => onNavigate('report-detail', rep.id)}
            onUpdateStatus={handleOpenStatusModal}
            onResolveReport={handleOpenResolutionModal}
            height="620px"
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: TRIAGE & REPORTS QUEUE                             */}
      {/* ========================================================= */}
      {activeTab === 'queue' && (
        <div className="admin-queue-section animate-fade-in">
          <div className="flex-between mb-3">
            <div>
              <h3 className="section-title">Community Report Triage Queue</h3>
              <p className="card-subheading">
                Real-time incoming submissions from residents in Macche, Belagavi.
              </p>
            </div>
            <button
              className="btn-refresh"
              onClick={() => fetchReportsQueue()}
              disabled={isLoadingReports}
              title="Refresh queue"
            >
              <RefreshCw size={14} className={isLoadingReports ? 'spin' : ''} />
              <span>Refresh Queue</span>
            </button>
          </div>

          {/* Filter Bar */}
          <div className="admin-filter-bar mb-3">
            <form onSubmit={handleSearchSubmit} className="search-form-row">
              <div className="search-input-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="search-input"
                  placeholder="Search code, description, address, or resident..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  id="admin-search-input"
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="btn-clear-search"
                    onClick={handleClearSearch}
                  >
                    ✕
                  </button>
                )}
              </div>
              <button type="submit" className="btn-secondary btn-search" id="btn-admin-search">
                Search
              </button>
            </form>

            <div className="filters-dropdowns-row">
              <div className="filter-select-wrap">
                <Filter size={13} />
                <select
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="filter-select"
                  id="filter-status-select"
                >
                  <option value="">All Statuses</option>
                  {Object.entries(REPORT_STATUS_LABELS).map(([statusKey, meta]) => (
                    <option key={statusKey} value={statusKey}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-select-wrap">
                <select
                  value={filterCategory}
                  onChange={(e) => {
                    setFilterCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="filter-select"
                  id="filter-category-select"
                >
                  <option value="">All Categories</option>
                  {Object.entries(FAULT_CATEGORY_LABELS).map(([catKey, meta]) => (
                    <option key={catKey} value={catKey}>
                      {meta.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-select-wrap">
                <select
                  value={`${sortBy}-${sortOrder}`}
                  onChange={(e) => {
                    const [f, o] = e.target.value.split('-');
                    setSortBy(f);
                    setSortOrder(o as 'ASC' | 'DESC');
                  }}
                  className="filter-select"
                >
                  <option value="createdAt-DESC">Newest First</option>
                  <option value="createdAt-ASC">Oldest First</option>
                  <option value="reportCode-ASC">Report Code (A-Z)</option>
                  <option value="status-ASC">Status</option>
                </select>
              </div>
            </div>
          </div>

          {/* Queue Data Table */}
          {isLoadingReports ? (
            <div className="loading-state-card">
              <div className="spinner-sm" />
              <p>Filtering reports queue from PostgreSQL...</p>
            </div>
          ) : reports.length === 0 ? (
            <div className="empty-reports-card" style={{ padding: '36px 16px' }}>
              <Layers size={40} color="var(--accent-cyan)" />
              <h4 className="mt-2">No Reports Found</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                No reports matched the specified filters or search query in Macche ward.
              </p>
              {(searchTerm || filterStatus || filterCategory) && (
                <button
                  className="btn-secondary mt-3"
                  onClick={() => {
                    setSearchTerm('');
                    setFilterStatus('');
                    setFilterCategory('');
                    setCurrentPage(1);
                  }}
                >
                  Clear All Filters
                </button>
              )}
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
                    <th>Coordinates</th>
                    <th>Submitted</th>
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
                    const isHazard =
                      (rep.category === FaultCategory.EXPOSED_WIRING ||
                        rep.category === FaultCategory.POLE_DAMAGE) &&
                      rep.status !== ReportStatus.RESOLVED;

                    return (
                      <tr key={rep.id} id={`admin-row-${rep.reportCode.toLowerCase()}`}>
                        <td>
                          <strong className="code-text-mono">{rep.reportCode}</strong>
                          {isHazard && (
                            <span className="hazard-indicator" title="Critical hazard alert">
                              ⚠️
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="resident-name-text">
                            {rep.userFullName || 'Resident'}
                          </span>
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
                            {isAllowedStatusTransition(rep.status, ReportStatus.RESOLVED) &&
                              rep.status !== ReportStatus.RESOLVED && (
                                <button
                                  className="btn-action-sm btn-resolve-direct"
                                  onClick={() => handleOpenResolutionModal(rep)}
                                  title="Mark as resolved with repair proof"
                                  id={`btn-resolve-${rep.reportCode.toLowerCase()}`}
                                >
                                  <Check size={13} />
                                  <span>Resolve</span>
                                </button>
                              )}
                            <button
                              className="btn-action-sm btn-ai-inspect"
                              onClick={() => onNavigate('report-detail', rep.id)}
                              title="Inspect AI findings & authenticity telemetry"
                              id={`btn-ai-review-${rep.reportCode.toLowerCase()}`}
                            >
                              <Sparkles size={13} color="var(--accent-cyan)" />
                              <span>AI Review</span>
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

              {/* Pagination controls */}
              {totalPages > 1 && (
                <div className="table-pagination-bar flex-between mt-3">
                  <span className="text-xs text-muted">
                    Page {currentPage} of {totalPages} ({totalCount} reports)
                  </span>
                  <div className="flex-center gap-1">
                    <button
                      className="btn-page-step"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      className="btn-page-step"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: STATUS TRANSITION                                */}
      {/* ========================================================= */}
      {statusModalReport && (
        <div className="modal-backdrop" id="status-update-modal">
          <div className="modal-card">
            <div className="modal-header flex-between">
              <div>
                <span className="badge-pill-cyan">Status Transition</span>
                <h3>Update Report {statusModalReport.reportCode}</h3>
              </div>
              <button
                className="btn-close-modal"
                onClick={() => setStatusModalReport(null)}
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
                  <span className="font-semibold">{statusModalReport.status}</span>
                  <span className="text-muted ml-2">
                    ({REPORT_STATUS_LABELS[statusModalReport.status]?.label})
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
                  {(ALLOWED_STATUS_TRANSITIONS[statusModalReport.status] || []).map((target) => (
                    <option key={target} value={target}>
                      {REPORT_STATUS_LABELS[target]?.label || target} ({target})
                    </option>
                  ))}
                </select>
                <div className="field-hint">
                  Enforces finite state machine rules across report lifecycle.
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
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                  placeholder="E.g., Field inspection completed; dispatched repair team for luminaire replacement."
                  required
                />
                <div className="field-hint">
                  Remarks will be permanently recorded in the immutable audit trail.
                </div>
              </div>

              <div className="modal-actions flex-between mt-4">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setStatusModalReport(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-confirm-status-update"
                  className="btn-primary"
                  disabled={isUpdatingStatus || statusRemarks.trim().length < 3}
                >
                  {isUpdatingStatus ? (
                    <>
                      <div className="spinner-sm" />
                      <span>Updating...</span>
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

      {/* ========================================================= */}
      {/* MODAL 2: RESOLUTION WITH BEFORE / AFTER EVIDENCE          */}
      {/* ========================================================= */}
      {resolveModalReport && (
        <div className="modal-backdrop" id="resolution-modal">
          <div className="modal-card modal-card-lg">
            <div className="modal-header flex-between">
              <div>
                <span className="badge-pill-emerald">Repair Resolution</span>
                <h3>Resolve Streetlight {resolveModalReport.reportCode}</h3>
              </div>
              <button
                className="btn-close-modal"
                onClick={() => setResolveModalReport(null)}
                aria-label="Close resolution modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleResolutionSubmit} className="modal-body mt-3">
              {resolveError && (
                <div className="alert-box error mb-3">
                  <AlertTriangle size={16} />
                  <span>{resolveError}</span>
                </div>
              )}

              {/* Before Photo & Metadata Summary */}
              <div className="before-after-preview-grid mb-3">
                <div className="evidence-preview-panel">
                  <span className="panel-badge before-badge">Before: Resident Initial Fault</span>
                  {resolveModalReport.imageUrl ? (
                    <img
                      src={resolveModalReport.imageUrl}
                      alt="Initial fault evidence"
                      className="preview-evidence-img"
                    />
                  ) : (
                    <div className="preview-placeholder">No Initial Photo</div>
                  )}
                  <div className="text-xs text-muted mt-1">
                    Defect: {FAULT_CATEGORY_LABELS[resolveModalReport.category]?.title}
                  </div>
                </div>

                <div className="evidence-preview-panel">
                  <span className="panel-badge after-badge">After: Municipal Repair Proof</span>
                  {repairImagePreview ? (
                    <div className="repair-img-selected-wrap">
                      <img
                        src={repairImagePreview}
                        alt="Repair proof preview"
                        className="preview-evidence-img"
                      />
                      <button
                        type="button"
                        className="btn-remove-thumb"
                        onClick={() => {
                          setRepairImageFile(null);
                          setRepairImagePreview(null);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <label className="upload-repair-dropzone" htmlFor="repair-photo-input">
                      <Camera size={24} color="var(--accent-emerald)" />
                      <span className="font-semibold text-xs mt-1">Attach Repair Photo</span>
                      <span className="text-muted text-xs">Click or capture</span>
                      <input
                        id="repair-photo-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        style={{ display: 'none' }}
                        onChange={handleRepairImageSelect}
                      />
                    </label>
                  )}
                  <div className="text-xs text-muted mt-1">
                    {repairImageFile ? `File: ${repairImageFile.name}` : 'Optional photograph proof'}
                  </div>
                </div>
              </div>

              {/* Resolution Notes */}
              <div className="form-group mb-3">
                <label className="field-label" htmlFor="resolve-remarks-input">
                  Resolution / Repair Notes *
                </label>
                <textarea
                  id="resolve-remarks-input"
                  className="input-textarea"
                  rows={3}
                  value={resolveRemarks}
                  onChange={(e) => setResolveRemarks(e.target.value)}
                  placeholder="E.g., Replaced burnt fixture with new 60W LED luminaire and re-secured junction wiring. Tested light operation: fully operational."
                  required
                />
                <div className="field-hint">
                  Detailed repair notes are visible to the reporting resident and saved to the audit ledger.
                </div>
              </div>

              <div className="modal-actions flex-between mt-4">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setResolveModalReport(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-confirm-resolution"
                  className="btn-primary btn-emerald"
                  disabled={isSubmittingResolution || resolveRemarks.trim().length < 3}
                >
                  {isSubmittingResolution ? (
                    <>
                      <div className="spinner-sm" />
                      <span>Saving Resolution...</span>
                    </>
                  ) : (
                    <>
                      <CheckCheck size={16} />
                      <span>Mark RESOLVED & Record Proof</span>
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
