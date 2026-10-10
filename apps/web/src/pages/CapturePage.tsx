import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCamera } from '../hooks/useCamera';
import { useGeolocation } from '../hooks/useGeolocation';
import { EvidenceUpload, COMMUNITY_INFO } from '@streetlight-care/shared';
import {
  Camera,
  RefreshCw,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  ExternalLink,
  ShieldCheck,
  FileImage,
  Crosshair,
  Lock,
  ArrowLeft,
  Info,
} from 'lucide-react';

interface CapturePageProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const CapturePage: React.FC<CapturePageProps> = ({ onNavigate }) => {
  const { isAuthenticated } = useAuth();

  // Camera hook
  const {
    videoRef,
    isActive: isCameraActive,
    isLoading: isCameraLoading,
    error: cameraError,
    permissionDenied: cameraPermissionDenied,
    facingMode,
    startCamera,
    stopCamera,
    switchCamera,
    captureFrame,
  } = useCamera({ preferredFacingMode: 'environment' });

  // Geolocation hook
  const {
    coords,
    isLoading: isGpsLoading,
    error: gpsError,
    isPoorAccuracy,
    isOutsideStudyArea,
    distanceFromCenterKm,
    fetchLocation,
  } = useGeolocation(true);

  // Component local states
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [capturedTime, setCapturedTime] = useState<Date | null>(null);
  const [isPhotoConfirmed, setIsPhotoConfirmed] = useState<boolean>(false);

  // Upload state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [stagedEvidence, setStagedEvidence] = useState<EvidenceUpload | null>(null);
  const [isViewingUploadedImage, setIsViewingUploadedImage] = useState<boolean>(false);

