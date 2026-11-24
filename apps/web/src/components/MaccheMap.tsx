import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import L from 'leaflet';
import {
  Report,
  ReportStatus,
  FaultCategory,
  Streetlight,
  StreetlightStatus,
  StreetlightMapStats,
  STREETLIGHT_STATUS_META,
  BELAGAVI_CITY_CONFIG,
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
  ExternalLink,
  Edit3,
  Check,
  RefreshCw,
  Zap,
  Activity,
} from 'lucide-react';

interface MaccheMapProps {
  reports?: Report[];
  onSelectReport?: (report: Report | any) => void;
  onUpdateStatus?: (report: Report | any) => void;
  onResolveReport?: (report: Report | any) => void;
  onReportFault?: (streetlight: Streetlight) => void;
  height?: string;
  initialCenter?: [number, number];
  initialZoom?: number;
}

const DEFAULT_MAP_CENTER: [number, number] = [
  COMMUNITY_INFO.DEFAULT_LATITUDE,
  COMMUNITY_INFO.DEFAULT_LONGITUDE,
];

export const MaccheMap: React.FC<MaccheMapProps> = ({
  reports = [],
  onSelectReport,
  onUpdateStatus,
  onResolveReport,
  onReportFault,
  height = '620px',
  initialCenter = DEFAULT_MAP_CENTER,
  initialZoom = 13.5,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const currentZoomRef = useRef<number>(initialZoom);

  // Streetlights & Map Data State
  const [streetlights, setStreetlights] = useState<Streetlight[]>([]);
  const [stats, setStats] = useState<StreetlightMapStats | null>(null);
  const [isLoadingStreetlights, setIsLoadingStreetlights] = useState<boolean>(true);
  const [activeStreetlight, setActiveStreetlight] = useState<Streetlight | null>(null);
  const [activeReport, setActiveReport] = useState<Report | null>(null);
  const [tileError, setTileError] = useState<boolean>(false);

  // Filters State
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [localityFilter, setLocalityFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Fetch Streetlight Assets from Backend
  const fetchStreetlightData = useCallback(async () => {
    setIsLoadingStreetlights(true);
    try {
      const res = await fetch('/api/v1/streetlights');
      const json = await res.json();
      if (res.ok && json.success) {
        setStreetlights(json.data.streetlights || []);
        setStats(json.data.stats || null);
      }
    } catch (err) {
      console.warn('Could not load registered streetlights, using local assets:', err);
    } finally {
      setIsLoadingStreetlights(false);
    }
  }, []);

  useEffect(() => {
    fetchStreetlightData();
  }, [fetchStreetlightData]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // OpenStreetMap tiles with error detection
    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | City Corporation Belagavi (CCB)',
      maxZoom: 19,
    });
    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.addTo(map);

    // Belagavi Municipal Boundary Bounding Perimeter Box
    const bbox = BELAGAVI_CITY_CONFIG.boundingBox;
    L.rectangle(
      [
        [bbox.minLat, bbox.minLng],
        [bbox.maxLat, bbox.maxLng],
      ],
      {
        color: '#3b82f6',
        weight: 1.5,
        fillColor: '#3b82f6',
        fillOpacity: 0.02,
        dashArray: '6, 8',
      }
    ).addTo(map);

    // Macche Study Area Designated Perimeter Circle (1.2 km radius around Macche Center)
    L.circle([COMMUNITY_INFO.DEFAULT_LATITUDE, COMMUNITY_INFO.DEFAULT_LONGITUDE], {
      radius: 1200,
      color: '#0ea5e9',
      fillColor: '#0ea5e9',
      fillOpacity: 0.05,
      weight: 1.5,
      dashArray: '4, 8',
    }).addTo(map);

    // Markers layer group
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;
    mapInstanceRef.current = map;

    // Track zoom level for clustering
    map.on('zoomend', () => {
      currentZoomRef.current = map.getZoom();
    });

    // Invalidate size on resize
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
      if (resizeObserver) resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, [initialCenter[0], initialCenter[1], initialZoom]);

  // Recenter to Belagavi City Center
  const recenterCity = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(
        [BELAGAVI_CITY_CONFIG.centerLatitude, BELAGAVI_CITY_CONFIG.centerLongitude],
        BELAGAVI_CITY_CONFIG.defaultZoom,
        { animate: true }
      );
    }
  };

  // Recenter to Macche Study Area
  const recenterMacche = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(
        [COMMUNITY_INFO.DEFAULT_LATITUDE, COMMUNITY_INFO.DEFAULT_LONGITUDE],
        14.5,
        { animate: true }
      );
    }
  };

  // Pan to Selected Locality
  const handleLocalityChange = (locId: string) => {
    setLocalityFilter(locId);
    if (!mapInstanceRef.current) return;

    if (locId === 'ALL') {
      recenterCity();
      return;
    }

    const loc = BELAGAVI_CITY_CONFIG.localities.find(
      (l) => l.name.toLowerCase() === locId.toLowerCase() || l.id === locId
    );
    if (loc) {
      mapInstanceRef.current.setView([loc.latitude, loc.longitude], 14.5, { animate: true });
    }
  };

  // Valid reports filter (safely excluding missing or invalid coordinates)
  const validReports = useMemo(() => {
    return reports.filter((rep) => {
      if (!rep || rep.latitude === undefined || rep.longitude === undefined || rep.latitude === null || rep.longitude === null) {
        return false;
      }
      const lat = Number(rep.latitude);
      const lng = Number(rep.longitude);
      return !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
    });
  }, [reports]);

  // Filtered reports for when reports dataset is passed
  const filteredReports = useMemo(() => {
    return validReports.filter((rep) => {
      if (statusFilter === 'PENDING') {
        if (
          rep.status !== ReportStatus.SUBMITTED &&
          rep.status !== ReportStatus.PENDING_VERIFICATION &&
          rep.status !== ReportStatus.AI_REVIEW
        ) {
          return false;
        }
      } else if (statusFilter === 'ACTIVE' || statusFilter === 'IN_PROGRESS') {
        if (rep.status !== ReportStatus.VERIFIED && rep.status !== ReportStatus.IN_PROGRESS) {
          return false;
        }
      } else if (statusFilter === 'RESOLVED' || statusFilter === 'SOLVED') {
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
  }, [validReports, statusFilter, categoryFilter]);

  // Filter Streetlights (for base map when reports is empty or for citywide view)
  const filteredStreetlights = useMemo(() => {
    return streetlights.filter((sl) => {
      // Locality Filter
      if (localityFilter !== 'ALL') {
        const matchLoc = sl.locality.toLowerCase().includes(localityFilter.toLowerCase());
        if (!matchLoc) return false;
      }

      // Status Filter
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'HAZARD') {
          const isCrit =
            sl.faultCategory === FaultCategory.EXPOSED_WIRING ||
            sl.faultCategory === FaultCategory.POLE_DAMAGE;
          if (!isCrit) return false;
        } else if (sl.status !== statusFilter) {
          return false;
        }
      }

      // Category Filter
      if (categoryFilter !== 'ALL' && sl.faultCategory !== categoryFilter) {
        return false;
      }

      return true;
    });
  }, [streetlights, statusFilter, localityFilter, categoryFilter]);

  // Decide which dataset drives the pins on the map
  const isReportMode = reports.length > 0;

  // Render Markers on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    if (isReportMode) {
      // Render the filtered reports (e.g. user-submitted or test-injected reports)
      filteredReports.forEach((rep) => {
        renderReportMarker(rep, markersLayer);
      });
    } else {
      // Render the registered streetlights
      const currentZoom = map.getZoom();

      if (currentZoom < 13.5 && filteredStreetlights.length > 6) {
        // Group into grid cluster bins
        const clusterBins: Record<string, { lat: number; lng: number; items: Streetlight[] }> = {};

        filteredStreetlights.forEach((sl) => {
          const binKey = `${Math.floor(sl.latitude * 40)}_${Math.floor(sl.longitude * 40)}`;
          if (!clusterBins[binKey]) {
            clusterBins[binKey] = { lat: sl.latitude, lng: sl.longitude, items: [] };
          }
          clusterBins[binKey].items.push(sl);
        });

        Object.values(clusterBins).forEach((bin) => {
          if (bin.items.length === 1) {
            renderSingleStreetlightMarker(bin.items[0], markersLayer);
          } else {
            const count = bin.items.length;
            const hasFault = bin.items.some((i) => i.status === StreetlightStatus.FAULT_REPORTED);
            const hasPending = bin.items.some((i) => i.status === StreetlightStatus.PENDING);
            const clusterColor = hasFault ? '#ef4444' : hasPending ? '#f59e0b' : '#3b82f6';

            const clusterIcon = L.divIcon({
              className: 'custom-cluster-marker',
              html: `
                <div class="cluster-bubble-wrapper" style="cursor: pointer;">
                  <div class="cluster-bubble" style="background-color: ${clusterColor}; box-shadow: 0 0 14px ${clusterColor}88;">
                    <span>${count}</span>
                  </div>
                </div>
              `,
              iconSize: [36, 36],
              iconAnchor: [18, 18],
            });

            const clusterMarker = L.marker([bin.lat, bin.lng], { icon: clusterIcon });
            clusterMarker.on('click', () => {
              map.setView([bin.lat, bin.lng], currentZoom + 2, { animate: true });
            });
            markersLayer.addLayer(clusterMarker);
          }
        });
      } else {
        filteredStreetlights.forEach((sl) => {
          renderSingleStreetlightMarker(sl, markersLayer);
        });
      }
    }
  }, [isReportMode, filteredReports, filteredStreetlights]);

  // Helper: Render Single Streetlight Marker
  const renderSingleStreetlightMarker = (
    sl: Streetlight,
    layer: L.LayerGroup
  ) => {
    const statusMeta = STREETLIGHT_STATUS_META[sl.status] || STREETLIGHT_STATUS_META[StreetlightStatus.UNKNOWN];
    const isCritical =
      sl.faultCategory === FaultCategory.EXPOSED_WIRING ||
      sl.faultCategory === FaultCategory.POLE_DAMAGE;

    const iconHtml = `
      <div class="marker-pin-wrapper ${isCritical ? 'marker-critical-pulse' : ''}" id="marker-${sl.poleNumber}">
        <div class="marker-bubble" style="background-color: ${statusMeta.hexColor}; border-color: #ffffff;">
          <span class="marker-symbol">${sl.status === StreetlightStatus.SOLVED
        ? '✓'
        : sl.status === StreetlightStatus.IN_PROGRESS
          ? '⚡'
          : sl.status === StreetlightStatus.FAULT_REPORTED
            ? '!'
            : sl.status === StreetlightStatus.PENDING
              ? '⏳'
              : '•'
      }</span>
        </div>
        <div class="marker-tail" style="border-top-color: ${statusMeta.hexColor};"></div>
      </div>
    `;

    const customIcon = L.divIcon({
      className: 'custom-map-marker',
      html: iconHtml,
      iconSize: [32, 40],
      iconAnchor: [16, 40],
      popupAnchor: [0, -36],
    });

    const marker = L.marker([sl.latitude, sl.longitude], { icon: customIcon });

    const popupContent = document.createElement('div');
    popupContent.className = 'map-popup-card';
    popupContent.innerHTML = `
      <div class="popup-header">
        <span class="popup-code">${sl.poleNumber}</span>
        <span class="popup-status" style="color: ${statusMeta.hexColor}; background-color: ${statusMeta.badgeBg}; border: 1px solid ${statusMeta.hexColor}44;">
          ${statusMeta.label}
        </span>
      </div>
      <div class="popup-location-row" style="font-size: 0.8rem; margin: 4px 0; color: #e2e8f0;">
        📍 <strong>${sl.locality}${sl.wardNumber ? ` (Ward ${sl.wardNumber})` : ''}</strong>
      </div>
      ${sl.addressText
        ? `<div class="popup-landmark" style="font-size: 0.76rem; color: var(--text-secondary); margin-bottom: 6px;">${sl.addressText}</div>`
        : ''
      }
      <div class="popup-details-table" style="font-size: 0.75rem; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 6px; margin-top: 4px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span style="color: var(--text-muted);">Fault Category:</span>
          <span style="font-weight: 600; color: #fff;">${sl.faultCategory ? FAULT_CATEGORY_LABELS[sl.faultCategory]?.title || sl.faultCategory : 'None reported'}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span style="color: var(--text-muted);">Complaint ID:</span>
          <span class="font-mono" style="color: var(--accent-cyan); font-weight: 600;">${sl.activeReportCode || 'None'}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span style="color: var(--text-muted);">Reported Date:</span>
          <span style="color: #cbd5e1;">${sl.reportedAt ? new Date(sl.reportedAt).toLocaleDateString('en-IN') : 'N/A'}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span style="color: var(--text-muted);">Last Updated:</span>
          <span style="color: #cbd5e1;">${new Date(sl.updatedAt).toLocaleDateString('en-IN')}</span>
        </div>
      </div>
      <div class="popup-coords font-mono text-xs mt-2" style="font-size: 0.7rem; color: #94a3b8;">
        ${sl.latitude.toFixed(6)}° N, ${sl.longitude.toFixed(6)}° E
      </div>
      <div class="popup-actions-bar mt-2" style="display: flex; gap: 6px; margin-top: 8px;">
        <button class="popup-btn popup-btn-inspect" id="btn-inspect-sl-${sl.id}" style="flex: 1; padding: 6px; font-size: 0.78rem;">
          View Details
        </button>
      </div>
    `;

    marker.bindPopup(popupContent, { maxWidth: 320, minWidth: 270 });

    marker.on('click', () => {
      setActiveStreetlight(sl);
      setActiveReport(null);
    });

    marker.on('popupopen', () => {
      const inspectBtn = document.getElementById(`btn-inspect-sl-${sl.id}`);
      if (inspectBtn) {
        inspectBtn.onclick = () => {
          setActiveStreetlight(sl);
          if (sl.activeReportId && onSelectReport) {
            onSelectReport({ id: sl.activeReportId, reportCode: sl.activeReportCode });
          }
        };
      }
    });

    layer.addLayer(marker);
  };

  // Helper: Render Report Marker (For test compatibility)
  const renderReportMarker = (rep: Report, layer: L.LayerGroup) => {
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
            <span class="marker-symbol">${isResolved ? '✓' : isCritical ? '!' : '⚡'}</span>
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
      ${rep.addressText ? `<div class="popup-landmark">📍 <strong>${rep.addressText}</strong></div>` : ''}
      <div class="popup-coords font-mono">${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E</div>
      <div class="popup-actions-bar">
        <button class="popup-btn popup-btn-inspect" id="map-popup-inspect-${rep.id}">Inspect Details</button>
      </div>
    `;

    marker.bindPopup(popupContent, { maxWidth: 300, minWidth: 260 });
    marker.on('click', () => {
      setActiveReport(rep);
      setActiveStreetlight(null);
    });

    marker.on('popupopen', () => {
      const btn = document.getElementById(`map-popup-inspect-${rep.id}`);
      if (btn && onSelectReport) {
        btn.onclick = () => onSelectReport(rep);
      }
    });

    layer.addLayer(marker);
  };

  const criticalCount = isReportMode
    ? validReports.filter(
      (r) =>
        (r.category === FaultCategory.EXPOSED_WIRING || r.category === FaultCategory.POLE_DAMAGE) &&
        r.status !== ReportStatus.RESOLVED
    ).length
    : streetlights.filter(
      (s) =>
        (s.faultCategory === FaultCategory.EXPOSED_WIRING || s.faultCategory === FaultCategory.POLE_DAMAGE) &&
        s.status !== StreetlightStatus.SOLVED
    ).length;

  return (
    <div className="macche-map-wrapper">
      {/* 1. Dashboard Counters Header */}
      <div className="streetlight-counters-grid mb-3">
        <div className="stat-card-compact" id="map-stat-total-streetlights">
          <div className="stat-card-icon" style={{ background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8' }}>
            <Activity size={18} />
          </div>
          <div>
            <div className="stat-label">Total Streetlights</div>
            <div className="stat-val font-mono">{stats?.totalStreetlights ?? streetlights.length}</div>
          </div>
        </div>

        <div className="stat-card-compact" id="map-stat-fault-reported">
          <div className="stat-card-icon" style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444' }}>
            <AlertTriangle size={18} />
          </div>
          <div>
            <div className="stat-label">Fault Reported</div>
            <div className="stat-val font-mono" style={{ color: '#ef4444' }}>
              {stats?.faultReportedCount ?? 0}
            </div>
          </div>
        </div>

        <div className="stat-card-compact" id="map-stat-pending">
          <div className="stat-card-icon" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
            <Clock size={18} />
          </div>
          <div>
            <div className="stat-label">Pending Complaints</div>
            <div className="stat-val font-mono" style={{ color: '#f59e0b' }}>
              {stats?.pendingCount ?? 0}
            </div>
          </div>
        </div>

        <div className="stat-card-compact" id="map-stat-in-progress">
          <div className="stat-card-icon" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' }}>
            <Zap size={18} />
          </div>
          <div>
            <div className="stat-label">In-Progress Repairs</div>
            <div className="stat-val font-mono" style={{ color: '#3b82f6' }}>
              {stats?.inProgressCount ?? 0}
            </div>
          </div>
        </div>

        <div className="stat-card-compact" id="map-stat-solved">
          <div className="stat-card-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="stat-label">Solved Complaints</div>
            <div className="stat-val font-mono" style={{ color: '#10b981' }}>
              {stats?.solvedCount ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Map Control Toolbar */}
      <div className="map-toolbar-bar flex-between flex-wrap gap-2">
        {/* Status Filter Buttons */}
        <div className="map-filter-group flex-wrap gap-1">
          <span className="map-toolbar-label">
            <Filter size={13} />
            <span>Filter:</span>
          </span>
          <button
            className={`map-filter-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
            id="filter-btn-all"
          >
            {isReportMode ? `All Pins (${filteredReports.length})` : `All Pins (${filteredStreetlights.length})`}
          </button>
          <button
            className={`map-filter-btn ${statusFilter === StreetlightStatus.FAULT_REPORTED ? 'active' : ''}`}
            onClick={() => setStatusFilter(StreetlightStatus.FAULT_REPORTED)}
            id="filter-btn-fault"
            style={{ color: statusFilter === StreetlightStatus.FAULT_REPORTED ? '#fff' : '#ef4444' }}
          >
            <span className="filter-dot" style={{ background: '#ef4444' }} />
            Fault Reported
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'PENDING' || statusFilter === StreetlightStatus.PENDING ? 'active' : ''}`}
            onClick={() => setStatusFilter('PENDING')}
            id="filter-btn-pending"
            style={{ color: statusFilter === 'PENDING' ? '#fff' : '#f59e0b' }}
          >
            <Clock size={12} />
            Pending
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'ACTIVE' || statusFilter === StreetlightStatus.IN_PROGRESS ? 'active' : ''}`}
            onClick={() => setStatusFilter('ACTIVE')}
            id="filter-btn-inprogress"
            style={{ color: statusFilter === 'ACTIVE' ? '#fff' : '#3b82f6' }}
          >
            <Zap size={12} />
            In Progress
          </button>
          <button
            className={`map-filter-btn ${statusFilter === 'RESOLVED' || statusFilter === StreetlightStatus.SOLVED ? 'active' : ''}`}
            onClick={() => setStatusFilter('RESOLVED')}
            id="filter-btn-solved"
            style={{ color: statusFilter === 'RESOLVED' ? '#fff' : '#10b981' }}
          >
            <CheckCircle2 size={12} />
            Solved
          </button>
          <button
            className={`map-filter-btn btn-hazard-filter ${statusFilter === 'HAZARD' ? 'active' : ''}`}
            onClick={() => setStatusFilter('HAZARD')}
            id="filter-btn-hazard"
          >
            <AlertTriangle size={12} />
            Hazards ({criticalCount})
          </button>
        </div>

        {/* Locality, Category & Navigation Controls */}
        <div className="map-toolbar-right flex-center flex-wrap gap-2">
          {/* Locality / Ward Filter Dropdown */}
          <div className="flex-center gap-1">
            <MapPin size={13} color="var(--accent-cyan)" />
            <select
              className="map-locality-select"
              id="locality-ward-filter-select"
              value={localityFilter}
              onChange={(e) => handleLocalityChange(e.target.value)}
              title="Filter by Belagavi locality or ward"
            >
              <option value="ALL">All Belagavi City</option>
              {BELAGAVI_CITY_CONFIG.localities.map((loc) => (
                <option key={loc.id} value={loc.name}>
                  {loc.name} {loc.wardNumber ? `(Ward ${loc.wardNumber})` : ''} {loc.isStudyArea ? '★' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Fault Category Selector */}
          <select
            className="map-category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            title="Filter by fault category"
            id="map-category-filter-select"
          >
            <option value="ALL">All Categories</option>
            {Object.entries(FAULT_CATEGORY_LABELS).map(([catKey, meta]) => (
              <option key={catKey} value={catKey}>
                {meta.title}
              </option>
            ))}
          </select>

          {/* Recenter Belagavi */}
          <button
            className="btn-action-sm"
            onClick={recenterCity}
            title="Recenter to Belagavi City Center (Chennamma Circle)"
            id="btn-recenter-city"
          >
            <Maximize2 size={13} />
            <span>Belagavi</span>
          </button>

          {/* Recenter Macche */}
          <button
            className="btn-action-sm"
            onClick={recenterMacche}
            title="Recenter to Macche Study Area"
            id="btn-recenter-map"
          >
            <MapPin size={13} />
            <span>Macche</span>
          </button>

          {/* Live Refresh without page reload */}
          <button
            className="btn-action-sm"
            onClick={fetchStreetlightData}
            title="Refresh map data without reloading page"
            id="btn-refresh-map-live"
          >
            <RefreshCw size={13} className={isLoadingStreetlights ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 3. Main Map Canvas */}
      <div className="map-view-container" style={{ height, minHeight: '400px', position: 'relative' }}>
        <div
          ref={mapContainerRef}
          id="macche-leaflet-map"
          style={{ width: '100%', height: '100%', minHeight: '400px', borderRadius: 'var(--radius-lg)' }}
        />

        {/* Tile Error Overlay */}
        {tileError && (
          <div className="map-tile-warning-overlay" role="status">
            <span>Tile network request degraded. Interactive streetlight markers and Belagavi boundary remain active.</span>
          </div>
        )}

        {/* Empty Notice Overlay (Active when reports prop is empty or filter produces 0) */}
        {reports.length === 0 && (
          <div className="map-empty-overlay" id="map-empty-reports-notice">
            <MapPin size={16} color="var(--accent-cyan)" />
            <span>No reports with valid GPS coordinates match this filter. Base ward map active.</span>
          </div>
        )}

        {/* Selected Streetlight Side Drawer */}
        {activeStreetlight && (
          <div className="map-selected-drawer animate-fade-in" id="map-selected-streetlight-card">
            <div className="drawer-header flex-between">
              <div className="flex-center gap-2">
                <span className="code-text-mono">{activeStreetlight.poleNumber}</span>
                <span
                  className="status-pill-sm font-semibold"
                  style={{
                    backgroundColor: STREETLIGHT_STATUS_META[activeStreetlight.status].badgeBg,
                    color: STREETLIGHT_STATUS_META[activeStreetlight.status].hexColor,
                    border: `1px solid ${STREETLIGHT_STATUS_META[activeStreetlight.status].hexColor}44`,
                  }}
                >
                  {STREETLIGHT_STATUS_META[activeStreetlight.status].label}
                </span>
              </div>
              <button
                className="btn-close-sm"
                onClick={() => setActiveStreetlight(null)}
                aria-label="Close details"
              >
                ✕
              </button>
            </div>

            <div className="drawer-body mt-2">
              <div className="drawer-meta mb-1 font-semibold" style={{ color: '#fff' }}>
                📍 {activeStreetlight.locality} {activeStreetlight.wardNumber ? `(Ward ${activeStreetlight.wardNumber})` : ''}
              </div>
              {activeStreetlight.addressText && (
                <p className="drawer-desc text-muted mb-2">{activeStreetlight.addressText}</p>
              )}

              <div className="drawer-card-box p-2 mb-2" style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div className="flex-between text-xs mb-1">
                  <span className="text-muted">Fault Category:</span>
                  <span className="font-semibold text-white">
                    {activeStreetlight.faultCategory ? FAULT_CATEGORY_LABELS[activeStreetlight.faultCategory]?.title || activeStreetlight.faultCategory : 'None reported'}
                  </span>
                </div>
                <div className="flex-between text-xs mb-1">
                  <span className="text-muted">Complaint ID:</span>
                  <span className="font-mono text-cyan font-semibold">
                    {activeStreetlight.activeReportCode || 'None'}
                  </span>
                </div>
                {activeStreetlight.activeReportDescription && (
                  <div className="text-xs text-muted mt-1 p-1" style={{ background: 'rgba(0,0,0,0.2)', borderRadius: '4px' }}>
                    "{activeStreetlight.activeReportDescription}"
                  </div>
                )}
                <div className="flex-between text-xs mt-2 pt-1" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <span className="text-muted">Reported Date:</span>
                  <span>{activeStreetlight.reportedAt ? new Date(activeStreetlight.reportedAt).toLocaleDateString('en-IN') : 'N/A'}</span>
                </div>
                <div className="flex-between text-xs mt-1">
                  <span className="text-muted">Last Updated:</span>
                  <span>{new Date(activeStreetlight.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>

              <div className="drawer-coords font-mono text-xs text-muted">
                {activeStreetlight.latitude.toFixed(6)}° N, {activeStreetlight.longitude.toFixed(6)}° E
              </div>
            </div>

            <div className="drawer-actions mt-3 flex-between flex-wrap gap-2">
              {activeStreetlight.activeReportId ? (
                <button
                  className="btn-action-sm flex-center gap-1"
                  onClick={() => {
                    if (onSelectReport) {
                      onSelectReport({ id: activeStreetlight.activeReportId, reportCode: activeStreetlight.activeReportCode });
                    }
                  }}
                >
                  <ExternalLink size={12} />
                  <span>View Details</span>
                </button>
              ) : (
                <span className="text-xs text-muted">No active complaint</span>
              )}

              {onReportFault && (
                <button
                  className="btn-action-sm flex-center gap-1"
                  style={{ color: 'var(--accent-amber)', borderColor: 'rgba(245, 158, 11, 0.4)' }}
                  onClick={() => {
                    onReportFault(activeStreetlight);
                  }}
                  id="btn-report-fault-on-pole"
                  title="Report a fault directly on this streetlight"
                >
                  <Zap size={12} />
                  <span>Report Fault</span>
                </button>
              )}

              {onUpdateStatus && activeStreetlight.activeReportId && (
                <button
                  className="btn-action-sm btn-update-status flex-center gap-1"
                  onClick={() => {
                    onUpdateStatus({ id: activeStreetlight.activeReportId, reportCode: activeStreetlight.activeReportCode });
                  }}
                >
                  <Edit3 size={12} />
                  <span>Update Status</span>
                </button>
              )}

              {onResolveReport && activeStreetlight.activeReportId && (
                <button
                  className="btn-action-sm btn-resolve-direct flex-center gap-1"
                  onClick={() => {
                    onResolveReport({ id: activeStreetlight.activeReportId, reportCode: activeStreetlight.activeReportCode });
                  }}
                >
                  <Check size={12} />
                  <span>Resolve</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Selected Raw Report Drawer (For Test Injections) */}
        {activeReport && !activeStreetlight && (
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
              {onUpdateStatus && (
                <button
                  className="btn-action-sm btn-update-status"
                  onClick={() => onUpdateStatus(activeReport)}
                >
                  <Edit3 size={12} />
                  <span>Update Status</span>
                </button>
              )}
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

      {/* 4. Color-Coded Map Legend */}
      <div className="map-legend-bar flex-between flex-wrap text-xs text-muted mt-2">
        <div className="flex-center flex-wrap gap-3">
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#ef4444' }} /> Red: Fault Reported
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#f59e0b' }} /> Yellow: Pending
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#3b82f6' }} /> Blue: In Progress
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#10b981' }} /> Green: Solved
          </span>
          <span className="flex-center gap-1">
            <span className="legend-dot" style={{ backgroundColor: '#6b7280' }} /> Gray: Unknown / Unverified
          </span>
        </div>
        <div className="legend-info font-mono text-xs text-muted">
          Belagavi City Center: 15.8569° N, 74.5114° E (58 Wards Boundary)
        </div>
      </div>
    </div>
  );
};
