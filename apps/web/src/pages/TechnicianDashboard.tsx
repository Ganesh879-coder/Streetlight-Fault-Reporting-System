import React, { useEffect, useState, useMemo, useRef } from 'react';
import L from 'leaflet';
import {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderChecklist,
  TechnicianDashboardStats,
  ComplaintPriority,
} from '@streetlight-care/shared';
import { useAuth } from '../context/AuthContext';
import {
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MapPin,
  Navigation as NavIcon,
  Camera,
  RefreshCw,
  ShieldCheck,
  Search,
  Upload,
  WifiOff,
  FileCheck,
} from 'lucide-react';

const EMPTY_CHECKLIST: WorkOrderChecklist = {
  safetyIsolationChecked: false,
  fixtureInspected: false,
  wiringChecked: false,
  powerSupplyTested: false,
  lampReplacedOrRepaired: false,
  postRepairTestPassed: false,
};

const CHECKLIST_LABELS: Array<{ key: keyof WorkOrderChecklist; label: string }> = [
  { key: 'safetyIsolationChecked', label: '1. Power / MCB safely isolated before work' },
  { key: 'fixtureInspected', label: '2. Luminaire housing & mount inspected' },
  { key: 'wiringChecked', label: '3. Junction wiring & insulation verified' },
  { key: 'powerSupplyTested', label: '4. Voltage & supply continuity tested' },
  { key: 'lampReplacedOrRepaired', label: '5. Lamp / driver / component repaired' },
  { key: 'postRepairTestPassed', label: '6. Post-repair load test passed' },
];