  // File input ref for manual upload fallback
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Start camera on mount if photo not yet taken
  useEffect(() => {
    if (!capturedBlob && !stagedEvidence) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [capturedBlob, stagedEvidence, startCamera, stopCamera]);

  // Clean up object URLs to prevent memory leaks
  useEffect(() => {
    return () => {
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
    };
  }, [capturedPreviewUrl]);

  // Handle capture shutter click
  const handleShutter = async () => {
    const blob = await captureFrame();
    if (blob) {
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
      const previewUrl = URL.createObjectURL(blob);
      setCapturedBlob(blob);
      setCapturedPreviewUrl(previewUrl);
      setCapturedTime(new Date());
      stopCamera();
    }
  };

  // Handle manual file selection fallback
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
      const previewUrl = URL.createObjectURL(file);
      setCapturedBlob(file);
      setCapturedPreviewUrl(previewUrl);
      setCapturedTime(new Date());
      stopCamera();
    }
  };

  // Retake photo action
  const handleRetake = () => {
    if (capturedPreviewUrl) {
      URL.revokeObjectURL(capturedPreviewUrl);
    }
    setCapturedBlob(null);
    setCapturedPreviewUrl(null);
    setCapturedTime(null);
    setIsPhotoConfirmed(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    startCamera();
  };

  // Reset to capture another
  const handleCaptureNew = () => {
    setStagedEvidence(null);
    setIsViewingUploadedImage(false);
    handleRetake();
  };

  // Upload evidence to backend
  const handleUploadEvidence = async () => {
    if (!capturedBlob) {
      setUploadError('Please capture or select an evidence photo first.');
      return;
    }

    if (!navigator.onLine) {
      setUploadError('Device is offline. Staging photographic evidence requires an active internet connection.');
      return;
    }

    if (!coords) {
      setUploadError('Valid GPS coordinates are required to stage streetlight evidence. Please fetch location.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append(
        'image',
        capturedBlob,
        capturedBlob instanceof File ? capturedBlob.name : 'camera_capture.jpg'
      );
      formData.append('latitude', coords.latitude.toString());
      formData.append('longitude', coords.longitude.toString());
      formData.append('gpsAccuracyMeters', coords.accuracy.toFixed(1));
      if (capturedTime) {
        formData.append('clientCapturedAt', capturedTime.toISOString());
      }

      const res = await fetch('/api/v1/evidence', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to stage evidence upload.');
      }

      setStagedEvidence(data.data.evidence);
    } catch (err: any) {
      console.error('Evidence upload error:', err);
      setUploadError(err.message || 'Failed to upload evidence. Check network connection.');
    } finally {
      setIsUploading(false);
    }
  };

  // If resident is unauthenticated, show sign-in prompt
  if (!isAuthenticated) {
    return (
      <div className="auth-gate-card">
        <Lock size={44} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
        <h2>Authentication Required</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '12px 0 24px' }}>
          To preserve cryptographic chain of custody and accountability, streetlight evidence must be staged by an authenticated resident.
        </p>
        <button
          id="btn-login-to-capture"
          className="btn-primary"
          onClick={() => onNavigate('login')}
        >
          Sign In as Resident
        </button>
      </div>
    );
  }

  // View: Successfully Staged Evidence Receipt
  if (stagedEvidence) {
    return (
      <div className="evidence-receipt-card" id="evidence-success-card">
        <div className="receipt-header">
          <div className="receipt-icon-wrap">
            <CheckCircle2 size={32} color="var(--accent-emerald)" />
          </div>
          <div>
            <span className="badge-pill-success">Evidence Staged</span>
            <h2>Image Evidence Secured</h2>
            <p className="receipt-subtitle">
              Cryptographically hashed and stored in private vault. Ready for community report attachment.
            </p>
          </div>
        </div>

        <div className="receipt-details-grid">
          <div className="receipt-item">
            <span className="receipt-label">Evidence ID (UUID)</span>
            <code className="receipt-code" id="staged-evidence-id">{stagedEvidence.id}</code>
          </div>

          <div className="receipt-item">
            <span className="receipt-label">SHA-256 Digest</span>
            <code className="receipt-hash" title={stagedEvidence.sha256Hash}>
              {stagedEvidence.sha256Hash}
            </code>
          </div>

          <div className="receipt-item">
            <span className="receipt-label">Storage Location</span>
            <span className="receipt-value flex-center gap-1">
              <ShieldCheck size={14} color="var(--accent-emerald)" />
              Private Storage (Authenticated Access Only)
            </span>
          </div>

          <div className="receipt-item">
            <span className="receipt-label">GPS Geolocation</span>
            <span className="receipt-value" id="staged-evidence-coords">
              {stagedEvidence.latitude.toFixed(6)}° N, {stagedEvidence.longitude.toFixed(6)}° E
              <span className="accuracy-chip">±{stagedEvidence.gpsAccuracyMeters || '—'}m</span>
            </span>
          </div>

          <div className="receipt-item">
            <span className="receipt-label">Macche Study Area Geofence</span>
            <span className="receipt-value">
              {stagedEvidence.isOutsideStudyArea ? (
                <span className="badge-warning-inline">
                  <AlertTriangle size={12} /> Outside Study Area ({stagedEvidence.distanceFromCenterKm} km from center)
                </span>
              ) : (
                <span className="badge-success-inline">
                  <CheckCircle2 size={12} /> Within Macche Boundary ({stagedEvidence.distanceFromCenterKm} km from center)
                </span>
              )}
            </span>
          </div>

          <div className="receipt-item">
            <span className="receipt-label">File Dimensions & Format</span>
            <span className="receipt-value">
              {stagedEvidence.widthPx && stagedEvidence.heightPx
                ? `${stagedEvidence.widthPx} × ${stagedEvidence.heightPx} px • `
                : ''}
              {stagedEvidence.mimeType} • {(stagedEvidence.fileSizeBytes / 1024).toFixed(1)} KB
            </span>
          </div>
        </div>

        {/* Authenticated image preview toggle */}
        <div className="receipt-preview-section">
          <button
            id="btn-toggle-streamed-image"
            className="btn-secondary"
            onClick={() => setIsViewingUploadedImage(!isViewingUploadedImage)}
            style={{ width: '100%', marginBottom: 12 }}
          >
            <FileImage size={16} />
            <span>{isViewingUploadedImage ? 'Hide Staged Image' : 'Verify Image from Private Storage Endpoint'}</span>
          </button>

          {isViewingUploadedImage && (
            <div className="streamed-image-container">
              <img
                src={`/api/v1/evidence/${stagedEvidence.id}/image`}
                alt="Staged Evidence Stream"
                className="streamed-image"
              />
              <p className="image-stream-note">
                <Lock size={12} /> Streamed directly from <code>/api/v1/evidence/:id/image</code> via authenticated session cookie.
              </p>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="receipt-actions">
          <button
            id="btn-continue-to-report"
            className="btn-primary"
            onClick={() => onNavigate('new-report', stagedEvidence)}
          >
            <span>Continue to Submit Report →</span>
          </button>
          <button
            id="btn-capture-another"
            className="btn-secondary"
            onClick={handleCaptureNew}
          >
            <Camera size={16} />
            <span>Retake / New Photo</span>
          </button>
          <button
            className="btn-secondary"
            onClick={() => onNavigate('resident')}
          >
            <ArrowLeft size={16} />
            <span>Dashboard</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="capture-page-container">
      {/* Page Title & Breadcrumb */}
      <div className="capture-header">
        <button
          className="btn-back-text"
          onClick={() => onNavigate('resident')}
          title="Back to Resident Dashboard"
        >
          <ArrowLeft size={16} />
          <span>Dashboard</span>
        </button>
        <h1 className="capture-title">Streetlight Evidence Capture</h1>
        <p className="capture-subtitle">
          Record optical and geospatial evidence of lighting outages or damaged infrastructure in Macche.
        </p>
      </div>

      <div className="capture-grid-layout">
        {/* Left Column: Camera Viewfinder / Preview */}
        <div className="viewfinder-card">
          {!capturedBlob ? (
            /* Active Live Viewfinder */
            <div className="viewfinder-wrapper">
              <video
                ref={videoRef}
                className="viewfinder-video"
                playsInline
                autoPlay
                muted
              />

              {/* Viewfinder HUD Overlays */}
              <div className="viewfinder-hud">
                <div className="hud-header">
                  <span className="live-badge">
                    <span className="live-dot" /> LIVE FEED
                  </span>
                  <span className="camera-facing-label">
                    {facingMode === 'environment' ? 'Rear Camera' : 'Front Camera'}
                  </span>
                </div>

                {/* Framing Reticle */}
                <div className="viewfinder-reticle">
                  <div className="reticle-corner top-left" />
                  <div className="reticle-corner top-right" />
                  <div className="reticle-corner bottom-left" />
                  <div className="reticle-corner bottom-right" />
                  <Crosshair className="reticle-center" size={28} />
                  <span className="reticle-hint">Center luminaire or damaged pole</span>
                </div>

                {/* Viewfinder Controls */}
                <div className="viewfinder-controls">
                  {/* Flip camera */}
                  <button
                    id="btn-switch-camera"
                    className="btn-hud-control"
                    onClick={switchCamera}
                    title="Switch Camera Facing"
                    aria-label="Switch Camera Facing"
                  >
                    <RotateCcw size={20} />
                  </button>

                  {/* Primary Shutter Button */}
                  <button
                    id="btn-shutter-capture"
                    className="shutter-button"
                    onClick={handleShutter}
                    disabled={!isCameraActive || isCameraLoading}
                    title="Capture Still Photo"
                    aria-label="Capture Photo"
                  >
                    <div className="shutter-inner" />
                  </button>

                  {/* Fallback File Select */}
                  <button
                    id="btn-file-fallback"
                    className="btn-hud-control"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload image from device file library"
                    aria-label="Select file fallback"
                  >
                    <Upload size={20} />
                  </button>
                </div>
              </div>

              {/* Camera Error / Permission Banner */}
              {cameraError && (
                <div className="viewfinder-error-overlay">
                  <AlertTriangle size={36} color="var(--accent-amber)" />
                  <h3>{cameraPermissionDenied ? 'Camera Permission Denied' : 'Camera Unavailable'}</h3>
                  <p>{cameraError}</p>
                  <div className="flex-row gap-2 mt-3">
                    <button className="btn-secondary" onClick={() => startCamera()}>
                      <RefreshCw size={14} /> Retry Camera
                    </button>
                    <button
                      className="btn-primary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} /> Choose Photo
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Captured Photo Preview Screen */
            <div className="preview-wrapper">
              <img
                src={capturedPreviewUrl || ''}
                alt="Captured Streetlight Preview"
                className="captured-preview-img"
              />

              <div className="preview-meta-bar">
                <span>
                  Captured {capturedTime ? capturedTime.toLocaleTimeString() : 'Just now'}
                </span>
                <span>
                  Size: {(capturedBlob.size / 1024).toFixed(1)} KB
                </span>
              </div>

              <div className="preview-actions">
                <button
                  id="btn-retake-photo"
                  className="btn-secondary"
                  onClick={handleRetake}
                  disabled={isUploading}
                >
                  <RotateCcw size={16} />
                  <span>Retake Photo</span>
                </button>

                {!isPhotoConfirmed ? (
                  <button
                    id="btn-confirm-photo"
                    className="btn-primary"
                    onClick={() => setIsPhotoConfirmed(true)}
                  >
                    <CheckCircle2 size={16} />
                    <span>Use This Photo</span>
                  </button>
                ) : (
                  <span className="badge-pill-success">
                    <CheckCircle2 size={14} /> Photo Approved
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Hidden File Input for Accessible Hardware Fallback */}
          <input
            ref={fileInputRef}
            type="file"
            id="manual-file-input"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />
        </div>

        {/* Right Column: GPS Geolocation & Evidence Staging Card */}
        <div className="evidence-panel">
          {/* GPS Card */}
          <div className="gps-card">
            <div className="gps-card-header">
              <div className="flex-center gap-2">
                <MapPin size={20} color="var(--accent-cyan)" />
                <h3 className="section-title">GPS Coordinates Evidence</h3>
              </div>
              <button
                id="btn-refresh-gps"
                className="btn-refresh"
                onClick={fetchLocation}
                disabled={isGpsLoading}
                title="Refresh GPS satellite location"
              >
                <RefreshCw size={14} className={isGpsLoading ? 'spin' : ''} />
                <span>{isGpsLoading ? 'Acquiring...' : 'Refresh GPS'}</span>
              </button>
            </div>

            {coords ? (
              <div className="gps-content">
                <div className="coords-display">
                  <div className="coord-row">
                    <span className="coord-label">Latitude</span>
                    <span className="coord-value" id="display-latitude">
                      {coords.latitude.toFixed(6)}° N
                    </span>
                  </div>
                  <div className="coord-row">
                    <span className="coord-label">Longitude</span>
                    <span className="coord-value" id="display-longitude">
                      {coords.longitude.toFixed(6)}° E
                    </span>
                  </div>
                  <div className="coord-row">
                    <span className="coord-label">Accuracy Gauge</span>
                    <span
                      className={`accuracy-badge ${
                        isPoorAccuracy ? 'poor' : 'high'
                      }`}
                      id="display-accuracy"
                    >
                      ± {coords.accuracy.toFixed(1)} metres
                    </span>
                  </div>
                </div>

                {/* Warnings / Geofence alerts */}
                {isPoorAccuracy && (
                  <div className="alert-box warning" id="gps-poor-warning">
                    <AlertTriangle size={16} />
                    <div>
                      <strong>Imprecise GPS Fix (±{coords.accuracy.toFixed(0)}m)</strong>
                      <p>
                        High satellite variance detected. Move outside trees or buildings for precise technician dispatch.
                      </p>
                    </div>
                  </div>
                )}

                {isOutsideStudyArea ? (
                  <div className="alert-box warning" id="gps-study-area-warning">
                    <Info size={16} />
                    <div>
                      <strong>Location Outside Macche Geofence</strong>
                      <p>
                        Coordinates are ~{distanceFromCenterKm} km from Macche centre (VTU study radius: {COMMUNITY_INFO.GEOFENCE_RADIUS_KM} km). Evidence can still be uploaded and will be verified by administration.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="alert-box success">
                    <CheckCircle2 size={16} />
                    <span>Location is within Macche study area perimeter ({distanceFromCenterKm} km from center).</span>
                  </div>
                )}

                {/* External map reference link */}
                <div className="osm-link-bar">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${coords.latitude}&mlon=${coords.longitude}#map=17/${coords.latitude}/${coords.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="osm-link"
                  >
                    <ExternalLink size={14} />
                    <span>Verify pin on OpenStreetMap</span>
                  </a>
                </div>
              </div>
            ) : gpsError ? (
              <div className="alert-box error" id="gps-error-box">
                <AlertTriangle size={18} />
                <div>
                  <strong>Geolocation Error</strong>
                  <p>{gpsError}</p>
                  <button className="btn-secondary btn-sm mt-2" onClick={fetchLocation}>
                    <RefreshCw size={12} /> Retry Location
                  </button>
                </div>
              </div>
            ) : (
              <div className="gps-placeholder">
                <Crosshair size={28} className="spin text-muted" />
                <p>Acquiring satellite GPS position...</p>
              </div>
            )}

            <div className="evidence-disclaimer">
              <Info size={13} />
              <span>
                Browser coordinates and timestamps represent client-submitted evidence and are marked for audit verification.
              </span>
            </div>
          </div>

          {/* Staging & Upload Confirmation Box */}
          <div className="upload-confirmation-card">
            <h3 className="section-title">Stage Evidence</h3>
            <p className="card-desc">
              Save captured streetlight photograph and GPS telemetry into secure storage. This evidence will be linked to your fault report.
            </p>

            {uploadError && (
              <div className="alert-box error mb-3" id="upload-error-box">
                <AlertTriangle size={16} />
                <span>{uploadError}</span>
              </div>
            )}

            <div className="stage-requirements-list">
              <div className={`req-item ${capturedBlob ? 'met' : 'unmet'}`}>
                <CheckCircle2 size={16} />
                <span>1. Photographic frame captured or selected</span>
              </div>
              <div className={`req-item ${isPhotoConfirmed ? 'met' : 'unmet'}`}>
                <CheckCircle2 size={16} />
                <span>2. Photo preview inspected and confirmed</span>
              </div>
              <div className={`req-item ${coords ? 'met' : 'unmet'}`}>
                <CheckCircle2 size={16} />
                <span>3. High-accuracy GPS coordinates acquired</span>
              </div>
            </div>

            <button
              id="btn-confirm-upload"
              className="btn-primary btn-upload-full"
              disabled={!capturedBlob || !isPhotoConfirmed || !coords || isUploading}
              onClick={handleUploadEvidence}
            >
              {isUploading ? (
                <>
                  <RefreshCw size={18} className="spin" />
                  <span>Staging Evidence to Secure Vault...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Confirm & Stage Evidence</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
