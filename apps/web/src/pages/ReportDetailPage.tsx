import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Report,
  ReportStatus,
  FAULT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
} from '@streetlight-care/shared';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { AiAnalysisCard } from '../components/AiAnalysisCard';

interface ReportDetailPageProps {
  reportId: string;
  onNavigate: (tab: string, param?: any) => void;
}

export const ReportDetailPage: React.FC<ReportDetailPageProps> = ({
  reportId,
  onNavigate,
}) => {
  const { user } = useAuth();
  const [report, setReport] = useState<Report | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reports/${reportId}`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Report not found or access denied.');
      }
      setReport(data.data.report);
    } catch (err: any) {
      console.error('Fetch report detail error:', err);
      setError(err.message || 'Unable to retrieve report details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (reportId) {
      fetchDetail();
    }
  }, [reportId]);

  if (isLoading) {
    return (
      <div className="report-detail-container">
        <div className="loading-state-card">
          <div className="spinner" />
          <p>Loading report details and status timeline...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="report-detail-container">
        <div className="alert-box error">
          <AlertTriangle size={24} />
          <div>
            <h3>Unable to Load Report</h3>
            <p>{error || 'The requested report could not be found.'}</p>
            <button
              className="btn-secondary mt-3"
              onClick={() => onNavigate(user?.role === 'ADMIN' ? 'admin' : 'reports')}
            >
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const statusMeta = REPORT_STATUS_LABELS[report.status] || {
    label: report.status,
    residentLabel: report.status,
    color: '#38bdf8',
    description: '',
  };
  const categoryMeta = FAULT_CATEGORY_LABELS[report.category] || {
    title: report.category,
    description: '',
  };

  return (
    <div className="report-detail-container">
      {/* Navigation header */}
      <div className="detail-top-nav flex-between">
        <button
          className="btn-back-text"
          onClick={() => onNavigate(user?.role === 'ADMIN' ? 'admin' : 'reports')}
          title="Back"
        >
          <ArrowLeft size={16} />
          <span>{user?.role === 'ADMIN' ? 'Admin Console' : 'My Reports'}</span>
        </button>
        <div className="report-badge-top">
          <span
            className="status-pill-lg"
            style={{
              color: statusMeta.color,
              backgroundColor: `${statusMeta.color}15`,
              borderColor: `${statusMeta.color}40`,
            }}
          >
            {statusMeta.residentLabel || statusMeta.label}
          </span>
        </div>
      </div>

      {/* Hero Header */}
      <div className="detail-header-card mt-2">
        <div className="flex-between flex-wrap gap-2">
          <div>
            <span className="code-subtext">REPORT TRACKING ID</span>
            <h1 className="report-code-headline" id="detail-report-code">
              {report.reportCode}
            </h1>
          </div>
          <div className="text-right">
            <span className="date-subtext">SUBMITTED ON</span>
            <div className="report-date-val flex-center gap-1">
              <Calendar size={14} color="var(--accent-cyan)" />
              {new Date(report.createdAt).toLocaleDateString(undefined, {
                weekday: 'short',
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>

        {/* Category & Description */}
        <div className="detail-desc-box mt-3">
          <div className="flex-center gap-2 mb-1">
            <span className="badge-category-chip">{categoryMeta.title}</span>
            <span className="text-muted">• {report.wardVillage}</span>
          </div>
          <p className="detail-description-text">{report.description}</p>
          {report.addressText && (
            <p className="detail-address-text mt-2">
              <MapPin size={14} color="var(--accent-cyan)" />
              <span>
                <strong>Landmark:</strong> {report.addressText}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Resolution Summary Card if Resolved */}
      {report.status === ReportStatus.RESOLVED && (
        <div className="resolution-summary-card mt-3" id="resolution-summary-card">
          <div className="flex-center gap-2 mb-2">
            <CheckCircle2 size={20} color="#10b981" />
            <h3 style={{ color: '#10b981', margin: 0 }}>Repaired & Verified by Municipality</h3>
          </div>
          {report.resolutionNotes && (
            <p className="resolution-notes-text">{report.resolutionNotes}</p>
          )}
          <div className="resolution-meta-row mt-3 flex-between flex-wrap gap-2 text-xs text-muted">
            <span>
              <strong>Verified By:</strong> {report.resolvedByName || 'Municipal Administrator'}
            </span>
            {report.resolvedAt && (
              <span>
                <strong>Completed On:</strong>{' '}
                {new Date(report.resolvedAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>
      )}
 
      {/* AI Assistance & Authenticity Section */}
      <AiAnalysisCard
        reportId={report.id}
        isAdmin={user?.role === 'ADMIN'}
        onNavigateReport={(targetId) => onNavigate('report-detail', targetId)}
      />

      {/* Main Grid: Evidence on Left, Status Timeline on Right */}
      <div className="detail-grid-layout mt-4">
        {/* Left: Photographic & Geospatial Evidence */}
        <div className="detail-evidence-card">
          <div className="card-heading flex-center gap-2">
            <ShieldCheck size={20} color="var(--accent-cyan)" />
            <h3>Photographic Evidence</h3>
          </div>

          {/* Before & After Dual Preview or Single Evidence */}
          {report.repairEvidenceId ? (
            <div className="before-after-evidence-stack mt-3" id="before-after-evidence-stack">
              <div className="evidence-split-card">
                <span className="split-badge split-before">Initial Fault (Before)</span>
                {report.evidenceId && (
                  <img
                    src={`/api/v1/evidence/${report.evidenceId}/image`}
                    alt="Initial fault evidence"
                    className="detail-evidence-img"
                  />
                )}
                <div className="image-caption flex-between">
                  <span>Resident Citizen Capture</span>
                  <span className="font-mono text-xs">
                    {report.sha256Hash ? `${report.sha256Hash.substring(0, 14)}...` : ''}
                  </span>
                </div>
              </div>

              <div className="evidence-split-card mt-3">
                <span className="split-badge split-after">Municipal Repair Proof (After)</span>
                <img
                  src={`/api/v1/evidence/${report.repairEvidenceId}/image`}
                  alt="Repair proof evidence"
                  className="detail-evidence-img"
                />
                <div className="image-caption flex-between">
                  <span>Authorized Field Repair</span>
                  <span className="font-mono text-xs">
                    {report.repairSha256Hash ? `${report.repairSha256Hash.substring(0, 14)}...` : ''}
                  </span>
                </div>
              </div>
            </div>
          ) : report.evidenceId ? (
            <div className="detail-image-box mt-3">
              <img
                src={`/api/v1/evidence/${report.evidenceId}/image`}
                alt="Streetlight fault evidence"
                className="detail-evidence-img"
              />
              <div className="image-caption flex-between">
                <span>
                  <ShieldCheck size={12} color="var(--accent-emerald)" /> Private Vault Asset
                </span>
                <span className="font-mono text-xs">
                  {report.sha256Hash ? `${report.sha256Hash.substring(0, 16)}...` : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="placeholder-box mt-3">
              <p>No image attached to this record.</p>
            </div>
          )}

          {/* Linked Streetlight Asset info if present */}
          {report.streetlightId && (
            <div className="linked-pole-box mt-3 p-3 bg-card-subtle rounded-md">
              <span className="text-xs text-muted block mb-1">LINKED STREETLIGHT ASSET</span>
              <div className="flex-between">
                <span className="font-mono text-cyan font-bold">Pole ID: {report.streetlightId.substring(0, 8)}</span>
                <span className="text-xs text-muted">{report.wardVillage || 'Belagavi City'}</span>
              </div>
            </div>
          )}

          {/* Coordinates block */}
          <div className="coords-detail-box mt-3">
            <div className="coord-line flex-between">
              <span className="coord-key">Latitude:</span>
              <span className="coord-val font-mono">{report.latitude.toFixed(6)}° N</span>
            </div>
            <div className="coord-line flex-between">
              <span className="coord-key">Longitude:</span>
              <span className="coord-val font-mono">{report.longitude.toFixed(6)}° E</span>
            </div>
            {report.gpsAccuracyMeters && (
              <div className="coord-line flex-between">
                <span className="coord-key">GPS Accuracy:</span>
                <span className="accuracy-chip">±{report.gpsAccuracyMeters.toFixed(1)} metres</span>
              </div>
            )}

            <div className="osm-link-bar mt-2 text-right">
              <a
                href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=17/${report.latitude}/${report.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="osm-link"
              >
                <ExternalLink size={13} />
                <span>Open in OpenStreetMap</span>
              </a>
            </div>
          </div>
        </div>

        {/* Right: Live Status Tracking Timeline */}
        <div className="detail-timeline-card">
          <div className="card-heading flex-center gap-2">
            <Clock size={20} color="var(--accent-cyan)" />
            <h3>Status Lifecycle Timeline</h3>
          </div>
          <p className="card-subheading">
            Audit history of verified inspections and field maintenance updates.
          </p>

          <div className="status-timeline-tree mt-4" id="status-timeline-list">
            {report.statusHistory && report.statusHistory.length > 0 ? (
              report.statusHistory.map((step, idx) => {
                const stepMeta = REPORT_STATUS_LABELS[step.newStatus] || {
                  label: step.newStatus,
                  residentLabel: step.newStatus,
                  color: '#38bdf8',
                };
                const isLatest = idx === report.statusHistory!.length - 1;

                return (
                  <div
                    key={step.id}
                    className={`timeline-node ${isLatest ? 'current-step' : 'completed-step'}`}
                  >
                    <div className="timeline-rail">
                      <div
                        className="timeline-marker"
                        style={{
                          backgroundColor: stepMeta.color,
                          boxShadow: isLatest ? `0 0 12px ${stepMeta.color}` : 'none',
                        }}
                      >
                        {isLatest ? <Clock size={12} /> : <CheckCircle2 size={12} />}
                      </div>
                      {idx < report.statusHistory!.length - 1 && <div className="timeline-line" />}
                    </div>

                    <div className="timeline-node-content">
                      <div className="node-header flex-between flex-wrap">
                        <span
                          className="node-status-title"
                          style={{ color: stepMeta.color }}
                        >
                          {stepMeta.residentLabel || stepMeta.label}
                        </span>
                        <span className="node-time">
                          {new Date(step.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          • {new Date(step.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <p className="node-remarks mt-1">{step.remarks}</p>

                      <div className="node-actor-meta mt-1">
                        <span className="actor-badge">
                          <UserCheck size={11} />
                          {step.changedByName || (idx === 0 ? 'Resident (Author)' : 'Municipal Admin')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-muted">No status history records found.</p>
            )}
          </div>

          {/* Standard Lifecycle Explainer */}
          <div className="lifecycle-explainer-box mt-4">
            <h4>Standard Macche Repair Lifecycle</h4>
            <div className="lifecycle-steps-grid">
              <span className={`step-badge ${report.status === ReportStatus.SUBMITTED ? 'active' : ''}`}>
                1. Submitted
              </span>
              <span className={`step-badge ${report.status === ReportStatus.PENDING_VERIFICATION ? 'active' : ''}`}>
                2. Under Verification
              </span>
              <span className={`step-badge ${report.status === ReportStatus.VERIFIED ? 'active' : ''}`}>
                3. Verified
              </span>
              <span className={`step-badge ${report.status === ReportStatus.IN_PROGRESS ? 'active' : ''}`}>
                4. In Progress
              </span>
              <span className={`step-badge ${report.status === ReportStatus.RESOLVED ? 'active' : ''}`}>
                5. Resolved
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
