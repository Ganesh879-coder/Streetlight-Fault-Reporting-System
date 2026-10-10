import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  FaultCategory,
  EvidenceUpload,
  Report,
  FAULT_CATEGORY_LABELS,
} from '@streetlight-care/shared';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Send,
  ExternalLink,
  ShieldCheck,
  Moon,
  ZapOff,
  Sun,
  TrendingDown,
  HelpCircle,
  Clock,
} from 'lucide-react';

interface NewReportPageProps {
  stagedEvidence: EvidenceUpload | null;
  onNavigate: (tab: string, param?: any) => void;
}

export const NewReportPage: React.FC<NewReportPageProps> = ({
  stagedEvidence,
  onNavigate,
}) => {
  const { isAuthenticated } = useAuth();

  const [category, setCategory] = useState<FaultCategory>(FaultCategory.OUTAGE);
  const [description, setDescription] = useState<string>('');
  const [addressText, setAddressText] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);

  // Category Icon helper
  const getCategoryIcon = (cat: FaultCategory) => {
    switch (cat) {
      case FaultCategory.OUTAGE:
        return <Moon size={20} />;
      case FaultCategory.FLICKERING:
        return <ZapOff size={20} />;
      case FaultCategory.BROKEN_FIXTURE:
        return <AlertTriangle size={20} />;
      case FaultCategory.DAY_BURNING:
        return <Sun size={20} />;
      case FaultCategory.EXPOSED_WIRING:
        return <AlertTriangle size={20} color="var(--accent-amber)" />;
      case FaultCategory.POLE_DAMAGE:
        return <TrendingDown size={20} />;
      default:
        return <HelpCircle size={20} />;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stagedEvidence) {
      setError('A valid staged photograph evidence is required to submit a report.');
      return;
    }

    if (!navigator.onLine) {
      setError('Device is offline. Report submission requires an active internet connection to securely commit to the municipal database.');
      return;
    }

    if (description.trim().length < 5) {
      setError('Please provide at least 5 characters describing the streetlight fault.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/v1/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category,
          description: description.trim(),
          evidenceId: stagedEvidence.id,
          addressText: addressText.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to submit report.');
      }

      setSubmittedReport(data.data.report);
    } catch (err: any) {
      console.error('Report submission error:', err);
      setError(err.message || 'An error occurred while submitting your report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Auth Guard
  if (!isAuthenticated) {
    return (
      <div className="auth-gate-card">
        <AlertTriangle size={44} color="var(--accent-amber)" style={{ marginBottom: 16 }} />
        <h2>Sign In to Submit Report</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '12px 0 24px' }}>
          Residents must be authenticated to submit community streetlight reports.
        </p>
        <button className="btn-primary" onClick={() => onNavigate('login')}>
          Sign In as Resident
        </button>
      </div>
    );
  }

  // Success Confirmation Screen
  if (submittedReport) {
    return (
      <div className="report-success-card" id="report-success-screen">
        <div className="success-badge-icon">
          <CheckCircle2 size={40} color="var(--accent-emerald)" />
        </div>
        <span className="badge-pill-success">Report Registered</span>
        <h2 className="success-heading">Streetlight Report Submitted!</h2>
        <p className="success-desc">
          Your fault report has been permanently recorded in the Macche civic ledger.
        </p>

        <div className="report-code-banner">
          <span className="code-label">Tracking Report Code</span>
          <code className="code-value" id="submitted-report-code">
            {submittedReport.reportCode}
          </code>
        </div>

        <div className="submission-summary-grid">
          <div className="summary-item">
            <span className="summary-label">Fault Category</span>
            <span className="summary-val font-semibold">
              {FAULT_CATEGORY_LABELS[submittedReport.category]?.title || submittedReport.category}
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Initial Status</span>
            <span className="summary-val">
              <span className="status-pill submitted">Submitted</span>
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Reported Location</span>
            <span className="summary-val font-mono">
              {submittedReport.latitude.toFixed(6)}° N, {submittedReport.longitude.toFixed(6)}° E
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Jurisdiction Area</span>
            <span className="summary-val">{submittedReport.wardVillage}</span>
          </div>
        </div>

        <div className="success-actions">
          <button
            id="btn-view-report-details"
            className="btn-primary"
            onClick={() => onNavigate('report-detail', submittedReport.id)}
          >
            <Clock size={16} />
            <span>View Report Timeline</span>
          </button>
          <button
            id="btn-go-to-my-reports"
            className="btn-secondary"
            onClick={() => onNavigate('reports')}
          >
            <span>Go to My Reports</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="new-report-container">
      <div className="new-report-header">
        <button
          className="btn-back-text"
          onClick={() => onNavigate('resident')}
          title="Back to Dashboard"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </button>
        <h1 className="page-title">Submit Streetlight Fault Report</h1>
        <p className="page-subtitle">
          Specify the defect category and details. Your staged evidence is linked securely.
        </p>
      </div>

      {!stagedEvidence ? (
        /* Warning if no evidence was pre-staged */
        <div className="no-evidence-alert" id="no-evidence-alert">
          <div className="flex-center gap-3">
            <AlertTriangle size={32} color="var(--accent-amber)" />
            <div>
              <h3>Photo Evidence Required</h3>
              <p>
                To prevent false reports and assist field maintenance crews in Macche, every report requires photographic evidence and high-accuracy GPS coordinates.
              </p>
            </div>
          </div>
          <div className="mt-3 text-right">
            <button
              id="btn-open-camera-first"
              className="btn-primary"
              onClick={() => onNavigate('capture')}
            >
              <Camera size={16} />
              <span>Open Camera to Capture Evidence</span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="report-form-layout">
          {/* Left Column: Form Fields */}
          <div className="report-form-fields">
            {error && (
              <div className="alert-box error mb-3" id="report-error-box">
                <AlertTriangle size={18} />
                <span>{error}</span>
              </div>
            )}

            {/* Category Selection */}
            <div className="form-group">
              <label className="field-label">1. Select Fault Category *</label>
              <div className="category-grid">
                {Object.values(FaultCategory).map((cat) => {
                  const meta = FAULT_CATEGORY_LABELS[cat];
                  const isSelected = category === cat;
                  return (
                    <button
                      type="button"
                      key={cat}
                      className={`category-tile ${isSelected ? 'selected' : ''}`}
                      onClick={() => setCategory(cat)}
                      id={`category-select-${cat.toLowerCase()}`}
                    >
                      <div className="category-icon-box">{getCategoryIcon(cat)}</div>
                      <div className="category-tile-content">
                        <span className="category-tile-title">{meta.title}</span>
                        <span className="category-tile-desc">{meta.description}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description Textarea */}
            <div className="form-group">
              <label className="field-label" htmlFor="report-description">
                2. Describe the Defect *
              </label>
              <textarea
                id="report-description"
                className="input-textarea"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="E.g., Streetlight pole #14 opposite Ganesh Temple is totally unlit since Tuesday. Junction box appears intact."
                required
              />
              <div className="field-hint flex-between">
                <span>Minimum 5 characters. Be specific regarding pole markers or landmarks.</span>
                <span>{description.length}/1000</span>
              </div>
            </div>

            {/* Address / Landmark text */}
            <div className="form-group">
              <label className="field-label" htmlFor="report-address">
                3. Street Address / Nearby Landmark (Optional)
              </label>
              <input
                id="report-address"
                type="text"
                className="input-text"
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="E.g., 2nd Cross, VTU Road, near Government High School"
                maxLength={255}
              />
            </div>
          </div>

          {/* Right Column: Staged Evidence Review */}
          <div className="report-evidence-sidebar">
            <div className="staged-evidence-card">
              <div className="sidebar-header">
                <ShieldCheck size={18} color="var(--accent-cyan)" />
                <h4>Attached Evidence</h4>
              </div>

              {/* Photo Preview */}
              <div className="evidence-thumb-container">
                <img
                  src={`/api/v1/evidence/${stagedEvidence.id}/image`}
                  alt="Staged Evidence"
                  className="evidence-thumb"
                />
                <span className="badge-thumb-verified">
                  <ShieldCheck size={12} /> Staged in Vault
                </span>
              </div>

              {/* Telemetry Details */}
              <div className="sidebar-meta-list">
                <div className="meta-row">
                  <span className="meta-label">GPS Coordinates:</span>
                  <span className="meta-value font-mono" id="sidebar-evidence-coords">
                    {stagedEvidence.latitude.toFixed(6)}° N, {stagedEvidence.longitude.toFixed(6)}° E
                  </span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">GPS Accuracy:</span>
                  <span className="meta-value">
                    <span className="accuracy-chip">±{stagedEvidence.gpsAccuracyMeters || '—'}m</span>
                  </span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">Capture Timestamp:</span>
                  <span className="meta-value">
                    {stagedEvidence.clientCapturedAt
                      ? new Date(stagedEvidence.clientCapturedAt).toLocaleTimeString()
                      : 'Recently captured'}{' '}
                    <span className="text-muted">(Client-reported)</span>
                  </span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">Macche Study Area:</span>
                  <span className="meta-value">
                    {stagedEvidence.isOutsideStudyArea ? (
                      <span className="badge-warning-inline">
                        <AlertTriangle size={12} /> Outside boundary
                      </span>
                    ) : (
                      <span className="badge-success-inline">
                        <CheckCircle2 size={12} /> Within boundary
                      </span>
                    )}
                  </span>
                </div>
                <div className="meta-row">
                  <span className="meta-label">SHA-256 Digest:</span>
                  <code className="receipt-hash" title={stagedEvidence.sha256Hash}>
                    {stagedEvidence.sha256Hash.substring(0, 16)}...
                  </code>
                </div>
              </div>

              <div className="osm-link-bar text-left mt-2">
                <a
                  href={`https://www.openstreetmap.org/?mlat=${stagedEvidence.latitude}&mlon=${stagedEvidence.longitude}#map=17/${stagedEvidence.latitude}/${stagedEvidence.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="osm-link"
                >
                  <ExternalLink size={12} />
                  <span>Verify location on OpenStreetMap</span>
                </a>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                id="btn-submit-report"
                className="btn-primary btn-submit-full mt-4"
                disabled={isSubmitting || description.trim().length < 5}
              >
                {isSubmitting ? (
                  <>
                    <div className="spinner-sm" />
                    <span>Submitting Report...</span>
                  </>
                ) : (
                  <>
                    <Send size={18} />
                    <span>Confirm & Submit Report</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
