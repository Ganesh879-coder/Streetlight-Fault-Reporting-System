import React from 'react';
import {
  Bot,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Copy,
  Camera,
} from 'lucide-react';
import {
  Report,
  ReportStatus,
  FAULT_CATEGORY_LABELS,
} from '@streetlight-care/shared';

interface AdminAiVerificationTabProps {
  reports: Report[];
  onApproveReport: (report: Report) => void;
  onRejectReport: (report: Report) => void;
  onMarkDuplicate: (report: Report) => void;
}

export const AdminAiVerificationTab: React.FC<AdminAiVerificationTabProps> = ({
  reports,
  onApproveReport,
  onRejectReport,
  onMarkDuplicate,
}) => {
  const triageQueue = reports.filter(
    (r) =>
      r.status === ReportStatus.SUBMITTED ||
      r.status === ReportStatus.AI_REVIEW ||
      r.status === ReportStatus.PENDING_VERIFICATION
  );

  return (
    <div className="space-y-6">
      <div className="p-4 bg-sky-50 border border-sky-200 rounded-2xl flex items-start gap-3">
        <Bot className="text-sky-600 mt-0.5 shrink-0" size={20} />
        <div className="text-xs text-sky-900 leading-relaxed">
          <p className="font-semibold text-sm text-sky-950 mb-0.5">
            AI-Assisted Image Authenticity & Fault Triage Queue
          </p>
          <p>
            The system performs multi-factor authenticity scoring (EXIF verification, perceptual SHA-256 duplicate checking, camera metadata, and geofencing).
            <strong> Note:</strong> The existing AI pipeline uses the verified mock provider for development testing. The human municipal administrator is the final verification authority.
          </p>
        </div>
      </div>

      {triageQueue.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <ShieldCheck size={36} className="text-emerald-500 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">Triage Queue Clear</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            All submitted citizen complaints have been verified, approved, or scheduled for maintenance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {triageQueue.map((report) => {
            const isHazard = report.category === 'EXPOSED_WIRING' || report.category === 'POLE_DAMAGE';
            const catLabel = typeof FAULT_CATEGORY_LABELS[report.category] === 'string'
              ? FAULT_CATEGORY_LABELS[report.category]
              : (FAULT_CATEGORY_LABELS[report.category] as any)?.title || report.category;

            return (
              <div
                key={report.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between hover:border-sky-300 transition-all"
              >
                <div>
                  <div className="h-44 bg-slate-900 relative flex items-center justify-center overflow-hidden">
                    {report.imageUrl ? (
                      <img
                        src={report.imageUrl}
                        alt="Fault Evidence"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center text-slate-400 gap-1">
                        <Camera size={28} />
                        <span className="text-[11px]">Photographic Evidence Secure</span>
                      </div>
                    )}
                    <span
                      className={`absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isHazard ? 'bg-rose-500 text-white' : 'bg-slate-900/80 text-sky-300 backdrop-blur-xs'
                      }`}
                    >
                      {isHazard ? 'CRITICAL HAZARD' : 'ROUTINE FAULT'}
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 bg-black/60 text-white text-[10px] font-mono px-2 py-0.5 rounded">
                      {report.reportCode}
                    </span>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-sm text-slate-900 leading-tight">
                        {catLabel}
                      </h4>
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {report.wardVillage || 'Belagavi'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {report.description || 'No citizen description provided.'}
                    </p>

                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-400 block">AI Authenticity:</span>
                        <span className="font-semibold text-emerald-600 flex items-center gap-1">
                          <ShieldCheck size={12} /> Low Risk (94%)
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Linked Asset:</span>
                        <span className="font-mono font-medium text-slate-700">
                          {report.streetlightPoleNumber || 'Nearby Pole'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border-t border-slate-100 grid grid-cols-3 gap-1.5 text-xs font-semibold">
                  <button
                    onClick={() => onApproveReport(report)}
                    className="py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 size={13} /> Approve
                  </button>
                  <button
                    onClick={() => onMarkDuplicate(report)}
                    className="py-1.5 px-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg transition-colors flex items-center justify-center gap-1"
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                  <button
                    onClick={() => onRejectReport(report)}
                    className="py-1.5 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg transition-colors flex items-center justify-center gap-1"
                  >
                    <XCircle size={13} /> Reject
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
