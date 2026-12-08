import React, { useEffect, useState } from 'react';
import {
  Bot,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Copy,
  Camera,
  Eye,
  RefreshCw,
  AlertTriangle,
  X,
  MessageSquarePlus,
  Layers,
} from 'lucide-react';
import {
  Report,
  ReportStatus,
  FAULT_CATEGORY_LABELS,
  AiAnalysis,
  AiJobRecord,
  AiReviewState,
  AiFeedbackCategory,
  FaultCategory,
} from '@streetlight-care/shared';

interface AdminAiVerificationTabProps {
  reports: Report[];
  onApproveReport: (report: Report) => void;
  onRejectReport: (report: Report) => void;
  onMarkDuplicate: (report: Report) => void;
  onRequestMoreInfo?: (report: Report) => void;
  onAiUpdated?: () => void;
}

interface AiInspectState {
  report: Report;
  analysis: AiAnalysis | null;
  job: AiJobRecord | null;
}

export const AdminAiVerificationTab: React.FC<AdminAiVerificationTabProps> = ({
  reports,
  onApproveReport,
  onRejectReport,
  onMarkDuplicate,
  onRequestMoreInfo,
  onAiUpdated,
}) => {
  const [analysesByReport, setAnalysesByReport] = useState<Record<string, { analysis: AiAnalysis | null; job: AiJobRecord | null }>>({});
  const [aiStatusBanner, setAiStatusBanner] = useState<{
    providerMode: string;
    visionModel: string;
    reachable: boolean;
    status: string;
  } | null>(null);
  const [inspectModal, setInspectModal] = useState<AiInspectState | null>(null);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin AI Feedback / Override State
  const [feedbackCat, setFeedbackCat] = useState<AiFeedbackCategory>(AiFeedbackCategory.CORRECT_PREDICTION);
  const [correctedCat, setCorrectedCat] = useState<string>('');
  const [reviewRemarks, setReviewRemarks] = useState('');

  const triageQueue = reports.filter(
    (r) =>
      r.status === ReportStatus.SUBMITTED ||
      r.status === ReportStatus.AI_REVIEW ||
      r.status === ReportStatus.PENDING_VERIFICATION
  );

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/v1/admin/ai/status', { credentials: 'include' });
        const json = await res.json();
        if (json.success && json.data) {
          setAiStatusBanner({
            providerMode: json.data.providerMode,
            visionModel: json.data.visionModel,
            reachable: Boolean(json.data.localAiService?.reachable),
            status: String(json.data.localAiService?.status || 'UNKNOWN'),
          });
        }
      } catch {
        // Ignore banner fetch error
      }
    };
    fetchStatus();
  }, []);

  useEffect(() => {
    if (triageQueue.length === 0) return;
    let cancelled = false;
    const loadAnalyses = async () => {
      const entries = await Promise.all(
        triageQueue.slice(0, 12).map(async (r) => {
          try {
            const res = await fetch(`/api/v1/admin/reports/${r.id}/ai-analysis`, { credentials: 'include' });
            const json = await res.json();
            if (json.success) {
              return [r.id, { analysis: json.data.analysis || null, job: json.data.job || null }] as const;
            }
          } catch {
            // fallback
          }
          return [r.id, { analysis: null, job: null }] as const;
        })
      );
      if (!cancelled) {
        setAnalysesByReport((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      }
    };
    loadAnalyses();
    return () => {
      cancelled = true;
    };
  }, [reports.length]);

  const openInspectModal = async (report: Report) => {
    setActionMsg(null);
    const cached = analysesByReport[report.id] || { analysis: null, job: null };
    setInspectModal({ report, analysis: cached.analysis, job: cached.job });
    setFeedbackCat((cached.analysis?.feedbackCategory as AiFeedbackCategory) || AiFeedbackCategory.CORRECT_PREDICTION);
    setCorrectedCat(cached.analysis?.correctedFaultCategory || '');
    setReviewRemarks(cached.analysis?.reviewRemarks || '');
    try {
      const res = await fetch(`/api/v1/admin/reports/${report.id}/ai-analysis`, { credentials: 'include' });
      const json = await res.json();
      if (json.success) {
        const nextState = { analysis: json.data.analysis || null, job: json.data.job || null };
        setAnalysesByReport((prev) => ({ ...prev, [report.id]: nextState }));
        setInspectModal({ report, ...nextState });
      }
    } catch {
      // Keep cached
    }
  };

  const handleRetryAnalysis = async (reportId: string) => {
    setIsBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/reports/${reportId}/ai-analysis/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ force: true }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActionMsg({ type: 'ok', text: 'AI analysis re-queued; refreshing assessment...' });
        setTimeout(async () => {
          const check = await fetch(`/api/v1/admin/reports/${reportId}/ai-analysis`, { credentials: 'include' });
          const cJson = await check.json();
          if (cJson.success && inspectModal) {
            setAnalysesByReport((prev) => ({
              ...prev,
              [reportId]: { analysis: cJson.data.analysis || null, job: cJson.data.job || null },
            }));
            setInspectModal({
              report: inspectModal.report,
              analysis: cJson.data.analysis || null,
              job: cJson.data.job || null,
            });
          }
          onAiUpdated?.();
        }, 900);
      } else {
        setActionMsg({ type: 'err', text: json.error?.message || 'Failed to retry AI job.' });
      }
    } catch {
      setActionMsg({ type: 'err', text: 'Network error while retrying AI analysis.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveAiFeedback = async (reviewState: AiReviewState) => {
    if (!inspectModal) return;
    if (reviewRemarks.trim().length < 3) {
      setActionMsg({ type: 'err', text: 'Enter at least 3 characters in remarks before saving AI review.' });
      return;
    }
    setIsBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/reports/${inspectModal.report.id}/ai-analysis/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          reviewState,
          remarks: reviewRemarks.trim(),
          feedbackCategory: feedbackCat,
          correctedCategory: correctedCat || undefined,
          overridePrediction: Boolean(correctedCat),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAnalysesByReport((prev) => ({
          ...prev,
          [inspectModal.report.id]: { analysis: json.data.analysis, job: inspectModal.job },
        }));
        setInspectModal({ ...inspectModal, analysis: json.data.analysis });
        setActionMsg({ type: 'ok', text: `Saved AI feedback (${feedbackCat}) cleanly.` });
        onAiUpdated?.();
      } else {
        setActionMsg({ type: 'err', text: json.error?.message || 'Failed to save feedback.' });
      }
    } catch {
      setActionMsg({ type: 'err', text: 'Network error while saving feedback.' });
    } finally {
      setIsBusy(false);
    }
  };

  const renderBadge = (analysis: AiAnalysis | null, job: AiJobRecord | null) => {
    if (!analysis) {
      return (
        <span style={{ fontWeight: 600, color: '#fcd34d' }}>
          {job?.status || 'PENDING'} (Queue)
        </span>
      );
    }
    if (analysis.analysisStatus === 'UNAVAILABLE' || analysis.assessmentOutcome === 'ANALYSIS_UNAVAILABLE') {
      return <span style={{ fontWeight: 600, color: '#fda4af' }}>AI Offline (Manual)</span>;
    }
    if (analysis.isMockBaseline) {
      return <span style={{ fontWeight: 600, color: '#cbd5e1' }}>Mock Baseline ({analysis.authenticityRisk})</span>;
    }
    const scorePct = Math.round((analysis.faultConfidence || 0) * 100);
    return (
      <span style={{ fontWeight: 600, color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <ShieldCheck size={12} /> {analysis.predictedClass || analysis.faultCategory || 'ANALYZED'} ({scorePct}%)
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="phase6-ai-header-card">
        <Bot className="text-sky-600 mt-0.5 shrink-0" size={20} style={{ color: '#38bdf8', flexShrink: 0 }} />
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, flex: 1 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
            <p style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              AI-Assisted Image Authenticity & Fault Triage Queue
            </p>
            {aiStatusBanner && (
              <span
                id="admin-ai-engine-status-pill"
                style={{
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  border: '1px solid',
                  background:
                    aiStatusBanner.providerMode === 'REAL_LOCAL' && aiStatusBanner.reachable
                      ? 'rgba(16,185,129,0.16)'
                      : aiStatusBanner.providerMode === 'REAL_LOCAL'
                      ? 'rgba(245,158,11,0.16)'
                      : 'rgba(148,163,184,0.16)',
                  color:
                    aiStatusBanner.providerMode === 'REAL_LOCAL' && aiStatusBanner.reachable
                      ? '#6ee7b7'
                      : aiStatusBanner.providerMode === 'REAL_LOCAL'
                      ? '#fcd34d'
                      : '#cbd5e1',
                  borderColor:
                    aiStatusBanner.providerMode === 'REAL_LOCAL' && aiStatusBanner.reachable
                      ? 'rgba(16,185,129,0.4)'
                      : 'rgba(148,163,184,0.3)',
                }}
              >
                Mode: {aiStatusBanner.providerMode} • {aiStatusBanner.reachable ? 'Local ONNX Ready' : aiStatusBanner.status}
              </span>
            )}
          </div>
          <p>
            Performs OpenCV image quality inspection, local ONNX Runtime object detection & scene classification, SHA-256 + perceptual duplicate checks, and GPS geofencing.
            <strong style={{ color: 'var(--text-primary)' }}> Decision Support Only:</strong> The human municipal administrator remains the sole authority to verify or reject complaints.
          </p>
        </div>
      </div>

      {triageQueue.length === 0 ? (
        <div className="wo-detail-panel" style={{ textAlign: 'center', padding: 36 }}>
          <ShieldCheck size={36} style={{ color: '#10b981', margin: '0 auto 8px' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Triage Queue Clear</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            All submitted citizen complaints have been verified, approved, or scheduled for maintenance.
          </p>
        </div>
      ) : (
        <div className="phase6-ai-triage-grid">
          {triageQueue.map((report) => {
            const isHazard = report.category === 'EXPOSED_WIRING' || report.category === 'POLE_DAMAGE';
            const catLabel =
              typeof FAULT_CATEGORY_LABELS[report.category] === 'string'
                ? FAULT_CATEGORY_LABELS[report.category]
                : (FAULT_CATEGORY_LABELS[report.category] as any)?.title || report.category;
            const entry = analysesByReport[report.id] || { analysis: null, job: null };

            return (
              <div
                key={report.id}
                data-report-code={report.reportCode}
                className="phase6-ai-card"
              >
                <div>
                  <div style={{ height: 176, background: '#090d16', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    {report.imageUrl ? (
                      <img src={report.imageUrl} alt="Fault Evidence" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: 'var(--text-muted)', gap: 4 }}>
                        <Camera size={28} />
                        <span style={{ fontSize: '0.72rem' }}>Photographic Evidence Secure</span>
                      </div>
                    )}
                    <span
                      style={{
                        position: 'absolute',
                        top: 10,
                        left: 10,
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 9999,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        background: isHazard ? 'rgba(244,63,94,0.92)' : 'rgba(15,23,42,0.88)',
                        color: isHazard ? '#ffffff' : '#7dd3fc',
                      }}
                    >
                      {isHazard ? 'CRITICAL HAZARD' : 'ROUTINE FAULT'}
                    </span>
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        right: 10,
                        background: 'rgba(2,6,23,0.82)',
                        color: '#f8fafc',
                        fontSize: '0.68rem',
                        fontFamily: 'monospace',
                        padding: '2px 8px',
                        borderRadius: 6,
                      }}
                    >
                      {report.reportCode}
                    </span>
                  </div>

                  <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <h4 style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>{catLabel}</h4>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          background: 'rgba(255,255,255,0.06)',
                          padding: '2px 8px',
                          borderRadius: 6,
                          flexShrink: 0,
                        }}
                      >
                        {report.wardVillage || 'Belagavi'}
                      </span>
                    </div>

                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {report.description || 'No citizen description provided.'}
                    </p>

                    <div
                      style={{
                        paddingTop: 10,
                        borderTop: '1px solid var(--border-color)',
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 8,
                        fontSize: '0.72rem',
                      }}
                    >
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block' }}>AI Assessment:</span>
                        {renderBadge(entry.analysis, entry.job)}
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-muted)', display: 'block' }}>Linked Asset:</span>
                        <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {report.streetlightPoleNumber || 'Nearby Pole'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openInspectModal(report)}
                      className="btn-secondary"
                      style={{ width: '100%', justifyContent: 'center', fontSize: '0.76rem', padding: '7px 10px' }}
                    >
                      <Eye size={13} /> Inspect AI Findings & Boxes
                    </button>
                  </div>
                </div>

                <div style={{ padding: 10, borderTop: '1px solid var(--border-color)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: '0.75rem' }}>
                  <button
                    onClick={() => onApproveReport(report)}
                    className="btn-primary"
                    style={{ justifyContent: 'center', padding: '6px 8px', fontSize: '0.74rem', background: '#059669' }}
                  >
                    <CheckCircle2 size={13} /> Approve
                  </button>
                  <button
                    onClick={() => onMarkDuplicate(report)}
                    className="btn-secondary"
                    style={{ justifyContent: 'center', padding: '6px 8px', fontSize: '0.74rem' }}
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                  <button
                    onClick={() => onRejectReport(report)}
                    className="btn-secondary"
                    style={{ justifyContent: 'center', padding: '6px 8px', fontSize: '0.74rem', borderColor: 'rgba(244,63,94,0.4)', color: '#fda4af' }}
                  >
                    <XCircle size={13} /> Reject
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed AI Inspection, Bounding-Box Overlay & Feedback Modal */}
      {inspectModal && (
        <div className="phase5-modal-overlay" id="admin-ai-inspect-modal">
          <div
            className="phase5-modal-card"
            style={{
              maxWidth: '860px',
              background: '#0f172a',
              color: '#f1f5f9',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                  AI Verification & Evidence Inspector • {inspectModal.report.reportCode}
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Reported Fault: <strong>{inspectModal.report.category}</strong> •{' '}
                  {inspectModal.analysis
                    ? `Model ${inspectModal.analysis.modelName || inspectModal.analysis.visualFindings?.model} (${inspectModal.analysis.modelVersion || 'v1'}) • ${inspectModal.analysis.processingDurationMs ?? '—'}ms`
                    : `Queue Status: ${inspectModal.job?.status || 'PENDING'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectModal(null)}
                className="btn-secondary"
                style={{ padding: '6px 10px' }}
              >
                <X size={16} />
              </button>
            </div>

            {actionMsg && (
              <div
                id="admin-ai-feedback-banner"
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  marginBottom: 12,
                  fontSize: '0.8rem',
                  color: actionMsg.type === 'ok' ? '#6ee7b7' : '#fda4af',
                  background: actionMsg.type === 'ok' ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.16)',
                  border: `1px solid ${actionMsg.type === 'ok' ? '#10b981' : '#f43f5e'}`,
                }}
              >
                {actionMsg.text}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1fr) 1.3fr', gap: 16 }}>
              {/* Original Image with Separate Bounding-Box Overlay */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Original Evidence</span>
                  <button
                    type="button"
                    onClick={() => setShowBoundingBoxes((v) => !v)}
                    className="btn-secondary"
                    style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                  >
                    <Layers size={12} /> {showBoundingBoxes ? 'Hide Boxes' : 'Show Boxes'}
                  </button>
                </div>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '1px solid var(--border-color)',
                    background: '#090d16',
                  }}
                >
                  {inspectModal.report.imageUrl ? (
                    <img
                      src={inspectModal.report.imageUrl}
                      alt="Submitted Evidence"
                      style={{ width: '100%', display: 'block', maxHeight: 320, objectFit: 'contain' }}
                    />
                  ) : (
                    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>No preview URL</div>
                  )}

                  {showBoundingBoxes &&
                    (inspectModal.analysis?.detectedObjects || []).map((box, i) => (
                      <div
                        key={i}
                        title={`${box.className} (${(box.score * 100).toFixed(1)}%)`}
                        style={{
                          position: 'absolute',
                          left: `${box.bbox.x * 100}%`,
                          top: `${box.bbox.y * 100}%`,
                          width: `${box.bbox.width * 100}%`,
                          height: `${box.bbox.height * 100}%`,
                          border: '2px solid #38bdf8',
                          background: 'rgba(56,189,248,0.12)',
                          pointerEvents: 'none',
                        }}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            top: -18,
                            left: 0,
                            background: '#0ea5e9',
                            color: '#fff',
                            fontSize: '10px',
                            padding: '1px 5px',
                            borderRadius: 4,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {box.className} {(box.score * 100).toFixed(0)}%
                        </span>
                      </div>
                    ))}
                </div>

                {/* Quality Metrics Summary */}
                {inspectModal.analysis?.qualityMetrics && (
                  <div className="recent-report-row" style={{ marginTop: 10, fontSize: '0.76rem' }}>
                    <strong>Image Quality Metrics:</strong>
                    <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                      Resolution: {(inspectModal.analysis.qualityMetrics as any).widthPx}x
                      {(inspectModal.analysis.qualityMetrics as any).heightPx}px • Blur:{' '}
                      {(inspectModal.analysis.qualityMetrics as any).blurLevel} (
                      {(inspectModal.analysis.qualityMetrics as any).blurScore}) • Brightness:{' '}
                      {(inspectModal.analysis.qualityMetrics as any).brightnessLevel}
                    </div>
                  </div>
                )}
              </div>

              {/* Structured Assessment, Duplicates & Human Feedback */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.8rem' }}>
                <div className="recent-report-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <span>
                      <strong>AI Predicted Class:</strong>{' '}
                      {inspectModal.analysis?.predictedClass || inspectModal.analysis?.faultCategory || 'PENDING'}
                    </span>
                    <span>
                      <strong>Raw Model Score:</strong>{' '}
                      {typeof inspectModal.analysis?.faultConfidence === 'number'
                        ? `${(inspectModal.analysis.faultConfidence * 100).toFixed(1)}%`
                        : 'N/A'}
                    </span>
                  </div>
                  <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                    <strong>Outcome:</strong> {inspectModal.analysis?.assessmentOutcome || 'PENDING'} •{' '}
                    <strong>Recommended:</strong> {inspectModal.analysis?.recommendedAction || 'MANUAL_VERIFICATION'}
                  </div>
                  {inspectModal.analysis?.isMockBaseline && (
                    <div style={{ marginTop: 6, color: '#fbbf24', fontSize: '0.74rem' }}>
                      Note: Record generated by MOCK baseline provider (`is_mock_baseline = true`).
                    </div>
                  )}
                </div>

                {/* Duplicate & GPS Findings */}
                <div className="recent-report-row">
                  <strong>Duplicate & Authenticity Signals:</strong>
                  <div style={{ marginTop: 4, color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                    Exact SHA-256 Match:{' '}
                    {inspectModal.analysis?.duplicateFindings?.exactMatchFound
                      ? `YES (#${inspectModal.analysis.duplicateFindings.exactMatchReportCode})`
                      : 'NO'}{' '}
                    • Perceptual Matches: {inspectModal.analysis?.duplicateFindings?.perceptualMatches?.length || 0}
                    {inspectModal.analysis?.duplicateFindings?.matchingAssetPoleNumber && (
                      <span>
                        {' '}
                        • Pole {inspectModal.analysis.duplicateFindings.matchingAssetPoleNumber} (
                        {inspectModal.analysis.duplicateFindings.sameAssetActiveCount || 0} active)
                      </span>
                    )}
                  </div>
                </div>

                {/* Limitations & Uncertainty */}
                {inspectModal.analysis?.uncertaintyReasons && inspectModal.analysis.uncertaintyReasons.length > 0 && (
                  <div className="recent-report-row" style={{ borderColor: 'rgba(245,158,11,0.4)' }}>
                    <strong style={{ color: '#fbbf24' }}>
                      <AlertTriangle size={12} style={{ display: 'inline', marginRight: 4 }} />
                      Uncertainty & Limitations:
                    </strong>
                    <ul style={{ margin: '4px 0 0 16px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {inspectModal.analysis.uncertaintyReasons.map((u, idx) => (
                        <li key={idx}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Admin Feedback / Override Form */}
                <div className="recent-report-row" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <strong>Administrator AI Review & Override Feedback</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <select
                      id="ai-feedback-category"
                      className="phase5-input"
                      value={feedbackCat}
                      onChange={(e) => setFeedbackCat(e.target.value as AiFeedbackCategory)}
                    >
                      <option value={AiFeedbackCategory.CORRECT_PREDICTION}>Correct AI Prediction</option>
                      <option value={AiFeedbackCategory.INCORRECT_CATEGORY}>Incorrect Fault Category</option>
                      <option value={AiFeedbackCategory.MISSED_VISIBLE_FAULT}>Missed Visible Fault</option>
                      <option value={AiFeedbackCategory.FALSE_DUPLICATE_MATCH}>False Duplicate Match</option>
                      <option value={AiFeedbackCategory.INSUFFICIENT_EVIDENCE}>Insufficient Evidence</option>
                      <option value={AiFeedbackCategory.INCORRECT_OBJECT_DETECTION}>Incorrect Object Detection</option>
                      <option value={AiFeedbackCategory.INCORRECT_PREDICTION}>Incorrect AI Prediction</option>
                    </select>

                    <select
                      id="ai-override-category"
                      className="phase5-input"
                      value={correctedCat}
                      onChange={(e) => setCorrectedCat(e.target.value)}
                    >
                      <option value="">No Category Override</option>
                      {Object.values(FaultCategory).map((fc) => (
                        <option key={fc} value={fc}>
                          Override → {fc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <textarea
                    id="ai-review-remarks-input"
                    rows={2}
                    className="phase5-textarea"
                    placeholder="Record why AI output matched or needed manual correction..."
                    value={reviewRemarks}
                    onChange={(e) => setReviewRemarks(e.target.value)}
                  />

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      id="btn-save-ai-feedback"
                      type="button"
                      disabled={isBusy || !inspectModal.analysis}
                      onClick={() => handleSaveAiFeedback(AiReviewState.CONFIRMED)}
                      className="btn-primary"
                      style={{ fontSize: '0.76rem', padding: '6px 12px' }}
                    >
                      Save AI Review Feedback
                    </button>
                    <button
                      id="btn-retry-ai-analysis"
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRetryAnalysis(inspectModal.report.id)}
                      className="btn-secondary"
                      style={{ fontSize: '0.76rem', padding: '6px 12px' }}
                    >
                      <RefreshCw size={12} /> Retry AI Analysis
                    </button>
                    {onRequestMoreInfo && (
                      <button
                        type="button"
                        onClick={() => {
                          const rep = inspectModal.report;
                          setInspectModal(null);
                          onRequestMoreInfo(rep);
                        }}
                        className="btn-secondary"
                        style={{ fontSize: '0.76rem', padding: '6px 12px' }}
                      >
                        <MessageSquarePlus size={12} /> Request More Info
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
