import React, { useState, useEffect } from 'react';
import {
  AiAnalysis,
  AiJobRecord,
  AiReviewState,
  AiJobStatus,
  StreetlightPresence,
  VisualSeverity,
  FAULT_CATEGORY_LABELS,
} from '@streetlight-care/shared';
import {
  Sparkles,
  Bot,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Eye,
  Send,
  Info,
  Clock,
  Check,
  XCircle,
} from 'lucide-react';

interface AiAnalysisCardProps {
  reportId: string;
  isAdmin: boolean;
  onNavigateReport?: (reportId: string) => void;
}

export const AiAnalysisCard: React.FC<AiAnalysisCardProps> = ({
  reportId,
  isAdmin,
  onNavigateReport,
}) => {
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [job, setJob] = useState<AiJobRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Admin Review Form State
  const [reviewDecision, setReviewDecision] = useState<AiReviewState>(
    AiReviewState.CONFIRMED
  );
  const [reviewRemarks, setReviewRemarks] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewMessage, setReviewMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Retry State
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  const fetchAnalysis = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const endpoint = isAdmin
        ? `/api/v1/admin/reports/${reportId}/ai-analysis`
        : `/api/v1/reports/${reportId}/ai-analysis`;

      const res = await fetch(endpoint, {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 404) {
          setAnalysis(null);
          setJob(null);
          return;
        }
        throw new Error(data.error?.message || 'Failed to load AI analysis.');
      }

      if (data.data) {
        setAnalysis(data.data.analysis || null);
        setJob(data.data.job || null);
      }
    } catch (err: any) {
      console.error('Error fetching AI analysis:', err);
      setError(err.message || 'Unable to retrieve AI analysis.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (reportId) {
      fetchAnalysis();
    }
  }, [reportId, isAdmin]);

  const handleRetry = async () => {
    if (!isAdmin) return;
    setIsRetrying(true);
    setReviewMessage(null);
    try {
      const res = await fetch(`/api/v1/admin/reports/${reportId}/ai-analysis/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ force: true, reason: 'Administrator manual retry requested from console' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to enqueue retry.');
      }
      setReviewMessage({ type: 'success', text: 'Analysis job re-queued successfully. Refreshing in a moment...' });
      setTimeout(() => {
        fetchAnalysis();
      }, 1500);
    } catch (err: any) {
      setReviewMessage({ type: 'error', text: err.message || 'Failed to retry AI analysis.' });
    } finally {
      setIsRetrying(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!reviewRemarks.trim() || reviewRemarks.trim().length < 3) {
      setReviewMessage({ type: 'error', text: 'Please provide at least 3 characters of review remarks.' });
      return;
    }

    setIsSubmittingReview(true);
    setReviewMessage(null);
    try {
      const res = await fetch(`/api/v1/admin/reports/${reportId}/ai-analysis/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          reviewState: reviewDecision,
          remarks: reviewRemarks.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to record human review.');
      }

      setReviewMessage({ type: 'success', text: 'Human administrative decision recorded successfully.' });
      setReviewRemarks('');
      await fetchAnalysis();
    } catch (err: any) {
      setReviewMessage({ type: 'error', text: err.message || 'Failed to submit review.' });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Loading State
  if (isLoading) {
    return (
      <div className="ai-analysis-card-wrapper loading-card">
        <div className="flex-center gap-2">
          <div className="spinner-sm" />
          <span className="text-sm text-muted">Retrieving AI analysis & verification telemetry...</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error && !analysis) {
    return (
      <div className="ai-analysis-card-wrapper mt-4">
        <div className="alert-box error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  // Not yet processed / Job pending
  if (!analysis) {
    return (
      <div className="ai-analysis-card-wrapper mt-4" id="ai-analysis-pending-card">
        <div className="ai-header-bar flex-between">
          <div className="flex-center gap-2">
            <Sparkles size={18} color="var(--accent-cyan)" />
            <h3 className="card-title-sm">AI-Assisted Analysis</h3>
          </div>
          <span className="status-pill-sm status-pending">
            {job?.status || 'QUEUED'}
          </span>
        </div>
        <div className="ai-pending-body mt-3">
          <p className="text-sm text-secondary">
            {job?.status === AiJobStatus.PROCESSING
              ? 'Our hybrid vision and duplicate detection models are currently analyzing the submitted photo.'
              : 'This report is queued for automated vision and authenticity verification.'}
          </p>
          {isAdmin && (
            <div className="mt-3 flex-between flex-wrap gap-2">
              <span className="text-xs text-muted font-mono">
                Job ID: {job?.id ? job.id.substring(0, 8) + '...' : 'Pending creation'} | Attempts: {job?.attemptCount ?? 0}
              </span>
              <button
                className="btn-secondary btn-sm"
                onClick={handleRetry}
                disabled={isRetrying}
              >
                <RefreshCw size={12} className={isRetrying ? 'spin' : ''} />
                <span>{isRetrying ? 'Retrying...' : 'Trigger Analysis Now'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // RESIDENT VIEW: Plain-language, advisory only, respectful & safe
  // =========================================================================
  if (!isAdmin) {
    const isPresent = analysis.visualFindings?.streetlightPresent === StreetlightPresence.YES;
    const isUncertain = analysis.visualFindings?.streetlightPresent === StreetlightPresence.UNCERTAIN;

    return (
      <div className="ai-analysis-card-wrapper resident-view mt-4" id="resident-ai-advisory-card">
        <div className="ai-header-bar flex-between">
          <div className="flex-center gap-2">
            <Sparkles size={18} color="var(--accent-cyan)" />
            <h3 className="card-title-sm">AI Advisory Findings (Suggestion Only)</h3>
          </div>
          <span className="ai-advisory-pill">
            <Bot size={12} />
            <span>Advisory</span>
          </span>
        </div>

        <div className="ai-resident-content mt-3">
          <div className="resident-summary-banner">
            <p className="summary-text">{analysis.summaryResident}</p>
          </div>

          <div className="resident-indicators-row mt-3 flex-wrap gap-2">
            <div className="resident-indicator-chip">
              <span className="indicator-label">Streetlight Detected:</span>
              <span className="indicator-val">
                {isPresent ? 'Visible in photograph' : isUncertain ? 'Uncertain / Obscured' : 'Not clearly visible'}
              </span>
            </div>

            {analysis.faultCategory && (
              <div className="resident-indicator-chip">
                <span className="indicator-label">Suggested Category:</span>
                <span className="indicator-val">
                  {FAULT_CATEGORY_LABELS[analysis.faultCategory]?.title || analysis.faultCategory}
                </span>
              </div>
            )}
          </div>

          {/* Explicit Outage/Flickering Limitation Explainer */}
          <div className="functional-limitation-note mt-3">
            <Info size={14} color="var(--accent-cyan)" />
            <p className="text-xs text-muted">
              <strong>Technical Notice:</strong> A single still photograph cannot establish intermittent flickering
              or nighttime circuit failure. Field verification and scheduled technician inspection will confirm electrical status.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ADMINISTRATOR VIEW: Full Telemetry, 4 Dedicated Areas, Human Review
  // =========================================================================
  const vf = analysis.visualFindings;
  const df = analysis.duplicateFindings;
  const af = analysis.authenticityFindings;
  const signals = analysis.authenticitySignals || [];

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'LOW_RISK':
      case 'LOW':
        return '#10b981';
      case 'MEDIUM_RISK':
      case 'MEDIUM':
        return '#f59e0b';
      case 'HIGH_RISK':
      case 'HIGH':
        return '#ef4444';
      default:
        return '#94a3b8';
    }
  };

  const getReviewStateBadge = (state: AiReviewState) => {
    switch (state) {
      case AiReviewState.CONFIRMED:
        return { label: 'Confirmed by Admin', color: '#10b981', icon: <Check size={12} /> };
      case AiReviewState.FURTHER_INSPECTION_REQUIRED:
        return { label: 'Field Inspection Required', color: '#f59e0b', icon: <Eye size={12} /> };
      case AiReviewState.INCONCLUSIVE:
        return { label: 'Marked Inconclusive', color: '#94a3b8', icon: <HelpCircle size={12} /> };
      case AiReviewState.REJECTED:
        return { label: 'AI Suggestion Rejected', color: '#ef4444', icon: <XCircle size={12} /> };
      default:
        return { label: 'Pending Human Review', color: '#38bdf8', icon: <Clock size={12} /> };
    }
  };

  const reviewBadge = getReviewStateBadge(analysis.reviewState);

  return (
    <div className="ai-analysis-card-wrapper admin-view mt-4" id="admin-ai-telemetry-card">
      {/* Top Header Strip */}
      <div className="ai-header-bar flex-between flex-wrap gap-2">
        <div className="flex-center gap-2">
          <Bot size={20} color="var(--accent-cyan)" />
          <div>
            <h3 className="card-title-sm">AI Verification & Authenticity Telemetry</h3>
            <span className="text-xs text-muted">
              Hybrid pipeline v1.0 • Advisory only • Final authority: Municipal Administrator
            </span>
          </div>
        </div>
        <div className="flex-center gap-2">
          <span
            className="status-pill-sm"
            style={{
              color: reviewBadge.color,
              backgroundColor: `${reviewBadge.color}15`,
              borderColor: `${reviewBadge.color}40`,
            }}
          >
            {reviewBadge.icon}
            <span>{reviewBadge.label}</span>
          </span>
          <button
            className="btn-secondary btn-sm"
            onClick={handleRetry}
            disabled={isRetrying}
            title="Re-run AI pipeline"
          >
            <RefreshCw size={12} className={isRetrying ? 'spin' : ''} />
            <span>{isRetrying ? 'Retrying...' : 'Re-analyze'}</span>
          </button>
        </div>
      </div>

      {reviewMessage && (
        <div className={`alert-box mt-3 ${reviewMessage.type === 'success' ? 'success' : 'error'}`}>
          {reviewMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{reviewMessage.text}</span>
        </div>
      )}

      {/* Grid of the 4 Mandated Areas */}
      <div className="ai-telemetry-sections-grid mt-3">
        {/* ========================================================= */}
        {/* AREA 1: VISUAL FINDINGS                                   */}
        {/* ========================================================= */}
        <div className="telemetry-box" id="ai-area-visual-findings">
          <div className="telemetry-box-header flex-between">
            <div className="flex-center gap-2">
              <Eye size={15} color="var(--accent-cyan)" />
              <h4>1. Visual Findings</h4>
            </div>
            <span className="text-xs text-muted font-mono">
              {vf?.provider} ({vf?.model})
            </span>
          </div>

          <div className="telemetry-box-body mt-2">
            <div className="metric-pill-row flex-wrap gap-2 mb-2">
              <div className="metric-chip">
                <span className="chip-label">Streetlight:</span>
                <span
                  className="chip-val font-semibold"
                  style={{
                    color:
                      vf?.streetlightPresent === StreetlightPresence.YES
                        ? '#10b981'
                        : vf?.streetlightPresent === StreetlightPresence.NO
                        ? '#ef4444'
                        : '#f59e0b',
                  }}
                >
                  {vf?.streetlightPresent || 'UNCERTAIN'}
                </span>
              </div>

              <div className="metric-chip">
                <span className="chip-label">Severity:</span>
                <span
                  className="chip-val font-semibold"
                  style={{
                    color:
                      vf?.visualSeverity === VisualSeverity.HIGH
                        ? '#ef4444'
                        : vf?.visualSeverity === VisualSeverity.MEDIUM
                        ? '#f59e0b'
                        : '#38bdf8',
                  }}
                >
                  {vf?.visualSeverity || 'UNKNOWN'}
                </span>
              </div>

              <div className="metric-chip">
                <span className="chip-label">Analysis State:</span>
                <span className="chip-val text-xs">{vf?.state}</span>
              </div>
            </div>

            {/* Suggested Categories */}
            <div className="mt-2">
              <span className="text-xs text-muted block mb-1">Visible Fault Categories:</span>
              <div className="flex-wrap gap-1 flex-center justify-start">
                {vf?.visibleCategories && vf.visibleCategories.length > 0 ? (
                  vf.visibleCategories.map((c) => (
                    <span key={c} className="badge-category-mini">
                      {FAULT_CATEGORY_LABELS[c]?.title || c}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted">No physical defect categories detected</span>
                )}
              </div>
            </div>

            {/* Factual Observations */}
            <div className="mt-2">
              <span className="text-xs text-muted block mb-1">Factual Observations:</span>
              <ul className="bullet-list-sm">
                {vf?.observations && vf.observations.length > 0 ? (
                  vf.observations.map((obs, i) => <li key={i}>{obs}</li>)
                ) : (
                  <li>No specific observations returned.</li>
                )}
              </ul>
            </div>

            {/* Limitations & Electrical Outage Notice */}
            <div className="mt-2 p-2 rounded bg-black-20">
              <span className="text-xs text-amber font-semibold block mb-1">
                Limitations & Unresolved Questions:
              </span>
              <ul className="bullet-list-sm text-xs text-muted">
                {vf?.limitations && vf.limitations.length > 0 ? (
                  vf.limitations.map((lim, i) => <li key={i}>{lim}</li>)
                ) : (
                  <li>None noted.</li>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* AREA 2: DUPLICATE ANALYSIS                                */}
        {/* ========================================================= */}
        <div className="telemetry-box" id="ai-area-duplicate-analysis">
          <div className="telemetry-box-header flex-between">
            <div className="flex-center gap-2">
              <ShieldCheck size={15} color="var(--accent-cyan)" />
              <h4>2. Duplicate Detection</h4>
            </div>
            <span className="text-xs text-muted">
              Spatial radius: 250m
            </span>
          </div>

          <div className="telemetry-box-body mt-2">
            {/* Exact SHA-256 match */}
            <div
              className={`duplicate-exact-status-banner ${
                df?.exactMatchFound ? 'is-exact-match' : 'is-unique'
              }`}
            >
              {df?.exactMatchFound ? (
                <div>
                  <div className="flex-center gap-1 text-danger font-semibold text-sm">
                    <ShieldAlert size={15} />
                    <span>Exact SHA-256 Byte Match Detected</span>
                  </div>
                  <p className="text-xs text-muted mt-1">
                    Identical binary file uploaded in previous report: <strong>{df.exactMatchReportCode}</strong>
                  </p>
                  {df.exactMatchReportId && onNavigateReport && (
                    <button
                      className="btn-secondary btn-xs mt-2"
                      onClick={() => onNavigateReport(df.exactMatchReportId!)}
                    >
                      <ExternalLink size={12} />
                      <span>Inspect Existing Report ({df.exactMatchReportCode})</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-center gap-1 text-emerald text-sm">
                  <CheckCircle2 size={15} />
                  <span>Unique SHA-256 file signature (no exact matches)</span>
                </div>
              )}
            </div>

            {/* Perceptual Candidates */}
            <div className="mt-3">
              <span className="text-xs text-muted block mb-1">
                Perceptual Similar-Image Candidates (dHash 64-bit):
              </span>
              {df?.perceptualMatches && df.perceptualMatches.length > 0 ? (
                <div className="perceptual-candidates-table-wrap">
                  <table className="mini-telemetry-table">
                    <thead>
                      <tr>
                        <th>Report</th>
                        <th>Similarity</th>
                        <th>Distance</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {df.perceptualMatches.map((cand) => (
                        <tr key={cand.reportId}>
                          <td className="font-mono text-xs">{cand.reportCode}</td>
                          <td>
                            <span className="similarity-badge">
                              {cand.similarityPercentage}%
                            </span>
                          </td>
                          <td className="text-xs">
                            {cand.geographicDistanceMeters !== null && cand.geographicDistanceMeters !== undefined
                              ? `~${Math.round(cand.geographicDistanceMeters)}m`
                              : 'Unknown'}
                          </td>
                          <td>
                            {onNavigateReport && (
                              <button
                                className="btn-link-xs"
                                onClick={() => onNavigateReport(cand.reportId)}
                              >
                                View
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-muted">
                  No similar photographs detected within 250m radius.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* AREA 3: AUTHENTICITY INDICATORS & SIGNALS                  */}
        {/* ========================================================= */}
        <div className="telemetry-box" id="ai-area-authenticity-indicators">
          <div className="telemetry-box-header flex-between">
            <div className="flex-center gap-2">
              <ShieldAlert size={15} color="var(--accent-cyan)" />
              <h4>3. Authenticity Indicators</h4>
            </div>
            <div className="flex-center gap-1">
              <span className="text-xs text-muted">Heuristic Risk:</span>
              <span
                className="status-pill-xs font-semibold"
                style={{
                  color: getRiskColor(analysis.compositeRiskLevel),
                  borderColor: getRiskColor(analysis.compositeRiskLevel),
                }}
              >
                {analysis.compositeRiskLevel} ({(analysis.compositeRiskScore * 100).toFixed(0)}%)
              </span>
            </div>
          </div>

          <div className="telemetry-box-body mt-2">
            {/* Detector result */}
            <div className="detector-meta-row flex-between text-xs p-2 rounded bg-black-20 mb-2">
              <div>
                <span className="text-muted">Dedicated Synthetic Detector: </span>
                <strong>{af?.provider || 'Not configured'}</strong>
              </div>
              <div>
                <span className="text-muted">Status: </span>
                <span className="font-semibold">{af?.state}</span>
              </div>
            </div>

            {/* Breakdown table of all independent signals */}
            <div className="signals-table-wrap">
              <table className="mini-telemetry-table">
                <thead>
                  <tr>
                    <th>Signal</th>
                    <th>Observed Value</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {signals.map((sig, idx) => (
                    <tr key={idx}>
                      <td className="text-xs font-medium">{sig.signalName}</td>
                      <td className="text-xs text-muted font-mono">
                        {sig.observedValue !== null ? String(sig.observedValue) : 'Omitted'}
                      </td>
                      <td>
                        <span
                          className={`signal-status-pill ${
                            sig.state === 'UNAVAILABLE' || sig.state === 'NOT_APPLICABLE'
                              ? 'state-unavailable'
                              : sig.passed
                              ? 'state-passed'
                              : 'state-flagged'
                          }`}
                        >
                          {sig.state === 'UNAVAILABLE'
                            ? 'UNAVAILABLE'
                            : sig.state === 'NOT_APPLICABLE'
                            ? 'N/A'
                            : sig.passed
                            ? 'PASS'
                            : 'FLAG'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-muted mt-2">
              * Note: Locations outside Macche or missing device timestamps represent camera/GPS discrepancies,
              never mathematical proof of fraudulent intent.
            </p>
          </div>
        </div>

        {/* ========================================================= */}
        {/* AREA 4: HUMAN REVIEW & ACTION PANEL                       */}
        {/* ========================================================= */}
        <div className="telemetry-box" id="ai-area-human-review">
          <div className="telemetry-box-header flex-between">
            <div className="flex-center gap-2">
              <Bot size={15} color="var(--accent-cyan)" />
              <h4>4. Municipal Human Review Decision</h4>
            </div>
            <span className="text-xs text-muted font-semibold">
              Final Authority
            </span>
          </div>

          <div className="telemetry-box-body mt-2">
            {analysis.reviewedBy && (
              <div className="previous-review-info p-2 rounded bg-black-20 mb-3 text-xs">
                <div className="flex-between">
                  <span className="text-muted">
                    Reviewed By: <strong>{analysis.reviewedByName || 'Administrator'}</strong>
                  </span>
                  <span className="text-muted">
                    {analysis.reviewedAt ? new Date(analysis.reviewedAt).toLocaleString() : ''}
                  </span>
                </div>
                {analysis.reviewRemarks && (
                  <p className="mt-1 text-secondary">
                    <strong>Remarks:</strong> {analysis.reviewRemarks}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSubmitReview}>
              <div className="form-group-sm mb-2">
                <label className="text-xs text-muted block mb-1">Administrative Determination:</label>
                <div className="decision-buttons-grid">
                  {[
                    { value: AiReviewState.CONFIRMED, label: 'Confirm AI Findings' },
                    { value: AiReviewState.FURTHER_INSPECTION_REQUIRED, label: 'Require Field Inspection' },
                    { value: AiReviewState.INCONCLUSIVE, label: 'Mark Inconclusive' },
                    { value: AiReviewState.REJECTED, label: 'Reject Suggestion' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      className={`btn-decision-choice ${
                        reviewDecision === opt.value ? 'selected' : ''
                      }`}
                      onClick={() => setReviewDecision(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group-sm mt-2 mb-2">
                <label className="text-xs text-muted block mb-1">Review Remarks / Justification:</label>
                <textarea
                  className="input-textarea-sm"
                  rows={2}
                  placeholder="Record your verification findings or instructions for technicians..."
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn-primary btn-sm w-full mt-2"
                disabled={isSubmittingReview}
              >
                <Send size={13} />
                <span>{isSubmittingReview ? 'Recording Decision...' : 'Save Human Review Decision'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