export const TechnicianDashboard: React.FC = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<TechnicianDashboardStats | null>(null);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [activeTab, setActiveTab] = useState<'orders' | 'map'>('orders');

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Field Execution Form States
  const [progressNote, setProgressNote] = useState<string>('');
  const [isDelayed, setIsDelayed] = useState<boolean>(false);
  const [delayReason, setDelayReason] = useState<string>('');
  const [estimatedCompletionAt, setEstimatedCompletionAt] = useState<string>('');
  const [checklist, setChecklist] = useState<WorkOrderChecklist>(EMPTY_CHECKLIST);
  const [completionNotes, setCompletionNotes] = useState<string>('');
  const [beforeEvidenceId, setBeforeEvidenceId] = useState<string>('');
  const [afterEvidenceId, setAfterEvidenceId] = useState<string>('');
  const [draftRestored, setDraftRestored] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const fetchDashboardData = async (preserveSelectedId?: string) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (priorityFilter !== 'ALL') params.set('priority', priorityFilter);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());

      const [statsRes, woRes] = await Promise.all([
        fetch('/api/v1/technician/stats', { credentials: 'include' }),
        fetch(`/api/v1/technician/work-orders?${params.toString()}`, { credentials: 'include' }),
      ]);
      const statsJson = await statsRes.json();
      const woJson = await woRes.json();

      if (statsJson.success) setStats(statsJson.data.stats);
      if (woJson.success) {
        const list: WorkOrder[] = woJson.data.workOrders || [];
        setWorkOrders(list);
        const targetId = preserveSelectedId || selectedOrder?.id;
        if (targetId) {
          await loadWorkOrderDetail(targetId);
        } else if (list.length > 0) {
          await loadWorkOrderDetail(list[0].id);
        } else {
          setSelectedOrder(null);
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to load technician dashboard' });
    } finally {
      setIsLoading(false);
    }
  };

  const loadWorkOrderDetail = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/technician/work-orders/${id}`, { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success) {
        const wo: WorkOrder = json.data.workOrder;
        setSelectedOrder(wo);
        // Check secure localStorage offline draft (text notes & checklist checkboxes only; never evidence/tokens)
        const draftKey = user ? `sc_tech_draft_${user.id}_${wo.id}` : '';
        if (draftKey && ['COMPLETED', 'CANCELLED', 'AWAITING_VERIFICATION'].includes(wo.status)) {
          localStorage.removeItem(draftKey);
        } else {
          const savedDraft = draftKey ? localStorage.getItem(draftKey) : null;
          if (savedDraft) {
            try {
              const parsed = JSON.parse(savedDraft);
              setProgressNote(parsed.progressNote || '');
              setDelayReason(parsed.delayReason || wo.delayReason || '');
              setIsDelayed(Boolean(parsed.isDelayed));
              setCompletionNotes(parsed.completionNotes || '');
              setChecklist(parsed.checklist || wo.checklist || EMPTY_CHECKLIST);
              setBeforeEvidenceId(wo.beforeEvidenceId || '');
              setAfterEvidenceId(wo.repairEvidenceId || '');
              setDraftRestored(true);
              return;
            } catch {
              // fallback to server values
            }
          }
        }
        setDraftRestored(false);
        setChecklist(wo.checklist || EMPTY_CHECKLIST);
        setDelayReason(wo.delayReason || '');
        setIsDelayed(wo.status === WorkOrderStatus.DELAYED);
        setBeforeEvidenceId(wo.beforeEvidenceId || '');
        setAfterEvidenceId(wo.repairEvidenceId || '');
        setProgressNote('');
        setCompletionNotes('');
      } else if (user) {
        // Reassigned / cancelled / unauthorized order: clear stale draft cleanly
        localStorage.removeItem(`sc_tech_draft_${user.id}_${id}`);
      }
    } catch (err) {
      console.warn('Error loading work order detail:', err);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isOnline && !actionBusy) {
        fetchDashboardData(selectedOrder?.id);
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [isOnline, actionBusy, selectedOrder?.id, statusFilter, priorityFilter]);

  // Persist offline draft automatically (form notes/checklist ONLY — never evidence IDs, tokens, or PII)
  useEffect(() => {
    if (!user || !selectedOrder) return;
    if (
      selectedOrder.status === WorkOrderStatus.COMPLETED ||
      selectedOrder.status === WorkOrderStatus.CANCELLED ||
      selectedOrder.status === WorkOrderStatus.AWAITING_VERIFICATION
    ) {
      return;
    }
    const draftKey = `sc_tech_draft_${user.id}_${selectedOrder.id}`;
    const hasContent =
      progressNote.trim() ||
      completionNotes.trim() ||
      delayReason.trim() ||
      Object.values(checklist).some(Boolean);
    if (hasContent) {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          progressNote,
          delayReason,
          isDelayed,
          completionNotes,
          checklist,
        })
      );
    }
  }, [progressNote, delayReason, isDelayed, completionNotes, checklist, selectedOrder?.id, selectedOrder?.status, user?.id]);

  const clearDraft = (woId: string) => {
    if (user) {
      localStorage.removeItem(`sc_tech_draft_${user.id}_${woId}`);
    }
    setDraftRestored(false);
  };

  // Render Leaflet Field Map tab
  useEffect(() => {
    if (activeTab !== 'map' || !mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current).setView([15.8569, 74.5114], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const bounds: L.LatLngExpression[] = [];
    for (const wo of workOrders) {
      if (typeof wo.latitude === 'number' && typeof wo.longitude === 'number') {
        const color =
          wo.priority === ComplaintPriority.CRITICAL
            ? '#f43f5e'
            : wo.status === WorkOrderStatus.DELAYED
            ? '#f59e0b'
            : wo.status === WorkOrderStatus.COMPLETED
            ? '#10b981'
            : '#38bdf8';

        const marker = L.circleMarker([wo.latitude, wo.longitude], {
          radius: 9,
          fillColor: color,
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.9,
        }).addTo(map);

        marker.bindPopup(
          `<div style="font-size:12px;">
            <strong>${wo.workOrderCode}</strong> (${wo.status})<br/>
            Pole: ${wo.poleNumber || 'Unregistered'} • ${wo.locality || 'Belagavi'}<br/>
            <a href="https://www.openstreetmap.org/directions?to=${wo.latitude},${wo.longitude}" target="_blank" rel="noreferrer">Open Directions</a>
          </div>`
        );
        marker.on('click', () => {
          loadWorkOrderDetail(wo.id);
        });
        bounds.push([wo.latitude, wo.longitude]);
      }
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds as any, { padding: [30, 30], maxZoom: 15 });
    }

    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [activeTab, workOrders]);

  const handleUploadEvidence = async (file: File, target: 'before' | 'after') => {
    if (!selectedOrder) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('latitude', String(selectedOrder.latitude || 15.8617));
      formData.append('longitude', String(selectedOrder.longitude || 74.4578));
      formData.append('gpsAccuracyMeters', '10');

      const res = await fetch('/api/v1/evidence', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || 'Evidence upload failed');
      }
      const evId = json.data.evidence.id;
      if (target === 'before') setBeforeEvidenceId(evId);
      else setAfterEvidenceId(evId);
      setFeedback({ type: 'ok', text: `${target === 'before' ? 'Before-repair' : 'After-repair'} photo staged securely.` });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Upload failed' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAcceptAssignment = async () => {
    if (!selectedOrder) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/technician/work-orders/${selectedOrder.id}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notes: 'Assignment accepted for field dispatch' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Unable to accept work order');
      setFeedback({ type: 'ok', text: `Accepted work order ${selectedOrder.workOrderCode}.` });
      await fetchDashboardData(selectedOrder.id);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartRepair = async () => {
    if (!selectedOrder) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/technician/work-orders/${selectedOrder.id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          beforeEvidenceId: beforeEvidenceId || undefined,
          notes: progressNote.trim() || 'Started repair on site',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Unable to start repair');
      setProgressNote('');
      setFeedback({ type: 'ok', text: `Repair started on ${selectedOrder.workOrderCode}.` });
      await fetchDashboardData(selectedOrder.id);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/technician/work-orders/${selectedOrder.id}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          notes: progressNote.trim() || 'Field maintenance checklist updated',
          checklist,
          isDelayed,
          delayReason: isDelayed ? delayReason.trim() : undefined,
          estimatedCompletionAt: isDelayed && estimatedCompletionAt ? new Date(estimatedCompletionAt).toISOString() : undefined,
          beforeEvidenceId: beforeEvidenceId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Progress update failed');
      setProgressNote('');
      clearDraft(selectedOrder.id);
      setFeedback({
        type: 'ok',
        text: isDelayed ? 'Delay notice sent to administrator and resident.' : 'Progress & checklist saved.',
      });
      await fetchDashboardData(selectedOrder.id);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitForReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/technician/work-orders/${selectedOrder.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          completionNotes: completionNotes.trim(),
          afterEvidenceId,
          beforeEvidenceId: beforeEvidenceId || undefined,
          checklist,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Submission failed');
      clearDraft(selectedOrder.id);
      setFeedback({
        type: 'ok',
        text: 'Repair evidence submitted for Administrator approval (Awaiting Verification).',
      });
      await fetchDashboardData(selectedOrder.id);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  };

  const priorityBadgeClass = (p: ComplaintPriority) => {
    switch (p) {
      case ComplaintPriority.CRITICAL:
        return 'wo-badge wo-badge-critical';
      case ComplaintPriority.HIGH:
        return 'wo-badge wo-badge-high';
      case ComplaintPriority.MEDIUM:
        return 'wo-badge wo-badge-medium';
      default:
        return 'wo-badge wo-badge-low';
    }
  };

  const visibleOrders = useMemo(() => {
    if (!searchTerm.trim()) return workOrders;
    const t = searchTerm.toLowerCase();
    return workOrders.filter(
      (w) =>
        w.workOrderCode.toLowerCase().includes(t) ||
        (w.reportCode && w.reportCode.toLowerCase().includes(t)) ||
        (w.poleNumber && w.poleNumber.toLowerCase().includes(t)) ||
        (w.locality && w.locality.toLowerCase().includes(t))
    );
  }, [workOrders, searchTerm]);

  return (
    <div className="dashboard-container" id="technician-portal-root">
      {/* Header Banner */}
      <div className="welcome-banner">
        <div className="welcome-profile">
          <div className="user-avatar">
            <Wrench size={20} />
          </div>
          <div>
            <div className="welcome-label">Field Maintenance Technician Portal</div>
            <h2 className="welcome-name">{user?.fullName || 'Field Technician'}</h2>
            <div className="welcome-meta">
              <span className="badge-location">
                <MapPin size={10} /> Belagavi City Field Operations
              </span>
              <span className="account-role-tag">
                <ShieldCheck size={12} /> Qualified Technician Account
              </span>
              {draftRestored && (
                <span className="wo-badge wo-badge-warn">Offline Draft Restored</span>
              )}
            </div>
          </div>
        </div>

        <div className="welcome-actions flex-center gap-2">
          <button
            className={activeTab === 'orders' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('orders')}
            id="btn-tech-tab-orders"
          >
            <Wrench size={15} />
            <span>Work Orders</span>
          </button>
          <button
            className={activeTab === 'map' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('map')}
            id="btn-tech-tab-map"
          >
            <NavIcon size={15} />
            <span>Field Map</span>
          </button>
          <button
            className="btn-secondary"
            onClick={() => fetchDashboardData(selectedOrder?.id)}
            title="Sync latest assignments"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="auth-error-banner" role="alert" style={{ marginBottom: 14 }}>
          <WifiOff size={16} />
          <span>Offline detected — notes and checklist drafts are safely cached locally until connection returns.</span>
        </div>
      )}

      {feedback && (
        <div
          className={feedback.type === 'ok' ? 'recent-report-row' : 'auth-error-banner'}
          style={{
            marginBottom: 14,
            borderColor: feedback.type === 'ok' ? 'var(--accent-emerald)' : 'var(--accent-rose)',
          }}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      {/* KPI Metrics */}
      <div className="tech-stats-grid">
        <div className="tech-stat-tile">
          <div className="tech-stat-value" id="tech-stat-total">{stats?.totalAssigned ?? '—'}</div>
          <div className="tech-stat-label">Total Assigned</div>
        </div>
        <div className="tech-stat-tile">
          <div className="tech-stat-value" id="tech-stat-pending">{stats?.pendingAcceptance ?? '—'}</div>
          <div className="tech-stat-label">New Assignments</div>
        </div>
        <div className="tech-stat-tile">
          <div className="tech-stat-value" id="tech-stat-active">{stats?.inProgress ?? '—'}</div>
          <div className="tech-stat-label">In Progress</div>
        </div>
        <div className="tech-stat-tile">
          <div className="tech-stat-value" id="tech-stat-awaiting">{stats?.awaitingVerification ?? '—'}</div>
          <div className="tech-stat-label">Awaiting Admin Review</div>
        </div>
        <div className="tech-stat-tile">
          <div className="tech-stat-value" id="tech-stat-completed">{stats?.completed ?? '—'}</div>
          <div className="tech-stat-label">Approved & Completed</div>
        </div>
      </div>

      {/* Filters */}
      <div className="reports-search-bar" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div className="search-input-wrap" style={{ flex: '1 1 220px' }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search WO code, report code, pole #..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by work order status"
        >
          <option value="ALL">All Statuses</option>
          <option value="ASSIGNED">Assigned (New)</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="DELAYED">Delayed</option>
          <option value="RETURNED">Returned for Rework</option>
          <option value="AWAITING_VERIFICATION">Awaiting Admin Review</option>
          <option value="COMPLETED">Completed</option>
        </select>
        <select
          className="filter-select"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          aria-label="Filter by priority"
        >
          <option value="ALL">All Priorities</option>
          <option value="CRITICAL">Critical Hazard</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
      </div>

      {activeTab === 'map' ? (
        <div className="wo-detail-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Assigned Field Work Map</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Tap any work order pin to view site coordinates and open GPS directions.
              </p>
            </div>
          </div>
          <div
            ref={mapContainerRef}
            id="technician-field-map"
            style={{ width: '100%', height: '420px', borderRadius: '12px', overflow: 'hidden' }}
          />
        </div>
      ) : (
        <div className="tech-workspace-grid">
          {/* Assigned Work Orders List */}
          <div className="wo-list-panel">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: 12 }}>
              Assigned Work Orders ({visibleOrders.length})
            </h3>

            {isLoading && visibleOrders.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Loading work orders...</p>
            ) : visibleOrders.length === 0 ? (
              <div className="empty-recent-card">
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  No work orders match the active filter.
                </p>
              </div>
            ) : (
              visibleOrders.map((wo) => (
                <button
                  key={wo.id}
                  type="button"
                  onClick={() => loadWorkOrderDetail(wo.id)}
                  className={`wo-card ${selectedOrder?.id === wo.id ? 'selected' : ''}`}
                  data-wo-code={wo.workOrderCode}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: '0.88rem', color: 'var(--accent-cyan)' }}>{wo.workOrderCode}</strong>
                    <span className={priorityBadgeClass(wo.priority)}>{wo.priority}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    {wo.faultCategory} • {wo.poleNumber || 'Unregistered Pole'} • {wo.locality || 'Belagavi'}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                    <span className="wo-badge wo-badge-medium">{wo.status.replace(/_/g, ' ')}</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {wo.reportCode}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Selected Work Order Detail & Field Workflow */}
          <div className="wo-detail-panel">
            {!selectedOrder ? (
              <div className="empty-recent-card">
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Select a work order from the list to inspect site details and update field progress.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>{selectedOrder.workOrderCode}</h3>
                      <span className={priorityBadgeClass(selectedOrder.priority)}>{selectedOrder.priority}</span>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      Complaint {selectedOrder.reportCode} • Status: <strong>{selectedOrder.status}</strong>
                    </p>
                  </div>

                  {selectedOrder.latitude && selectedOrder.longitude && (
                    <a
                      href={`https://www.openstreetmap.org/directions?to=${selectedOrder.latitude},${selectedOrder.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    >
                      <NavIcon size={14} />
                      <span>Navigate to Pole</span>
                    </a>
                  )}
                </div>

                {/* Admin Returned Notice */}
                {selectedOrder.status === WorkOrderStatus.RETURNED && selectedOrder.adminReviewNotes && (
                  <div className="auth-error-banner" role="alert">
                    <AlertTriangle size={16} />
                    <div>
                      <strong>Returned by Administrator for Rework:</strong> {selectedOrder.adminReviewNotes}
                    </div>
                  </div>
                )}

                {selectedOrder.status === WorkOrderStatus.AWAITING_VERIFICATION && (
                  <div className="recent-report-row" style={{ borderColor: 'var(--accent-amber)' }}>
                    <Clock size={15} style={{ display: 'inline', marginRight: 6, color: 'var(--accent-amber)' }} />
                    <span>
                      <strong>Awaiting Administrator Review:</strong> Technicians cannot self-approve completion. The complaint remains open until verified by an administrator.
                    </span>
                  </div>
                )}

                {selectedOrder.status === WorkOrderStatus.COMPLETED && (
                  <div className="recent-report-row" style={{ borderColor: 'var(--accent-emerald)' }}>
                    <CheckCircle2 size={15} style={{ display: 'inline', marginRight: 6, color: 'var(--accent-emerald)' }} />
                    <span>
                      <strong>Approved & Completed:</strong> {selectedOrder.adminReviewNotes || 'Verified by administrator.'}
                    </span>
                  </div>
                )}

                {/* Site & Fault Context (No resident PII exposed) */}
                <div className="recent-report-row">
                  <div style={{ fontSize: '0.82rem', lineHeight: 1.55 }}>
                    <p><strong>Asset:</strong> {selectedOrder.poleNumber || 'Unregistered Pole'} ({selectedOrder.locality || 'Belagavi City'})</p>
                    <p><strong>Site Address:</strong> {selectedOrder.addressText || 'Check map coordinates'}</p>
                    <p><strong>Fault Description:</strong> {selectedOrder.reportDescription}</p>
                    {selectedOrder.instructions && (
                      <p><strong>Admin Instructions:</strong> {selectedOrder.instructions}</p>
                    )}
                  </div>
                </div>

                {/* Initial / Before / After Photos */}
                <div className="photo-compare-grid">
                  {selectedOrder.initialImageUrl && (
                    <div className="photo-box">
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Initial Fault Photo</span>
                      <img src={selectedOrder.initialImageUrl} alt="Initial streetlight fault" />
                    </div>
                  )}
                  {(selectedOrder.beforeImageUrl || beforeEvidenceId) && (
                    <div className="photo-box">
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Before-Repair Photo</span>
                      <img
                        src={selectedOrder.beforeImageUrl || `/api/v1/evidence/${beforeEvidenceId}/image`}
                        alt="Before repair"
                      />
                    </div>
                  )}
                  {(selectedOrder.repairImageUrl || afterEvidenceId) && (
                    <div className="photo-box">
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>After-Repair Proof</span>
                      <img
                        src={selectedOrder.repairImageUrl || `/api/v1/evidence/${afterEvidenceId}/image`}
                        alt="After repair proof"
                      />
                    </div>
                  )}
                </div>

                {/* Action Bar: Accept / Start */}
                {(selectedOrder.status === WorkOrderStatus.ASSIGNED ||
                  selectedOrder.status === WorkOrderStatus.RETURNED) && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={actionBusy}
                      onClick={handleAcceptAssignment}
                      id="btn-tech-accept"
                    >
                      <CheckCircle2 size={15} />
                      <span>Accept Assignment</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={actionBusy}
                      onClick={handleStartRepair}
                      id="btn-tech-start"
                    >
                      <Wrench size={15} />
                      <span>Start Repair Now</span>
                    </button>
                  </div>
                )}

                {selectedOrder.status === WorkOrderStatus.ACCEPTED && (
                  <div>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={actionBusy}
                      onClick={handleStartRepair}
                      id="btn-tech-start"
                    >
                      <Wrench size={15} />
                      <span>Start On-Site Repair</span>
                    </button>
                  </div>
                )}

                {/* Active Repair Execution Section */}
                {['ACCEPTED', 'IN_PROGRESS', 'DELAYED', 'RETURNED'].includes(selectedOrder.status) && (
                  <>
                    {/* Before & After Photo Staging */}
                    <div className="recent-report-row">
                      <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 8 }}>
                        <Camera size={14} style={{ display: 'inline', marginRight: 6 }} />
                        Field Photographic Evidence (Private Storage)
                      </strong>
                      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        <label className="btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 12px', cursor: 'pointer' }}>
                          <Upload size={14} />
                          <span>{beforeEvidenceId ? 'Replace Before Photo' : 'Upload Before Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadEvidence(f, 'before');
                            }}
                          />
                        </label>
                        <label className="btn-primary" style={{ fontSize: '0.78rem', padding: '6px 12px', cursor: 'pointer' }}>
                          <Upload size={14} />
                          <span>{afterEvidenceId ? 'After Photo Ready' : 'Upload After-Repair Photo *'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            id="input-after-evidence"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadEvidence(f, 'after');
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {/* Safety & Maintenance Checklist */}
                    <div>
                      <strong style={{ fontSize: '0.84rem', display: 'block' }}>
                        Electrical Safety & Maintenance Checklist
                      </strong>
                      <div className="checklist-grid">
                        {CHECKLIST_LABELS.map((item) => (
                          <label key={item.key} className="checklist-item">
                            <input
                              type="checkbox"
                              checked={Boolean(checklist[item.key])}
                              onChange={(e) =>
                                setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                              }
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Progress / Delay Form */}
                    <form onSubmit={handleSaveProgress} className="recent-report-row" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <strong style={{ fontSize: '0.84rem' }}>Progress Update / Delay Report</strong>
                      <textarea
                        rows={2}
                        className="phase5-textarea"
                        placeholder="Field progress observation or parts requirement..."
                        value={progressNote}
                        onChange={(e) => setProgressNote(e.target.value)}
                      />
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem' }}>
                        <input
                          type="checkbox"
                          checked={isDelayed}
                          onChange={(e) => setIsDelayed(e.target.checked)}
                        />
                        <span>Report Field Delay (spare parts, access restriction, weather)</span>
                      </label>
                      {isDelayed && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <input
                            type="text"
                            className="phase5-input"
                            placeholder="Delay reason *"
                            value={delayReason}
                            onChange={(e) => setDelayReason(e.target.value)}
                            required
                          />
                          <input
                            type="date"
                            className="phase5-input"
                            value={estimatedCompletionAt}
                            onChange={(e) => setEstimatedCompletionAt(e.target.value)}
                          />
                        </div>
                      )}
                      <div>
                        <button
                          type="submit"
                          className="btn-secondary"
                          disabled={actionBusy}
                          id="btn-tech-save-progress"
                          style={{ fontSize: '0.8rem', padding: '7px 14px' }}
                        >
                          Save Progress / Checklist
                        </button>
                      </div>
                    </form>

                    {/* Submit Completion for Admin Review */}
                    <form onSubmit={handleSubmitForReview} className="recent-report-row" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderColor: 'rgba(16,185,129,0.35)' }}>
                      <strong style={{ fontSize: '0.84rem', color: '#6ee7b7' }}>
                        <FileCheck size={14} style={{ display: 'inline', marginRight: 6 }} />
                        Submit Repair Completion for Administrator Review
                      </strong>
                      <textarea
                        rows={2}
                        required
                        className="phase5-textarea"
                        id="input-completion-notes"
                        placeholder="Summarize parts replaced, circuit tests, and final repair remarks..."
                        value={completionNotes}
                        onChange={(e) => setCompletionNotes(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={actionBusy || !afterEvidenceId || completionNotes.trim().length < 5}
                        id="btn-tech-submit-complete"
                      >
                        Submit Completion for Admin Approval
                      </button>
                    </form>
                  </>
                )}

                {/* Immutable Work Order Update Log */}
                {selectedOrder.updates && selectedOrder.updates.length > 0 && (
                  <div>
                    <strong style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Field Work History</strong>
                    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {selectedOrder.updates.map((u) => (
                        <div key={u.id} style={{ fontSize: '0.76rem', padding: '6px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 6 }}>
                          <strong>{u.actionType}</strong> • {u.actorName || 'System'} •{' '}
                          <span style={{ color: 'var(--text-muted)' }}>{new Date(u.createdAt).toLocaleString()}</span>
                          {u.notes && <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{u.notes}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
