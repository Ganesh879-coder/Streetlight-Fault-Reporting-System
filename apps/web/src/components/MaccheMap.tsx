import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import {
  Report,
  ReportStatus,
  FaultCategory,
  COMMUNITY_INFO,
  REPORT_STATUS_LABELS,
  FAULT_CATEGORY_LABELS,
  isAllowedStatusTransition,
} from '@streetlight-care/shared';
import {
  MapPin,
  Filter,
  Maximize2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  ExternalLink,
  Edit3,
  Check,
} from 'lucide-react';

interface MaccheMapProps {
  reports: Report[];
  onSelectReport?: (report: Report) => void;
  onUpdateStatus?: (report: Report) => void;
  onResolveReport?: (report: Report) => void;
  height?: string;
}

export const MaccheMap: React.FC<MaccheMapProps> = ({
  reports,
  onSelectReport,
  onUpdateStatus,
  onResolveReport,
  height = '580px',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // Map Filter State
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [activeReport, setActiveReport] = useState<Report | null>(null);
  const [tileError, setTileError] = useState<boolean>(false);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return; // Prevent double init

    const map = L.map(mapContainerRef.current, {
      center: [COMMUNITY_INFO.DEFAULT_LATITUDE, COMMUNITY_INFO.DEFAULT_LONGITUDE],
      zoom: 14,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // OpenStreetMap dark/civic styled tiles with error detection
    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Macche Ward Belagavi',
      maxZoom: 19,
    });
    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.addTo(map);

    // Add Macche Study Area Geofence Boundary Circle
    L.circle([COMMUNITY_INFO.DEFAULT_LATITUDE, COMMUNITY_INFO.DEFAULT_LONGITUDE], {
      radius: 1200,
      color: '#0ea5e9',
      fillColor: '#0ea5e9',
      fillOpacity: 0.06,
      weight: 1.5,
      dashArray: '4, 8',
    }).addTo(map);

    // Markers layer group
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;
    mapInstanceRef.current = map;

    // Resizing & layout invalidation handling
    const resizeTimer = setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 150);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      clearTimeout(resizeTimer);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Filter reports memoized by filter criteria to avoid recreating markers on drawer open/close
  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      if (statusFilter === 'PENDING') {
        if (
          rep.status !== ReportStatus.SUBMITTED &&
          rep.status !== ReportStatus.PENDING_VERIFICATION &&
          rep.status !== ReportStatus.AI_REVIEW
        ) {
          return false;
        }
      } else if (statusFilter === 'ACTIVE') {
        if (rep.status !== ReportStatus.VERIFIED && rep.status !== ReportStatus.IN_PROGRESS) {
          return false;
        }
      } else if (statusFilter === 'RESOLVED') {
        if (rep.status !== ReportStatus.RESOLVED) return false;
      } else if (statusFilter === 'HAZARD') {
        if (
          (rep.category !== FaultCategory.EXPOSED_WIRING &&
            rep.category !== FaultCategory.POLE_DAMAGE) ||
          rep.status === ReportStatus.RESOLVED
        ) {
          return false;
        }
      }

      if (categoryFilter !== 'ALL' && rep.category !== categoryFilter) {
        return false;
      }

      return true;
    });
  }, [reports, statusFilter, categoryFilter]);

  // Render Markers on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    // Safely filter reports with valid geographic coordinates
    const validReports = filteredReports.filter((rep) => {
      if (!rep || rep.latitude === undefined || rep.longitude === undefined || rep.latitude === null || rep.longitude === null) {
        return false;
      }
      const lat = Number(rep.latitude);
      const lng = Number(rep.longitude);
      return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
    });

    validReports.forEach((rep) => {
      const lat = Number(rep.latitude);
      const lng = Number(rep.longitude);

      const isCritical =
        (rep.category === FaultCategory.EXPOSED_WIRING ||
          rep.category === FaultCategory.POLE_DAMAGE) &&
        rep.status !== ReportStatus.RESOLVED;

      const isResolved = rep.status === ReportStatus.RESOLVED;
      const isInProgress =
        rep.status === ReportStatus.IN_PROGRESS || rep.status === ReportStatus.VERIFIED;

      const pinColor = isCritical
        ? '#ef4444'
        : isResolved
        ? '#10b981'
        : isInProgress
        ? '#3b82f6'
        : '#0ea5e9';

      const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `
          <div class="marker-pin-wrapper ${isCritical ? 'marker-critical-pulse' : ''}">
            <div class="marker-bubble" style="background-color: ${pinColor}; border-color: ${pinColor};">
              <span class="marker-symbol">${
                isResolved ? '✓' : isCritical ? '!' : '⚡'
              }</span>
            </div>
            <div class="marker-tail" style="border-top-color: ${pinColor};"></div>
          </div>
        `,
        iconSize: [32, 40],
        iconAnchor: [16, 40],
        popupAnchor: [0, -36],
      });

      const marker = L.marker([lat, lng], { icon: customIcon });

      const statusMeta = REPORT_STATUS_LABELS[rep.status] || {
        label: rep.status,
        color: '#0ea5e9',
      };
      const catMeta = FAULT_CATEGORY_LABELS[rep.category] || { title: rep.category };

      const popupContent = document.createElement('div');
      popupContent.className = 'map-popup-card';
      popupContent.innerHTML = `
        <div class="popup-header">
          <span class="popup-code">${rep.reportCode}</span>
          <span class="popup-status" style="color: ${statusMeta.color}; background-color: ${statusMeta.color}18; border-color: ${statusMeta.color}35;">
            ${statusMeta.label}
          </span>
        </div>
        <div class="popup-category">${catMeta.title}</div>
        <p class="popup-desc">${rep.description.length > 80 ? rep.description.substring(0, 80) + '...' : rep.description}</p>
        ${
          rep.addressText
            ? `<div class="popup-landmark">📍 <strong>${rep.addressText}</strong></div>`
            : ''
        }
        ${
          rep.imageUrl
            ? `<div class="popup-img-wrap"><img src="${rep.imageUrl}" class="popup-thumb" alt="Fault photo" /></div>`
            : ''
        }
        <div class="popup-coords font-mono">${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E</div>
        <div class="popup-actions-bar">
          <button class="popup-btn popup-btn-inspect" id="map-popup-inspect-${rep.id}">Inspect Details</button>
          <button class="popup-btn popup-btn-status" id="map-popup-update-${rep.id}">Update Status</button>
        </div>
      `;

      // Wire popup button events
      marker.bindPopup(popupContent, { maxWidth: 300, minWidth: 260 });

      marker.on('click', () => {
        setActiveReport(rep);
      });

      marker.on('popupopen', () => {
        const btnInspect = document.getElementById(`map-popup-inspect-${rep.id}`);
        if (btnInspect) {
          btnInspect.onclick = () => {
            if (onSelectReport) onSelectReport(rep);
          };
        }
        const btnUpdate = document.getElementById(`map-popup-update-${rep.id}`);
        if (btnUpdate) {
          btnUpdate.onclick = () => {
            if (onUpdateStatus) onUpdateStatus(rep);
          };
        }
      });

      markersLayer.addLayer(marker);
    });
  }, [filteredReports, onSelectReport, onUpdateStatus, onResolveReport]);

  const recenterMap = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(
        [COMMUNITY_INFO.DEFAULT_LATITUDE, COMMUNITY_INFO.DEFAULT_LONGITUDE],
        14,
        { animate: true }
      );
    }
  };

  const criticalCount = reports.filter(
    (r) =>
      (r.category === FaultCategory.EXPOSED_WIRING || r.category === FaultCategory.POLE_DAMAGE) &&
      r.status !== ReportStatus.RESOLVED
  ).length;

  const validFilteredReportsCount = filteredReports.filter((rep) => {
    if (!rep || rep.latitude === undefined || rep.longitude === undefined || rep.latitude === null || rep.longitude === null) {
      return false;
    }
    const lat = Number(rep.latitude);
    const lng = Number(rep.longitude);
    return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }).length;

  return (
    <div className="macche-map-wrapper">
      {/* Map Control Toolbar */}
      <div className="map-toolbar-bar">
        <div className="map-filter-group">
          <span className="map-toolbar-label">
            <Filter size={13} />
            <span>Map Filter:</span>
          </span>
          <button
            className={`map-filter-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
          >
            All Pins ({reports.length})
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'PENDING' ? 'active' : ''}`}
            onClick={() => setStatusFilter('PENDING')}
          >
            <Clock size={12} />
            Pending Triage
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'ACTIVE' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ACTIVE')}
          >
            <Layers size={12} />
            In Progress
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'RESOLVED' ? 'active' : ''}`}
            onClick={() => setStatusFilter('RESOLVED')}
          >
            <CheckCircle2 size={12} />
            Resolved
          </button>
          {criticalCount > 0 && (
            <button
              className={`map-filter-btn btn-hazard-filter ${statusFilter === 'HAZARD' ? 'active' : ''}`}
              onClick={() => setStatusFilter('HAZARD')}
            >
              <AlertTriangle size={12} />
              Hazards ({criticalCount})
            </button>
          )}
        </div>

        <div className="map-toolbar-right flex-center gap-2">
          <select
            className="map-category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {Object.entries(FAULT_CATEGORY_LABELS).map(([catKey, meta]) => (
              <option key={catKey} value={catKey}>
                {meta.title}
              </option>
            ))}
          </select>

          <button
            className="btn-action-sm"
            onClick={recenterMap}
            title="Recenter map on Macche center"
          >
            <Maximize2 size={13} />
            <span>Recenter Macche</span>
          </button>
        </div>
      </div>

      {/* Main Map Box */}
      <div className="map-view-container" style={{ height, minHeight: '380px' }}>
        <div
          ref={mapContainerRef}
          id="macche-leaflet-map"
          style={{ width: '100%', height: '100%', minHeight: '380px', borderRadius: 'var(--radius-lg)' }}
        />

        {/* Tile Provider Warning Overlay */}
        {tileError && (
          <div className="map-tile-warning-overlay" role="status">
            <span>Tile network request degraded. Interactive fault markers and Macche geofence active.</span>
          </div>
        )}

        {/* Empty Markers State Overlay */}
        {validFilteredReportsCount === 0 && (
          <div className="map-empty-overlay" id="map-empty-reports-notice">
            <MapPin size={16} color="var(--accent-cyan)" />
            <span>No reports with valid GPS coordinates match this filter. Base ward map active.</span>
          </div>
        )}

        {/* Selected Pin Side Drawer */}
        {activeReport && (
          <div className="map-selected-drawer animate-fade-in" id="map-selected-report-card">
            <div className="drawer-header flex-between">
              <span className="code-text-mono">{activeReport.reportCode}</span>
              <button
                className="btn-close-sm"
                onClick={() => setActiveReport(null)}
                aria-label="Close inspector"
              >
                ✕
              </button>
            </div>
            <div className="drawer-body mt-2">
              <div className="flex-center gap-2 mb-2">
                <span className="badge-category-mini">
                  {FAULT_CATEGORY_LABELS[activeReport.category]?.title}
                </span>
                <span
                  className="status-pill-sm"
                  style={{
                    color: REPORT_STATUS_LABELS[activeReport.status]?.color || '#0ea5e9',
                  }}
                >
                  {REPORT_STATUS_LABELS[activeReport.status]?.label}
                </span>
              </div>
              <p className="drawer-desc">{activeReport.description}</p>
              {activeReport.addressText && (
                <div className="drawer-meta mt-1">
                  <MapPin size={12} />
                  <span>{activeReport.addressText}</span>
                </div>
              )}
              {activeReport.imageUrl && (
                <div className="drawer-img-wrap mt-2">
                  <img
                    src={activeReport.imageUrl}
                    alt="Fault thumbnail"
                    className="drawer-thumb"
                  />
                </div>
              )}
              <div className="drawer-coords font-mono text-xs mt-2">
                {Number(activeReport.latitude).toFixed(6)}° N, {Number(activeReport.longitude).toFixed(6)}° E
              </div>
            </div>
            <div className="drawer-actions mt-3 flex-between">
              <button
                className="btn-action-sm"
                onClick={() => {
                  if (onSelectReport) onSelectReport(activeReport);
                }}
              >
                <ExternalLink size={12} />
                <span>Full Details</span>
              </button>
              <button
                className="btn-action-sm btn-update-status"
                onClick={() => {
                  if (onUpdateStatus) onUpdateStatus(activeReport);
                }}
              >
                <Edit3 size={12} />
                <span>Update Status</span>
              </button>
              {isAllowedStatusTransition(activeReport.status, ReportStatus.RESOLVED) &&
                activeReport.status !== ReportStatus.RESOLVED &&
                onResolveReport && (
                  <button
                    className="btn-action-sm btn-resolve-direct"
                    onClick={() => onResolveReport(activeReport)}
                  >
                    <Check size={12} />
                    <span>Resolve</span>
                  </button>
                )}
            </div>
          </div>
        )}
      </div>

      {/* Map Legend */}
      <div className="map-legend-bar flex-between flex-wrap text-xs text-muted mt-2">
        <div className="flex-center gap-3">
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#0ea5e9' }} /> Submitted / Pending
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#3b82f6' }} /> In Progress
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#10b981' }} /> Resolved
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#ef4444' }} /> Hazardous Defect
          </span>
        </div>
        <div className="legend-info font-mono">
          Macche Center: 15.8617° N, 74.4578° E (Ward 15 km Radius)
        </div>
      </div>
    </div>
  );
};
