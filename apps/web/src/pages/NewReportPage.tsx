import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { useAuth } from '../context/AuthContext';
import {
  FaultCategory,
  EvidenceUpload,
  Report,
  Streetlight,
  FAULT_CATEGORY_LABELS,
  COMMUNITY_INFO,
  detectBelagaviLocality,
} from '@streetlight-care/shared';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Send,
  ShieldCheck,
  Moon,
  ZapOff,
  Sun,
  TrendingDown,
  HelpCircle,
  Clock,
  MapPin,
  Crosshair,
  Upload,
  RefreshCw,
  Check,
  FileText,
  AlertOctagon,
} from 'lucide-react';

interface NewReportPageProps {
  stagedEvidence: EvidenceUpload | null;
  onNavigate: (tab: string, param?: any) => void;
  initialStreetlightId?: string;
}

export const NewReportPage: React.FC<NewReportPageProps> = ({
  stagedEvidence: initialStagedEvidence,
  onNavigate,
  initialStreetlightId,
}) => {
  const { isAuthenticated } = useAuth();

  // Wizard Step: 1 = Category, 2 = Evidence, 3 = Location/Pole, 4 = Details & Review, 5 = Confirmation
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form Fields
  const [category, setCategory] = useState<FaultCategory>(FaultCategory.OUTAGE);
  const [description, setDescription] = useState<string>('');
  const [addressText, setAddressText] = useState<string>('');
  const [locality, setLocality] = useState<string>('Macche');

  // Evidence state
  const [evidence, setEvidence] = useState<EvidenceUpload | null>(initialStagedEvidence);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string | null>(
    initialStagedEvidence ? `/api/v1/evidence/${initialStagedEvidence.id}/image` : null
  );
  const [qualityGuidance, setQualityGuidance] = useState<{
    suitableForAnalysis: boolean;
    warnings: string[];
    additionalEvidenceRecommended: boolean;
  } | null>(null);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState<boolean>(false);
  const [evidenceUploadError, setEvidenceUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Location & Map State
  const [latitude, setLatitude] = useState<number>(
    initialStagedEvidence?.latitude || COMMUNITY_INFO.DEFAULT_LATITUDE
  );
  const [longitude, setLongitude] = useState<number>(
    initialStagedEvidence?.longitude || COMMUNITY_INFO.DEFAULT_LONGITUDE
  );
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(
    initialStagedEvidence?.gpsAccuracyMeters || 5
  );
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationStatus, setLocationStatus] = useState<string>('Defaulting to Belagavi area');

  // Streetlight Assets & Linking State
  const [streetlights, setStreetlights] = useState<Streetlight[]>([]);
  const [selectedPoleId, setSelectedPoleId] = useState<string>(initialStreetlightId || '');
  const [isUnregisteredPole, setIsUnregisteredPole] = useState<boolean>(!initialStreetlightId);
  const [nearbyPoles, setNearbyPoles] = useState<Array<{ pole: Streetlight; distanceM: number }>>([]);
  const [isAmbiguousNearby, setIsAmbiguousNearby] = useState<boolean>(false);

  // Mini-map leaflet ref
  const miniMapContainerRef = useRef<HTMLDivElement | null>(null);
  const miniMapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<Report | null>(null);

  // Category Icon helper
  const getCategoryIcon = (cat: FaultCategory) => {
    switch (cat) {
      case FaultCategory.OUTAGE:
        return <Moon size={22} />;
      case FaultCategory.FLICKERING:
        return <ZapOff size={22} />;
      case FaultCategory.BROKEN_FIXTURE:
        return <AlertTriangle size={22} />;
      case FaultCategory.DAY_BURNING:
        return <Sun size={22} />;
      case FaultCategory.EXPOSED_WIRING:
        return <AlertOctagon size={22} color="var(--accent-amber)" />;
      case FaultCategory.POLE_DAMAGE:
        return <TrendingDown size={22} color="var(--accent-amber)" />;
      default:
        return <HelpCircle size={22} />;
    }
  };

  // Fetch registered streetlights on mount
  useEffect(() => {
    const loadStreetlights = async () => {
      try {
        const res = await fetch('/api/v1/streetlights');
        const json = await res.json();
        if (res.ok && json.success) {
          setStreetlights(json.data.streetlights || []);
        }
      } catch (err) {
        console.warn('Could not load streetlights for mini-map:', err);
      }
    };
    loadStreetlights();
  }, []);

  // Compute distance between two coordinates in meters (Haversine)
  const computeDistanceMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  // Recalculate nearby poles whenever coordinates or streetlights change
  useEffect(() => {
    if (!streetlights.length) return;

    const nearby = streetlights
      .map((pole) => ({
        pole,
        distanceM: computeDistanceMeters(latitude, longitude, pole.latitude, pole.longitude),
      }))
      .filter((item) => item.distanceM <= 75)
      .sort((a, b) => a.distanceM - b.distanceM);

    setNearbyPoles(nearby);

    // Detect if ambiguous: 2 or more poles within 75m and difference <= 15m
    if (nearby.length >= 2 && Math.abs(nearby[0].distanceM - nearby[1].distanceM) <= 15) {
      setIsAmbiguousNearby(true);
    } else {
      setIsAmbiguousNearby(false);
    }

    // Auto-select nearest if not manually chosen and unambiguous
    if (nearby.length > 0 && !selectedPoleId && !isUnregisteredPole) {
      if (nearby.length === 1 || Math.abs(nearby[0].distanceM - (nearby[1]?.distanceM || 999)) > 15) {
        setSelectedPoleId(nearby[0].pole.id);
        setIsUnregisteredPole(false);
      }
    }

    // Detect locality automatically from coordinates
    const detected = detectBelagaviLocality(latitude, longitude);
    if (detected && detected !== 'Other Belagavi Area') {
      setLocality(detected);
    }
  }, [latitude, longitude, streetlights]);

  // Mini-map initialization in Step 3
  useEffect(() => {
    if (currentStep !== 3 || !miniMapContainerRef.current) return;

    if (!miniMapRef.current) {
      const map = L.map(miniMapContainerRef.current, {
        center: [latitude, longitude],
        zoom: 16,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors | Belagavi',
        maxZoom: 19,
      }).addTo(map);

      // Draggable complaint pin
      const marker = L.marker([latitude, longitude], {
        draggable: true,
      }).addTo(map);

      marker.bindPopup('Drag pin to exact streetlight location').openPopup();

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setLatitude(Number(pos.lat.toFixed(6)));
        setLongitude(Number(pos.lng.toFixed(6)));
      });

      // Click on map to reposition marker
      map.on('click', (e: L.LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        setLatitude(Number(e.latlng.lat.toFixed(6)));
        setLongitude(Number(e.latlng.lng.toFixed(6)));
      });

      miniMapRef.current = map;
      markerRef.current = marker;

      // Invalidate size once rendered
      setTimeout(() => map.invalidateSize(), 200);
    } else {
      miniMapRef.current.setView([latitude, longitude], 16);
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude]);
      }
      setTimeout(() => miniMapRef.current?.invalidateSize(), 150);
    }

    return () => {
      // Keep instance across tab switches unless step unmounts
    };
  }, [currentStep]);

  // Update marker position when coordinates change programmatically
  useEffect(() => {
    if (miniMapRef.current && markerRef.current) {
      markerRef.current.setLatLng([latitude, longitude]);
      miniMapRef.current.panTo([latitude, longitude]);
    }
  }, [latitude, longitude]);

  // Browser GPS Location Action
  const handleFetchCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setLocationStatus('Acquiring high-accuracy GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);

        setLatitude(lat);
        setLongitude(lng);
        setGpsAccuracy(acc);
        setLocationStatus(`GPS locked (Accuracy: ±${acc}m)`);
      },
      (err) => {
        setIsLocating(false);
        setLocationStatus(`GPS error: ${err.message}. Using manual pin.`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  // Inline photo file upload handler (for Step 2)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingEvidence(true);
    setEvidenceUploadError(null);

    const formData = new FormData();
    formData.append('image', file);
    formData.append('latitude', latitude.toString());
    formData.append('longitude', longitude.toString());
    formData.append('accuracy', (gpsAccuracy || 5).toString());
    formData.append('capturedAt', new Date().toISOString());

    try {
      const res = await fetch('/api/v1/evidence', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to upload photo evidence.');
      }

      setEvidence(data.data.evidence);
      setQualityGuidance(data.data.qualityGuidance || null);
      setEvidencePreviewUrl(URL.createObjectURL(file));
      setLatitude(data.data.evidence.latitude);
      setLongitude(data.data.evidence.longitude);
      setGpsAccuracy(data.data.evidence.gpsAccuracyMeters || 5);
    } catch (err: any) {
      console.error('Evidence upload error:', err);
      setEvidenceUploadError(err.message || 'Error uploading evidence.');
    } finally {
      setIsUploadingEvidence(false);
    }
  };

  // Final Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!evidence) {
      setSubmitError('A verified photograph evidence is required.');
      setCurrentStep(2);
      return;
    }

    if (description.trim().length < 5) {
      setSubmitError('Please enter at least 5 characters describing the defect.');
      setCurrentStep(4);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/v1/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category,
          description: description.trim(),
          evidenceId: evidence.id,
          addressText: addressText.trim() ? `${locality} — ${addressText.trim()}` : locality,
          streetlightId: !isUnregisteredPole && selectedPoleId ? selectedPoleId : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to register report with municipal ledger.');
      }

      setSubmittedReport(data.data.report);
      setCurrentStep(5);
    } catch (err: any) {
      console.error('Report submission error:', err);
      setSubmitError(err.message || 'An error occurred while submitting your report.');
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
          Residents must be logged into their verified citizen account to submit community streetlight complaints.
        </p>
        <button className="btn-primary" onClick={() => onNavigate('login')}>
          Sign In as Resident
        </button>
      </div>
    );
  }

  // Step 5: Success Screen
  if (submittedReport && currentStep === 5) {
    return (
      <div className="report-success-card" id="report-success-screen">
        <div className="success-badge-icon">
          <CheckCircle2 size={44} color="var(--accent-emerald)" />
        </div>
        <span className="badge-pill-success">Complaint Registered</span>
        <h2 className="success-heading">Streetlight Fault Report Submitted!</h2>
        <p className="success-desc">
          Your complaint has been permanently committed to the Belagavi municipal civic ledger. Automated AI triage and field dispatch have been queued.
        </p>

        <div className="report-code-banner">
          <span className="code-label">Complaint Tracking Code</span>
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
            <span className="summary-label">Locality / Ward</span>
            <span className="summary-val">{submittedReport.wardVillage || locality}</span>
          </div>
          {submittedReport.streetlightId && (
            <div className="summary-item">
              <span className="summary-label">Linked Streetlight Asset</span>
              <span className="summary-val font-mono text-cyan">
                {streetlights.find((s) => s.id === submittedReport.streetlightId)?.poleNumber || 'Linked Pole'}
              </span>
            </div>
          )}
        </div>

        <div className="alert-box success mt-4">
          <Clock size={16} color="var(--accent-emerald)" />
          <span>Automated AI verification job initiated. You will receive notifications as technicians review and resolve this fault.</span>
        </div>

        <div className="success-actions mt-4">
          <button
            id="btn-view-report-details"
            className="btn-primary"
            onClick={() => onNavigate('report-detail', submittedReport.id)}
          >
            <Clock size={16} />
            <span>Track Complaint Timeline</span>
          </button>
          <button
            id="btn-go-to-my-reports"
            className="btn-secondary"
            onClick={() => onNavigate('reports')}
          >
            <FileText size={16} />
            <span>Go to My Complaints</span>
          </button>
          <button
            id="btn-view-on-map"
            className="btn-secondary"
            onClick={() => onNavigate('map')}
          >
            <MapPin size={16} />
            <span>View on Belagavi Map</span>
          </button>
        </div>
      </div>
    );
  }

  const isHazardousCategory =
    category === FaultCategory.EXPOSED_WIRING || category === FaultCategory.POLE_DAMAGE;

  return (
    <div className="new-report-container">
      {/* Header */}
      <div className="new-report-header flex-between flex-wrap gap-2">
        <div>
          <button
            className="btn-back-text"
            onClick={() => onNavigate('resident')}
            title="Back to Dashboard"
          >
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </button>
          <h1 className="page-title mt-1">Report Streetlight Fault</h1>
          <p className="page-subtitle">
            5-Step civic fault reporting wizard for Belagavi City Corporation (CCB)
          </p>
        </div>
      </div>

      {/* Stepper Progress Bar */}
      <div className="wizard-stepper-bar">
        {[
          { step: 1, label: 'Category' },
          { step: 2, label: 'Evidence' },
          { step: 3, label: 'Location & Pole' },
          { step: 4, label: 'Review & Submit' },
        ].map((item) => (
          <div
            key={item.step}
            className={`wizard-step-node ${currentStep === item.step ? 'active' : ''} ${currentStep > item.step ? 'completed' : ''
              }`}
            onClick={() => {
              // Allow jumping back to earlier steps
              if (item.step < currentStep) setCurrentStep(item.step);
            }}
          >
            <div className="step-circle">
              {currentStep > item.step ? <Check size={14} /> : item.step}
            </div>
            <span className="step-node-label">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Electrical Hazard Safety Warning Banner */}
      {isHazardousCategory && (
        <div className="hazard-warning-banner" role="alert">
          <AlertOctagon size={24} color="#f59e0b" style={{ flexShrink: 0 }} />
          <div>
            <strong>ELECTRICAL HAZARD SAFETY WARNING:</strong>
            <p>
              Never touch fallen poles or exposed wires. Maintain at least 10 meters distance. If active arcing, smoke, or danger to pedestrians exists, alert local emergency electrical crews immediately.
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="alert-box error mt-3">
          <AlertTriangle size={18} />
          <span>{submitError}</span>
        </div>
      )}

      {/* STEP 1: FAULT CATEGORY */}
      {currentStep === 1 && (
        <div className="wizard-step-content">
          <div className="step-instruction-box">
            <h3>Step 1: Select Fault Category</h3>
            <p className="text-muted text-sm">
              Identify the primary issue observed with the streetlight luminaire, wiring, or physical pole.
            </p>
          </div>

          <div className="category-grid mt-4">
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

          <div className="wizard-nav-actions mt-5 flex-between">
            <button className="btn-secondary" onClick={() => onNavigate('resident')}>
              Cancel
            </button>
            <button className="btn-primary" onClick={() => setCurrentStep(2)}>
              <span>Next: Attach Evidence</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: EVIDENCE CAPTURE / UPLOAD */}
      {currentStep === 2 && (
        <div className="wizard-step-content">
          <div className="step-instruction-box">
            <h3>Step 2: Capture or Upload Photo Evidence</h3>
            <p className="text-muted text-sm">
              A clear photo of the streetlight defect is required to verify the fault and prevent fraudulent submissions.
            </p>
          </div>

          {evidence ? (
            <div className="evidence-staged-box mt-4">
              <div className="flex-center gap-3">
                <div className="evidence-thumb-container" style={{ maxWidth: '240px' }}>
                  <img
                    src={evidencePreviewUrl || `/api/v1/evidence/${evidence.id}/image`}
                    alt="Staged Evidence"
                    className="evidence-thumb"
                  />
                  <span className="badge-thumb-verified">
                    <ShieldCheck size={12} /> Staged in Vault
                  </span>
                </div>

                <div className="evidence-staged-details flex-1">
                  <div className="flex-center gap-2 text-emerald">
                    <CheckCircle2 size={18} color="var(--accent-emerald)" />
                    <strong style={{ color: 'var(--accent-emerald)' }}>Photograph Staged Successfully</strong>
                  </div>

                  <div className="meta-list-compact mt-2 text-xs">
                    <div>
                      <span className="text-muted">GPS Telemetry:</span>{' '}
                      <span className="font-mono">{evidence.latitude.toFixed(6)}° N, {evidence.longitude.toFixed(6)}° E</span>
                    </div>
                    <div>
                      <span className="text-muted">Accuracy:</span> ±{evidence.gpsAccuracyMeters || 5}m
                    </div>
                    <div>
                      <span className="text-muted">SHA-256 Digest:</span>{' '}
                      <code className="text-xs">{evidence.sha256Hash?.substring(0, 16)}...</code>
                    </div>
                  </div>

                  <div className="flex-center gap-2 mt-3">
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setEvidence(null);
                        setQualityGuidance(null);
                        setEvidencePreviewUrl(null);
                      }}
                    >
                      <RefreshCw size={14} />
                      <span>Replace Photo</span>
                    </button>
                    <button
                      className="btn-secondary btn-sm"
                      onClick={() => onNavigate('capture')}
                    >
                      <Camera size={14} />
                      <span>Use Full Viewfinder</span>
                    </button>
                  </div>
                </div>
              </div>

              {qualityGuidance && (qualityGuidance.warnings.length > 0 || qualityGuidance.additionalEvidenceRecommended) && (
                <div
                  id="resident-quality-guidance-banner"
                  className="alert-box mt-3"
                  style={{
                    background: 'rgba(245, 158, 11, 0.1)',
                    borderColor: 'rgba(245, 158, 11, 0.45)',
                    color: '#fde68a',
                    fontSize: '0.82rem',
                  }}
                >
                  <AlertTriangle size={18} color="#f59e0b" />
                  <div>
                    <strong>Photo Quality Advisory (Urgent reports can still be submitted):</strong>
                    <ul style={{ margin: '4px 0 0 16px' }}>
                      {qualityGuidance.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                      <li>Include the full streetlight pole from a safe public distance when possible. Never approach exposed wires.</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="upload-dropzone mt-4">
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />

              <div className="dropzone-inner text-center">
                <Camera size={44} color="var(--accent-cyan)" style={{ marginBottom: 12 }} />
                <h4>Provide Fault Photograph</h4>
                <p className="text-muted text-sm" style={{ maxWidth: 400, margin: '8px auto 16px' }}>
                  Snap a photo using your mobile device camera, or upload an image file from storage.
                </p>

                {evidenceUploadError && (
                  <div className="alert-box error mb-3" style={{ maxWidth: 440, margin: '0 auto 16px' }}>
                    <AlertTriangle size={16} />
                    <span>{evidenceUploadError}</span>
                  </div>
                )}

                <div className="flex-center gap-2 justify-center flex-wrap">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isUploadingEvidence}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isUploadingEvidence ? (
                      <>
                        <div className="spinner-sm" />
                        <span>Uploading Evidence...</span>
                      </>
                    ) : (
                      <>
                        <Upload size={16} />
                        <span>Upload or Capture Photo</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onNavigate('capture')}
                  >
                    <Camera size={16} />
                    <span>Open Live Viewfinder</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="wizard-nav-actions mt-5 flex-between">
            <button className="btn-secondary" onClick={() => setCurrentStep(1)}>
              <ArrowLeft size={16} />
              <span>Back: Category</span>
            </button>
            <button
              className="btn-primary"
              disabled={!evidence || isUploadingEvidence}
              onClick={() => setCurrentStep(3)}
            >
              <span>Next: Pinpoint Location</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: LOCATION & STREETLIGHT PINPOINT */}
      {currentStep === 3 && (
        <div className="wizard-step-content">
          <div className="step-instruction-box">
            <h3>Step 3: Pinpoint Location & Streetlight Asset</h3>
            <p className="text-muted text-sm">
              Confirm your exact GPS coordinates and match the complaint to a registered Belagavi streetlight pole.
            </p>
          </div>

          <div className="location-toolbar flex-between flex-wrap gap-2 mt-3">
            <button
              type="button"
              className="btn-secondary btn-sm flex-center gap-1"
              onClick={handleFetchCurrentLocation}
              disabled={isLocating}
            >
              <Crosshair size={14} className={isLocating ? 'spin' : ''} />
              <span>{isLocating ? 'Acquiring GPS...' : 'Use Current Device GPS'}</span>
            </button>

            <span className="location-status-text text-xs text-muted">
              {locationStatus}
            </span>
          </div>

          {/* Interactive Mini-Map */}
          <div className="mini-map-card mt-3">
            <div
              ref={miniMapContainerRef}
              style={{ width: '100%', height: '280px', borderRadius: '12px' }}
            />
            <div className="mini-map-meta flex-between p-2 text-xs font-mono">
              <span>
                Coordinates: {latitude.toFixed(6)}° N, {longitude.toFixed(6)}° E
              </span>
              <span>Accuracy: ±{gpsAccuracy || 5}m</span>
            </div>
          </div>

          {/* Ambiguity Alert if multiple poles within 75m */}
          {isAmbiguousNearby && (
            <div className="alert-box warning mt-3">
              <AlertTriangle size={18} color="var(--accent-amber)" />
              <div>
                <strong>Multiple Streetlights Detected Nearby</strong>
                <p className="text-xs">
                  Several poles exist within 75 meters. Please select the specific streetlight pole below to ensure accurate dispatch.
                </p>
              </div>
            </div>
          )}

          {/* Nearby Poles Matcher */}
          <div className="nearby-poles-card mt-3">
            <h4 className="text-sm font-semibold mb-2">Streetlight Pole Linking</h4>

            <div className="pole-selection-options">
              {nearbyPoles.length > 0 && (
                <div className="nearby-list">
                  <span className="text-xs text-muted block mb-2">Registered poles within 75m:</span>
                  {nearbyPoles.map(({ pole, distanceM }) => {
                    const isSelected = selectedPoleId === pole.id && !isUnregisteredPole;
                    return (
                      <div
                        key={pole.id}
                        className={`pole-select-row flex-between ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedPoleId(pole.id);
                          setIsUnregisteredPole(false);
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="flex-center gap-2">
                          <input
                            type="radio"
                            name="selectedPole"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedPoleId(pole.id);
                              setIsUnregisteredPole(false);
                            }}
                          />
                          <div>
                            <strong className="font-mono text-sm">{pole.poleNumber}</strong>
                            <span className="text-xs text-muted block">
                              {pole.locality} • {pole.lampType || pole.poleType || 'LED Streetlight'}
                            </span>
                          </div>
                        </div>
                        <span className="distance-badge font-mono text-xs">
                          ~{distanceM}m away
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Option to report unregistered pole */}
              <div
                className={`pole-select-row flex-between mt-2 ${isUnregisteredPole ? 'selected' : ''}`}
                onClick={() => {
                  setIsUnregisteredPole(true);
                  setSelectedPoleId('');
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="flex-center gap-2">
                  <input
                    type="radio"
                    name="selectedPole"
                    checked={isUnregisteredPole}
                    onChange={() => {
                      setIsUnregisteredPole(true);
                      setSelectedPoleId('');
                    }}
                  />
                  <div>
                    <strong className="text-sm">Unregistered / Unnumbered Pole</strong>
                    <span className="text-xs text-muted block">
                      The faulty pole has no visible ID or is missing from the municipal database
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="wizard-nav-actions mt-5 flex-between">
            <button className="btn-secondary" onClick={() => setCurrentStep(2)}>
              <ArrowLeft size={16} />
              <span>Back: Evidence</span>
            </button>
            <button className="btn-primary" onClick={() => setCurrentStep(4)}>
              <span>Next: Details & Review</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: DETAILS & REVIEW */}
      {currentStep === 4 && (
        <form onSubmit={handleSubmit} className="wizard-step-content">
          <div className="step-instruction-box">
            <h3>Step 4: Describe Fault & Review Summary</h3>
            <p className="text-muted text-sm">
              Provide context for field maintenance crews and review all information before submitting.
            </p>
          </div>

          <div className="form-grid-layout mt-4">
            {/* Left: Input Form */}
            <div className="report-form-col">
              {/* Description */}
              <div className="form-group">
                <label className="form-label" htmlFor="report-description">
                  Defect Description *
                </label>
                <textarea
                  id="report-description"
                  className="form-textarea"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="E.g., Streetlight fixture is completely off since Monday. Junction box door is slightly open but wires seem inside."
                  required
                />
                <div className="field-hint flex-between text-xs mt-1">
                  <span>Minimum 5 characters. Be descriptive regarding surroundings.</span>
                  <span>{description.length}/1000</span>
                </div>
              </div>

              {/* Locality Selector */}
              <div className="form-group mt-3">
                <label className="form-label" htmlFor="report-locality">
                  Locality / Ward in Belagavi *
                </label>
                <select
                  id="report-locality"
                  className="form-select"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                >
                  <option value="Macche">Macche (VTU / Community Area)</option>
                  <option value="Tilakwadi">Tilakwadi</option>
                  <option value="Shahapur">Shahapur</option>
                  <option value="Camp">Belagavi Camp</option>
                  <option value="Vadgaon">Vadgaon</option>
                  <option value="Angol">Angol</option>
                  <option value="Hindwadi">Hindwadi</option>
                  <option value="Belagavi North">Belagavi North</option>
                  <option value="Belagavi South">Belagavi South</option>
                  <option value="Khasbag">Khasbag</option>
                  <option value="Other Belagavi Area">Other Belagavi Locality</option>
                </select>
              </div>

              {/* Street Landmark */}
              <div className="form-group mt-3">
                <label className="form-label" htmlFor="report-address">
                  Street Landmark / Nearby Cross (Optional)
                </label>
                <input
                  id="report-address"
                  type="text"
                  className="form-input"
                  value={addressText}
                  onChange={(e) => setAddressText(e.target.value)}
                  placeholder="E.g., 3rd Cross, near Government High School water tank"
                />
              </div>
            </div>

            {/* Right: Summary Card */}
            <div className="report-summary-col">
              <div className="summary-review-card">
                <h4 className="text-sm font-semibold mb-3 flex-center gap-2">
                  <ShieldCheck size={16} color="var(--accent-cyan)" />
                  <span>Complaint Summary</span>
                </h4>

                {evidencePreviewUrl && (
                  <div className="summary-thumb mb-3">
                    <img
                      src={evidencePreviewUrl}
                      alt="Fault photo"
                      style={{ width: '100%', height: '140px', objectFit: 'cover', borderRadius: '8px' }}
                    />
                  </div>
                )}

                <div className="summary-meta-table text-xs">
                  <div className="meta-table-row flex-between py-1">
                    <span className="text-muted">Category:</span>
                    <strong>{FAULT_CATEGORY_LABELS[category]?.title || category}</strong>
                  </div>
                  <div className="meta-table-row flex-between py-1">
                    <span className="text-muted">Locality:</span>
                    <span>{locality}</span>
                  </div>
                  <div className="meta-table-row flex-between py-1">
                    <span className="text-muted">Streetlight:</span>
                    <span className="font-mono">
                      {isUnregisteredPole
                        ? 'Unregistered Pole'
                        : streetlights.find((s) => s.id === selectedPoleId)?.poleNumber || 'Nearest Pole'}
                    </span>
                  </div>
                  <div className="meta-table-row flex-between py-1">
                    <span className="text-muted">Coordinates:</span>
                    <span className="font-mono">{latitude.toFixed(5)}°, {longitude.toFixed(5)}°</span>
                  </div>
                </div>

                <div className="summary-disclaimer mt-3 text-xs text-muted">
                  By submitting, you certify that this complaint represents an authentic physical fault in Belagavi.
                </div>
              </div>
            </div>
          </div>

          <div className="wizard-nav-actions mt-5 flex-between">
            <button type="button" className="btn-secondary" onClick={() => setCurrentStep(3)}>
              <ArrowLeft size={16} />
              <span>Back: Location</span>
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting || description.trim().length < 5}
              id="btn-submit-report-wizard"
            >
              {isSubmitting ? (
                <>
                  <div className="spinner-sm" />
                  <span>Submitting Complaint...</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>Confirm & Submit Complaint</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
