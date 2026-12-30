import React, { useState, useEffect } from 'react';
import {
  Report,
  ReportStatus,
  AdminComprehensiveStats,
} from '@streetlight-care/shared';
import { AdminLayout, AdminSection } from '../components/admin/AdminLayout';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminComplaintsTab } from '../components/admin/AdminComplaintsTab';
import { AdminAiVerificationTab } from '../components/admin/AdminAiVerificationTab';
import { AdminMaintenanceTab } from '../components/admin/AdminMaintenanceTab';
import { AdminResidentsTab } from '../components/admin/AdminResidentsTab';
import { AdminAnalyticsTab } from '../components/admin/AdminAnalyticsTab';
import { AdminAuditLogsTab } from '../components/admin/AdminAuditLogsTab';
import { AdminStreetlightsTab } from '../components/admin/AdminStreetlightsTab';
import { MaccheMap } from '../components/MaccheMap';
import { X } from 'lucide-react';

interface AdminDashboardProps {
  onNavigate?: (tab: string, param?: any) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = () => {
  const [currentSection, setCurrentSection] = useState<AdminSection>('overview');

  // Stats State
  const [comprehensiveStats, setComprehensiveStats] = useState<AdminComprehensiveStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);

  // Complaints Queue State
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

  // Modals
  const [inspectModalReport, setInspectModalReport] = useState<Report | null>(null);
  const [assignModalReport, setAssignModalReport] = useState<Report | null>(null);
  const [statusModalReport, setStatusModalReport] = useState<Report | null>(null);
  const [nextStatus, setNextStatus] = useState<ReportStatus>(ReportStatus.PENDING_VERIFICATION);
  const [statusRemarks, setStatusRemarks] = useState<string>('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);

  // Technician Assignment State
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [selectedTechId, setSelectedTechId] = useState<string>('');
  const [assignInstructions, setAssignInstructions] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  useEffect(() => {
    fetchStats();
    fetchReportsQueue();
    fetchMapReports();
    fetchTechniciansList();
  }, []);

  useEffect(() => {
    fetchReportsQueue();
  }, [currentPage, filterStatus, filterCategory, searchTerm]);

  const fetchStats = async () => {
    setIsLoadingStats(true);
    try {
      const res = await fetch('/api/v1/admin/analytics/comprehensive', { credentials: 'include' });
      const json = await res.json();
      if (json.success) {
        setComprehensiveStats(json.data.stats);
      }
    } catch (err) {
      console.error('Failed to load comprehensive stats:', err);
    } finally {
      setIsLoadingStats(false);
    }
  };

  const fetchTechniciansList = async () => {
    try {
      const res = await fetch('/api/v1/admin/technicians', { credentials: 'include' });
      const json = await res.json();
      if (json.success) {
        setTechnicians(json.data.technicians || []);
        if (json.data.technicians?.length) {
          setSelectedTechId(json.data.technicians[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch technicians list:', err);
    }
  };

  const fetchReportsQueue = async () => {
    setIsLoadingReports(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: '15',
        sortBy: 'createdAt',
        sortOrder: 'DESC',
      });
      if (searchTerm) params.append('search', searchTerm);
      if (filterStatus) params.append('status', filterStatus);
      if (filterCategory) params.append('category', filterCategory);

      const res = await fetch(`/api/v1/admin/reports?${params.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (json.success) {
        setReports(json.data.reports);
        setTotalCount(json.data.total);
        setTotalPages(json.data.totalPages || 1);
      }
    } catch (err) {
      console.error('Failed to load complaints queue:', err);
    } finally {
      setIsLoadingReports(false);
    }
  };

  const fetchMapReports = async () => {
    try {
      const res = await fetch('/api/v1/admin/reports?allForMap=true', { credentials: 'include' });
      const json = await res.json();
      if (json.success) {
        setMapReports(json.data.reports || []);
      }
    } catch (err) {
      console.error('Failed to load map reports:', err);
    }
  };

  // Status Update Handler
  const handleUpdateStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalReport || !statusRemarks.trim()) return;

    setIsUpdatingStatus(true);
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
      const json = await res.json();
      if (json.success) {
        setStatusModalReport(null);
        setStatusRemarks('');
        fetchReportsQueue();
        fetchStats();
      }
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Work Order Assignment Handler
  const handleAssignWorkOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalReport || !selectedTechId) return;

    setIsAssigning(true);
    try {
      const res = await fetch('/api/v1/admin/work-orders/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          reportId: assignModalReport.id,
          technicianId: selectedTechId,
          priority: assignModalReport.category === 'EXPOSED_WIRING' || assignModalReport.category === 'POLE_DAMAGE' ? 'CRITICAL' : 'MEDIUM',
          instructions: assignInstructions.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setAssignModalReport(null);
        setAssignInstructions('');
        fetchReportsQueue();
        fetchStats();
      }
    } catch (err) {
      console.error('Failed to assign work order:', err);
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <AdminLayout
      currentSection={currentSection}
      onSelectSection={setCurrentSection}
      searchQuery={searchTerm}
      onSearchQueryChange={(q) => {
        setSearchTerm(q);
        setCurrentPage(1);
      }}
    >
      {/* 1. Overview */}
      {currentSection === 'overview' && (
        <AdminOverviewTab
          stats={comprehensiveStats}
          isLoading={isLoadingStats}
          onNavigateSection={(sec) => setCurrentSection(sec)}
        />
      )}

      {/* 2. Complaints Queue */}
      {currentSection === 'complaints' && (
        <AdminComplaintsTab
          reports={reports}
          isLoading={isLoadingReports}
          totalCount={totalCount}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          filterStatus={filterStatus}
          onStatusFilterChange={setFilterStatus}
          filterCategory={filterCategory}
          onCategoryFilterChange={setFilterCategory}
          onInspectReport={(r) => setInspectModalReport(r)}
          onAssignTechnician={(r) => setAssignModalReport(r)}
          onUpdateStatus={(r) => {
            setStatusModalReport(r);
            setNextStatus(r.status);
          }}
        />
      )}

      {/* 3. AI Verification */}
      {currentSection === 'ai-verification' && (
        <AdminAiVerificationTab
          reports={reports}
          onApproveReport={(r) => {
            setStatusModalReport(r);
            setNextStatus(ReportStatus.VERIFIED);
            setStatusRemarks('Approved by municipal administrator following AI authenticity check.');
          }}
          onRejectReport={(r) => {
            setStatusModalReport(r);
            setNextStatus(ReportStatus.REJECTED);
            setStatusRemarks('Complaint rejected: Insufficient evidence or false positive.');
          }}
          onMarkDuplicate={(r) => {
            setStatusModalReport(r);
            setNextStatus(ReportStatus.DUPLICATE);
            setStatusRemarks('Marked as duplicate of existing registered issue.');
          }}
          onRequestMoreInfo={(r) => {
            setStatusModalReport(r);
            setNextStatus(ReportStatus.NEEDS_MORE_INFORMATION);
            setStatusRemarks('Additional clear photograph requested to confirm fault visibility.');
          }}
          onAiUpdated={() => {
            fetchStats();
            fetchReportsQueue();
          }}
        />
      )}

      {/* 4. Citywide Map */}
      {currentSection === 'map' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-800">Citywide Streetlight Status Map</h2>
              <p className="text-xs text-slate-500">Pilot streetlight survey assets with linked resident fault markers (synthetic baseline)</p>
            </div>
            <button
              onClick={() => {
                fetchMapReports();
                fetchStats();
              }}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
            >
              Refresh Map State
            </button>
          </div>
          <MaccheMap
            reports={mapReports}
            onSelectReport={(r) => setInspectModalReport(r)}
            height="600px"
          />
        </div>
      )}

      {/* 5. Streetlight Inventory */}
      {currentSection === 'streetlights' && <AdminStreetlightsTab />}

      {/* 6. Maintenance Management */}
      {currentSection === 'maintenance' && (
        <AdminMaintenanceTab
          onWorkOrderReviewed={() => {
            fetchStats();
            fetchReportsQueue();
          }}
        />
      )}

      {/* 7. Resident Management */}
      {currentSection === 'residents' && <AdminResidentsTab />}

      {/* 8. Analytics and Reports */}
      {currentSection === 'analytics' && <AdminAnalyticsTab stats={comprehensiveStats} />}

      {/* 9. Audit Logs */}
      {currentSection === 'audit-logs' && <AdminAuditLogsTab />}

      {/* 10. Settings Placeholder */}
      {currentSection === 'settings' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs max-w-xl space-y-4">
          <h2 className="text-base font-bold text-slate-800">Study-Area Boundary &amp; AI Configuration</h2>
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
            <strong>Geographic Boundary Policy:</strong> The Belagavi study area is configured via an approximate geographic bounding box for academic demonstration and monitoring only (not an official municipal GIS boundary), with manual verification fallback.
          </div>
          <div className="space-y-2 text-xs text-slate-600">
            <p><strong>Primary Study Locality:</strong> Macche (Belagavi)</p>
            <p><strong>Covered Study Localities:</strong> Macche, Tilakwadi, Shahapur, Camp, Vadgaon, Khasbag, Belagavi Central</p>
            <p><strong>AI Pipeline Architecture:</strong> Local ONNX Evidence Analysis (MobileNetV3-Small &amp; SSDLite320) + Multi-Factor Risk Heuristic (human admin review required; test mode uses mock baseline)</p>
          </div>
        </div>
      )}

      {/* Inspect Modal */}
      {inspectModalReport && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Complaint Details • {inspectModalReport.reportCode}</h3>
              <button onClick={() => setInspectModalReport(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {inspectModalReport.imageUrl && (
              <div className="h-56 bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
                <img src={inspectModalReport.imageUrl} alt="Evidence" className="w-full h-full object-cover" />
              </div>
            )}

            <div className="space-y-2 text-xs">
              <p><strong>Category:</strong> {inspectModalReport.category}</p>
              <p><strong>Locality:</strong> {inspectModalReport.wardVillage || 'Belagavi City'}</p>
              <p><strong>Address Landmark:</strong> {inspectModalReport.addressText || 'N/A'}</p>
              <p><strong>Description:</strong> {inspectModalReport.description}</p>
              <p><strong>Status:</strong> {inspectModalReport.status}</p>
              <p><strong>Reported At:</strong> {new Date(inspectModalReport.createdAt).toLocaleString()}</p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setInspectModalReport(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Technician Modal */}
      {assignModalReport && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Assign Maintenance Crew</h3>
              <button onClick={() => setAssignModalReport(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAssignWorkOrderSubmit} className="space-y-3">
              <p className="text-xs text-slate-600">
                Issue Work Order for <strong>{assignModalReport.reportCode}</strong> ({assignModalReport.category})
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Select Technician *</label>
                <select
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                >
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.assignedZone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Instructions for Lineman</label>
                <textarea
                  rows={3}
                  value={assignInstructions}
                  onChange={(e) => setAssignInstructions(e.target.value)}
                  placeholder="e.g. Inspect luminaire ballast and repair wiring at Deshmukh Road..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalReport(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isAssigning ? 'Assigning...' : 'Confirm Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status Update Modal */}
      {statusModalReport && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Update Complaint Status</h3>
              <button onClick={() => setStatusModalReport(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateStatusSubmit} className="space-y-3">
              <p className="text-xs text-slate-600">
                Complaint: <strong>{statusModalReport.reportCode}</strong>
              </p>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">New Status *</label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                >
                  <option value={ReportStatus.PENDING_VERIFICATION}>Pending Verification</option>
                  <option value={ReportStatus.VERIFIED}>Verified</option>
                  <option value={ReportStatus.IN_PROGRESS}>In Progress</option>
                  <option value={ReportStatus.RESOLVED}>Resolved</option>
                  <option value={ReportStatus.REJECTED}>Rejected</option>
                  <option value={ReportStatus.DUPLICATE}>Duplicate</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Mandatory Remarks / Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                  placeholder="Enter detailed reason for the status change..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStatusModalReport(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStatus || !statusRemarks.trim()}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isUpdatingStatus ? 'Updating...' : 'Save Status Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
