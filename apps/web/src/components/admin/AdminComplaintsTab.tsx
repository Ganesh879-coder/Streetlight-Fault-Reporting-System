import React from 'react';
import {
  Search,
  Download,
  Eye,
  CheckCircle,
  Wrench,
  Flame,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Report,
  ReportStatus,
  REPORT_STATUS_LABELS,
  FAULT_CATEGORY_LABELS,
} from '@streetlight-care/shared';

interface AdminComplaintsTabProps {
  reports: Report[];
  isLoading: boolean;
  totalCount: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  searchTerm: string;
  onSearchChange: (search: string) => void;
  filterStatus: string;
  onStatusFilterChange: (status: string) => void;
  filterCategory: string;
  onCategoryFilterChange: (cat: string) => void;
  onInspectReport: (report: Report) => void;
  onAssignTechnician: (report: Report) => void;
  onUpdateStatus: (report: Report) => void;
}

export const AdminComplaintsTab: React.FC<AdminComplaintsTabProps> = ({
  reports,
  isLoading,
  totalCount,
  currentPage,
  totalPages,
  onPageChange,
  searchTerm,
  onSearchChange,
  filterStatus,
  onStatusFilterChange,
  filterCategory,
  onCategoryFilterChange,
  onInspectReport,
  onAssignTechnician,
  onUpdateStatus,
}) => {
  const handleExportCSV = () => {
    if (!reports.length) return;
    const headers = ['Report Code', 'Category', 'Status', 'Locality', 'Streetlight ID', 'Date Reported', 'Description'];
    const rows = reports.map((r) => [
      r.reportCode,
      r.category,
      r.status,
      `"${r.wardVillage || 'Belagavi'}"`,
      r.streetlightPoleNumber || 'Unassigned',
      r.createdAt,
      `"${(r.description || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Belagavi_Complaints_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      {/* Search, Filters, and Export Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex-1 flex flex-wrap items-center gap-2">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search code, description, street..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:outline-none font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            {Object.entries(REPORT_STATUS_LABELS).map(([k, v]) => {
              const label = typeof v === 'string' ? v : (v as any)?.label || k;
              return (
                <option key={k} value={k}>
                  {label}
                </option>
              );
            })}
          </select>

          {/* Category Filter */}
          <select
            value={filterCategory}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:outline-none font-medium text-slate-700"
          >
            <option value="">All Categories</option>
            {Object.entries(FAULT_CATEGORY_LABELS).map(([k, v]) => {
              const label = typeof v === 'string' ? v : (v as any)?.title || k;
              return (
                <option key={k} value={k}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        {/* Export Button */}
        <button
          onClick={handleExportCSV}
          disabled={!reports.length}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 shrink-0"
        >
          <Download size={14} /> Export CSV
        </button>
      </div>

      {/* Complaints Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Tracking Code</th>
                <th className="py-3 px-4">Category & Hazard</th>
                <th className="py-3 px-4">Streetlight Pole</th>
                <th className="py-3 px-4">Locality / Landmark</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Reported At</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading complaints queue...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center">
                    <p className="text-slate-500 font-medium">No complaints match your filters.</p>
                  </td>
                </tr>
              ) : (
                reports.map((report) => {
                  const isHazard = report.category === 'EXPOSED_WIRING' || report.category === 'POLE_DAMAGE';
                  const catLabel = typeof FAULT_CATEGORY_LABELS[report.category] === 'string'
                    ? FAULT_CATEGORY_LABELS[report.category]
                    : (FAULT_CATEGORY_LABELS[report.category] as any)?.title || report.category;
                  const statLabel = typeof REPORT_STATUS_LABELS[report.status] === 'string'
                    ? REPORT_STATUS_LABELS[report.status]
                    : (REPORT_STATUS_LABELS[report.status] as any)?.label || report.status;

                  return (
                    <tr key={report.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-sky-700">
                        {report.reportCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {isHazard && <Flame size={14} className="text-rose-500 shrink-0" />}
                          <span className={`font-medium ${isHazard ? 'text-rose-700' : 'text-slate-800'}`}>
                            {catLabel}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {report.streetlightPoleNumber || (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <span className="font-medium block">{report.wardVillage || 'Belagavi'}</span>
                        <span className="text-[11px] text-slate-400 truncate max-w-[180px] block">
                          {report.addressText || 'GPS Pinpoint'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase ${
                            report.status === ReportStatus.RESOLVED
                              ? 'bg-emerald-100 text-emerald-800'
                              : report.status === ReportStatus.IN_PROGRESS
                              ? 'bg-sky-100 text-sky-800'
                              : report.status === ReportStatus.REJECTED
                              ? 'bg-slate-100 text-slate-700'
                              : isHazard
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {statLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {new Date(report.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onInspectReport(report)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
                            title="Inspect & Verify"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => onAssignTechnician(report)}
                            className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-medium transition-colors"
                            title="Assign Maintenance Crew"
                          >
                            <Wrench size={14} />
                          </button>
                          <button
                            onClick={() => onUpdateStatus(report)}
                            className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium transition-colors"
                            title="Update Status"
                          >
                            <CheckCircle size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span>
            Total: <strong>{totalCount}</strong> complaints
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-semibold">
              Page {currentPage} of {totalPages || 1}
            </span>
            <button
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="p-1 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
