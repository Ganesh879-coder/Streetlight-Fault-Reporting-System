import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Bot,
  Download,
} from 'lucide-react';
import { AdminComprehensiveStats, AiAnalyticsSummary } from '@streetlight-care/shared';

interface AdminAnalyticsTabProps {
  stats: AdminComprehensiveStats | null;
}

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({ stats }) => {
  const [aiStats, setAiStats] = useState<AiAnalyticsSummary | null>(null);
  const [isExportingAi, setIsExportingAi] = useState(false);

  useEffect(() => {
    const fetchAiStats = async () => {
      try {
        const res = await fetch('/api/v1/admin/ai/analytics', { credentials: 'include' });
        const json = await res.json();
        if (json.success && json.data?.analytics) {
          setAiStats(json.data.analytics);
        }
      } catch {
        // Non-blocking fallback
      }
    };
    fetchAiStats();
  }, []);

  const handleExportDeidentifiedAiDataset = async () => {
    setIsExportingAi(true);
    try {
      const res = await fetch('/api/v1/admin/ai/feedback-export', { credentials: 'include' });
      const json = await res.json();
      if (json.success && json.data) {
        const blob = new Blob([JSON.stringify(json.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute(
          'download',
          `Streetlight_Care_Deidentified_AI_Feedback_${new Date().toISOString().substring(0, 10)}.json`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } finally {
      setIsExportingAi(false);
    }
  };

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
            Database-backed operational intelligence, ward performance, AI telemetry, and exportable reports.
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

      {/* Phase 6: Database-Derived AI Analytics Section */}
      <div className="phase6-ai-analytics-card" id="admin-ai-analytics-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 12, borderBottom: '1px solid var(--border-color)' }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bot size={17} style={{ color: '#38bdf8' }} />
              AI Pipeline Telemetry & Human Agreement Metrics
            </h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 3 }}>
              Derived exclusively from PostgreSQL `ai_analysis`, `ai_jobs`, and `ai_feedback_history`. Administrator agreement is distinct from independent held-out dataset accuracy.
            </p>
          </div>
          <button
            id="btn-export-ai-feedback"
            type="button"
            disabled={isExportingAi}
            onClick={handleExportDeidentifiedAiDataset}
            className="btn-secondary"
            style={{ fontSize: '0.76rem', padding: '7px 12px', flexShrink: 0 }}
          >
            <Download size={13} /> {isExportingAi ? 'Exporting...' : 'Export De-identified AI Feedback (JSON)'}
          </button>
        </div>

        <div className="phase6-ai-kpi-grid">
          <div className="tech-stat-tile">
            <span className="tech-stat-label" style={{ display: 'block' }}>Total Analyses</span>
            <strong className="tech-stat-value">{aiStats?.totalAnalyses ?? 0}</strong>
            <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Real: {aiStats?.realInferenceCount ?? 0} • Mock: {aiStats?.mockBaselineCount ?? 0}
            </span>
          </div>
          <div className="tech-stat-tile">
            <span className="tech-stat-label" style={{ display: 'block' }}>Pending / Failed Jobs</span>
            <strong className="tech-stat-value">
              {aiStats?.pendingJobs ?? 0} / {aiStats?.failedAnalyses ?? 0}
            </strong>
            <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Manual Review Cases: {aiStats?.manualReviewCases ?? 0}
            </span>
          </div>
          <div className="tech-stat-tile">
            <span className="tech-stat-label" style={{ display: 'block' }}>Possible Duplicates</span>
            <strong className="tech-stat-value" style={{ color: '#fbbf24' }}>{aiStats?.possibleDuplicates ?? 0}</strong>
            <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Avg Duration: {aiStats?.avgProcessingDurationMs !== null && aiStats?.avgProcessingDurationMs !== undefined ? `${aiStats.avgProcessingDurationMs} ms` : 'N/A'}
            </span>
          </div>
          <div className="tech-stat-tile">
            <span className="tech-stat-label" style={{ display: 'block' }}>Admin Agreement vs Corrections</span>
            <strong className="tech-stat-value" style={{ color: '#34d399' }}>
              {aiStats?.adminAgreementCount ?? 0} / {aiStats?.adminCorrectionCount ?? 0}
            </strong>
            <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Human agreement (not held-out test accuracy)
            </span>
          </div>
        </div>

        {aiStats && aiStats.modelDistribution.length > 0 && (
          <div className="admin-table-container">
            <table className="admin-reports-table">
              <thead>
                <tr>
                  <th>Model Name</th>
                  <th>Version</th>
                  <th>Type</th>
                  <th>Recorded Analyses</th>
                </tr>
              </thead>
              <tbody>
                {aiStats.modelDistribution.map((m, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{m.modelName}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{m.modelVersion}</td>
                    <td>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: m.isMock ? 'rgba(148,163,184,0.18)' : 'rgba(16,185,129,0.18)',
                          color: m.isMock ? '#cbd5e1' : '#6ee7b7',
                        }}
                      >
                        {m.isMock ? 'MOCK_BASELINE' : 'REAL_LOCAL'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{m.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
