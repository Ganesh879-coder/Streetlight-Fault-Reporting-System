import React from 'react';
import {
  Users,
  Compass,
  FileText,
  AlertOctagon,
  Flame,
  TrendingUp,
  MapPin,
  Wrench,
} from 'lucide-react';
import { AdminComprehensiveStats } from '@streetlight-care/shared';

interface AdminOverviewTabProps {
  stats: AdminComprehensiveStats | null;
  isLoading: boolean;
  onNavigateSection: (section: any) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  stats,
  isLoading,
  onNavigateSection,
}) => {
  if (isLoading || !stats) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm text-slate-500 font-medium">Aggregating live municipal metrics...</p>
        </div>
      </div>
    );
  }

  const primaryCards = [
    {
      title: 'Total Residents',
      value: stats.totalResidents,
      sub: 'Verified Citizen Profiles',
      icon: Users,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50 border-indigo-100',
      onClick: () => onNavigateSection('residents'),
    },
    {
      title: 'Registered Streetlights',
      value: stats.totalStreetlights,
      sub: 'Pilot Survey Inventory (Synthetic / Unverified)',
      icon: Compass,
      color: 'text-sky-600',
      bg: 'bg-sky-50 border-sky-100',
      onClick: () => onNavigateSection('streetlights'),
    },
    {
      title: 'Total Complaints',
      value: stats.totalReports,
      sub: 'All-Time Civic Reports',
      icon: FileText,
      color: 'text-slate-700',
      bg: 'bg-slate-100 border-slate-200',
      onClick: () => onNavigateSection('complaints'),
    },
    {
      title: 'Critical Electrical Hazards',
      value: stats.criticalHazardsCount,
      sub: 'Exposed Wiring / Damaged Poles',
      icon: Flame,
      color: 'text-rose-600',
      bg: 'bg-rose-50 border-rose-200 ring-2 ring-rose-300 animate-pulse',
      onClick: () => onNavigateSection('complaints'),
    },
  ];

  const operationalCards = [
    {
      label: 'Newly Reported',
      count: stats.statusCounts.newlyReported,
      color: 'text-amber-700',
      bg: 'bg-amber-50',
    },
    {
      label: 'Pending Verification',
      count: stats.statusCounts.pendingVerification,
      color: 'text-yellow-700',
      bg: 'bg-yellow-50',
    },
    {
      label: 'In-Progress Repairs',
      count: stats.statusCounts.inProgressRepairs,
      color: 'text-sky-700',
      bg: 'bg-sky-50',
    },
    {
      label: 'Resolved & Verified',
      count: stats.statusCounts.resolvedComplaints,
      color: 'text-emerald-700',
      bg: 'bg-emerald-50',
    },
    {
      label: 'Rejected Complaints',
      count: stats.statusCounts.rejectedComplaints,
      color: 'text-slate-600',
      bg: 'bg-slate-100',
    },
    {
      label: 'Duplicate Reports',
      count: stats.statusCounts.duplicateComplaints,
      color: 'text-purple-700',
      bg: 'bg-purple-50',
    },
    {
      label: 'Unassigned Maintenance',
      count: stats.unassignedTasksCount,
      color: 'text-orange-700',
      bg: 'bg-orange-50',
    },
    {
      label: 'Avg Resolution Time',
      count: stats.avgResolutionTimeHours ? `${stats.avgResolutionTimeHours} hrs` : 'N/A',
      color: 'text-teal-700',
      bg: 'bg-teal-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="bg-linear-to-r from-slate-900 via-sky-950 to-slate-900 rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-sky-400 bg-sky-900/60 px-3 py-1 rounded-full border border-sky-700">
            Municipal Command & Operations
          </span>
          <h1 className="text-2xl font-bold mt-2">Belagavi City Streetlight Governance</h1>
          <p className="text-slate-300 text-xs md:text-sm mt-1 max-w-2xl">
            Live telemetry, AI authenticity triage, maintenance work orders, and physical streetlight assets across Macche and all municipal wards.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigateSection('ai-verification')}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <AlertOctagon size={15} /> Triage AI Queue
          </button>
          <button
            onClick={() => onNavigateSection('map')}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5"
          >
            <Compass size={15} /> View City Map
          </button>
        </div>
      </div>

      {/* Primary 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              onClick={card.onClick}
              className={`p-5 rounded-2xl border transition-all cursor-pointer hover:shadow-md ${card.bg}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">{card.title}</span>
                <Icon className={card.color} size={20} />
              </div>
              <p className={`text-3xl font-extrabold mt-3 tracking-tight ${card.color}`}>{card.value}</p>
              <p className="text-[11px] text-slate-500 mt-1 font-medium">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* 8 Status Counter Micro-Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {operationalCards.map((item, idx) => (
          <div key={idx} className={`p-3 rounded-xl border border-slate-200/80 ${item.bg} text-center`}>
            <span className="text-[11px] font-semibold text-slate-600 block truncate">{item.label}</span>
            <span className={`text-xl font-bold mt-1 block ${item.color}`}>{item.count}</span>
          </div>
        ))}
      </div>

      {/* Charts & Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">14-Day Civic Activity Trends</h2>
              <p className="text-xs text-slate-500">Daily incoming complaints vs repairs verified</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span> Submitted
              </span>
              <span className="flex items-center gap-1 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Resolved
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end gap-2 pt-6 pb-2 px-2 overflow-x-auto">
            {stats.dailyTrends.map((d, idx) => {
              const maxVal = Math.max(...stats.dailyTrends.map((x) => Math.max(x.submitted, x.resolved, 5)));
              const subHeight = Math.round((d.submitted / maxVal) * 100);
              const resHeight = Math.round((d.resolved / maxVal) * 100);

              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1 min-w-[28px]">
                  <div className="w-full flex items-end justify-center gap-1 h-36">
                    <div
                      style={{ height: `${Math.max(subHeight, 6)}%` }}
                      className="w-2 bg-sky-500 rounded-t"
                      title={`${d.date}: ${d.submitted} submitted`}
                    ></div>
                    <div
                      style={{ height: `${Math.max(resHeight, 6)}%` }}
                      className="w-2 bg-emerald-500 rounded-t"
                      title={`${d.date}: ${d.resolved} resolved`}
                    ></div>
                  </div>
                  <span className="text-[9px] text-slate-400 font-mono rotate-[-45deg] origin-top-left mt-2 block">
                    {d.date.substring(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Fault Category Distribution */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 mb-1">Fault Category Breakdown</h2>
          <p className="text-xs text-slate-500 mb-4">Frequency by reported electrical failure type</p>

          <div className="space-y-3">
            {stats.categoryDistribution.map((cat, i) => {
              const total = stats.totalReports || 1;
              const pct = Math.round((cat.count / total) * 100);
              return (
                <div key={i} className="text-xs">
                  <div className="flex justify-between font-medium text-slate-700 mb-1">
                    <span>{cat.category.replace('_', ' ')}</span>
                    <span className="text-slate-500">{cat.count} ({pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        cat.category === 'EXPOSED_WIRING' || cat.category === 'POLE_DAMAGE'
                          ? 'bg-rose-500'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${Math.max(pct, 4)}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Locality Breakdown & Maintenance Workforce */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Locality-Wise Complaint Density</h2>
              <p className="text-xs text-slate-500">Distribution across Belagavi municipal zones</p>
            </div>
            <MapPin size={16} className="text-slate-400" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-3">Locality / Ward</th>
                  <th className="py-2.5 px-3 text-right">Total Reports</th>
                  <th className="py-2.5 px-3 text-right">Active Issues</th>
                  <th className="py-2.5 px-3 text-right">Resolution Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.localityDistribution.map((loc, i) => {
                  const resolved = loc.count - loc.active;
                  const rate = loc.count > 0 ? Math.round((resolved / loc.count) * 100) : 100;
                  return (
                    <tr key={i} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-medium text-slate-800">{loc.locality}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600">{loc.count}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-amber-600">{loc.active}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-600">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Field Maintenance Performance</h2>
              <p className="text-xs text-slate-500">Lineman crews & active work order fulfillment</p>
            </div>
            <Wrench size={16} className="text-slate-400" />
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[11px] text-slate-500 font-medium">Total Work Orders</span>
              <p className="text-xl font-bold text-slate-800 mt-1">{stats.maintenancePerformance.totalWorkOrders}</p>
            </div>
            <div className="p-3 bg-sky-50 rounded-xl border border-sky-100">
              <span className="text-[11px] text-sky-700 font-medium">Active In-Progress</span>
              <p className="text-xl font-bold text-sky-700 mt-1">{stats.maintenancePerformance.activeWorkOrders}</p>
            </div>
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
              <span className="text-[11px] text-emerald-700 font-medium">Completed Repairs</span>
              <p className="text-xl font-bold text-emerald-700 mt-1">{stats.maintenancePerformance.completedWorkOrders}</p>
            </div>
            <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
              <span className="text-[11px] text-indigo-700 font-medium">Available Technicians</span>
              <p className="text-xl font-bold text-indigo-700 mt-1">{stats.maintenancePerformance.activeTechnicians}</p>
            </div>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl flex items-start gap-3">
            <TrendingUp size={16} className="text-amber-700 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-900 leading-relaxed">
              <strong>Notice:</strong> In accordance with municipal guidelines, electrical hazard work orders (exposed wiring & pole damage) take priority over routine outage ballasts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
