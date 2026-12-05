import React from 'react';
import {
  BarChart3,
  FileSpreadsheet,
} from 'lucide-react';
import { AdminComprehensiveStats } from '@streetlight-care/shared';

interface AdminAnalyticsTabProps {
  stats: AdminComprehensiveStats | null;
}

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({ stats }) => {
  const handleExportFullCSV = () => {
    if (!stats) return;
    const content = [
      'Belagavi City Streetlight Care - Operational Analytics Report',
      `Generated At: ${new Date().toISOString()}`,
      '',
      'Metric,Value',
      `Total Residents,${stats.totalResidents}`,
      `Total Streetlights,${stats.totalStreetlights}`,
      `Total Reports,${stats.totalReports}`,
      `Critical Electrical Hazards,${stats.criticalHazardsCount}`,
      `Newly Reported,${stats.statusCounts.newlyReported}`,
      `Pending Verification,${stats.statusCounts.pendingVerification}`,
      `In Progress Repairs,${stats.statusCounts.inProgressRepairs}`,
      `Resolved Complaints,${stats.statusCounts.resolvedComplaints}`,
      `Awaiting Admin Verification Orders,${stats.maintenancePerformance.awaitingVerificationOrders ?? 0}`,
      `Delayed Work Orders,${stats.maintenancePerformance.delayedOrders ?? 0}`,
      `Avg Resolution Time (Hours),${stats.avgResolutionTimeHours || 'N/A'}`,
      '',
      'Locality Breakdown',
      'Locality,Total Reports,Active Issues',
      ...stats.localityDistribution.map((l) => `"${l.locality}",${l.count},${l.active}`),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Belagavi_City_Streetlight_Analytics_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <BarChart3 size={18} className="text-sky-600" />
            Civic Analytics & Decision Support
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Database-backed operational intelligence, ward performance, and exportable reports.
          </p>
        </div>
        <button
          onClick={handleExportFullCSV}
          className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <FileSpreadsheet size={15} /> Export Complete Analytics (CSV)
        </button>
      </div>

      {/* Grid of Key Aggregates */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Resolution Efficiency</h3>
          <p className="text-3xl font-extrabold text-slate-800 mt-2">
            {stats?.avgResolutionTimeHours ? `${stats.avgResolutionTimeHours} hrs` : 'N/A'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Average time from citizen report to verified resolution</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Hazard Prioritization</h3>
          <p className="text-3xl font-extrabold text-rose-600 mt-2">
            {stats?.criticalHazardsCount || 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">Exposed wires and pole structural damages tracked</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Field Maintenance Workforce</h3>
          <p className="text-3xl font-extrabold text-sky-600 mt-2">
            {stats?.maintenancePerformance.activeTechnicians || 0} Crew Leads
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Review Queue: <strong>{stats?.maintenancePerformance.awaitingVerificationOrders ?? 0}</strong> • Delayed: <strong>{stats?.maintenancePerformance.delayedOrders ?? 0}</strong>
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Synthetic demonstration technicians configured for Belagavi pilot</p>
        </div>
      </div>
    </div>
  );
};
