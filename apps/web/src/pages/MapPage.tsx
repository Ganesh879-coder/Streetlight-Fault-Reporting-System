import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Report,
  UserRole,
} from '@streetlight-care/shared';
import {
  MapPin,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  User,
} from 'lucide-react';
import { MaccheMap } from '../components/MaccheMap';

interface MapPageProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const MapPage: React.FC<MapPageProps> = ({ onNavigate }) => {
  const { user, isAuthenticated } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReports = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (user?.role === UserRole.ADMIN) {
        // Administrative ward-wide report markers
        const res = await fetch('/api/v1/admin/reports?allForMap=true', {
          credentials: 'include',
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setReports(data.data.reports || []);
        } else {
          throw new Error(data.error?.message || 'Failed to load administrative map reports.');
        }
      } else if (isAuthenticated) {
        // Resident personal submitted report markers
        const res = await fetch('/api/v1/reports/my', {
          credentials: 'include',
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setReports(data.data.reports || []);
        } else {
          throw new Error(data.error?.message || 'Failed to load resident reports.');
        }
      } else {
        // Unauthenticated visitor: unauthorized access blocked, base map remains visible
        setReports([]);
      }
    } catch (err: any) {
      console.error('Error fetching map reports:', err);
      setError(err.message || 'Unable to connect to reports service.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();

    // Verification test hook to allow automated marker & filter testing
    const handleInject = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setReports(e.detail);
      }
    };
    window.addEventListener('test-inject-reports', handleInject);
    return () => window.removeEventListener('test-inject-reports', handleInject);
  }, [user, isAuthenticated]);

  return (
    <div className="map-page-container">
      {/* Page Header Bar */}
      <div className="map-page-header flex-between flex-wrap gap-3 mb-3">
        <div>
          <div className="flex-center gap-2 mb-1">
            <button
              className="btn-secondary btn-back-overview"
              onClick={() => onNavigate('home')}
              id="btn-back-overview"
            >
              <span>← Back to Overview</span>
            </button>
            {user?.role === UserRole.ADMIN ? (
              <span className="admin-status-badge">
                <ShieldCheck size={12} /> Admin Ward Telemetry
              </span>
            ) : isAuthenticated ? (
              <span className="badge-location">
                <User size={10} /> My Submitted Markers
              </span>
            ) : (
              <span className="badge-location">
                <MapPin size={10} /> Public Ward View
              </span>
            )}
          </div>
          <h2 className="section-title">Belagavi City Streetlight Status Map</h2>
          <p className="card-subheading">
            Citywide geospatial map displaying registered streetlight assets, color-coded operational statuses, verified municipal boundaries, and real-time fault tracking across Belagavi & Macche.
          </p>
        </div>

        <div className="flex-center gap-2">
          <button
            className="btn-refresh"
            onClick={fetchReports}
            disabled={isLoading}
            title="Refresh map pins"
            id="btn-refresh-map-reports"
          >
            <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
            <span>{isLoading ? 'Loading...' : 'Refresh Map'}</span>
          </button>
        </div>
      </div>

      {/* Unauthenticated / Informational Notice */}
      {!isAuthenticated && (
        <div
          className="auth-notice-strip mb-3"
          style={{
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '0.82rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
            <MapPin size={15} color="var(--accent-cyan)" />
            <span>
              Viewing public Belagavi city streetlight map. Sign in to view and track your submitted streetlight fault markers.
            </span>
          </div>
          <button
            className="btn-secondary"
            onClick={() => onNavigate('login')}
            style={{ padding: '4px 12px', fontSize: '0.78rem' }}
          >
            Sign In
          </button>
        </div>
      )}

      {/* API Failure Error Alert Strip */}
      {error && (
        <div
          className="map-error-strip mb-3"
          style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '0.85rem',
            color: '#fca5a5',
          }}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={16} />
            <span>Report service notice: {error}. Base map and geofence remain operational.</span>
          </div>
          <button
            className="btn-secondary"
            onClick={fetchReports}
            style={{ padding: '4px 12px', fontSize: '0.78rem', borderColor: '#ef4444' }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Interactive Map Component */}
      <MaccheMap
        reports={reports}
        onSelectReport={(rep) => onNavigate('report-detail', rep.id)}
        onReportFault={(pole) => onNavigate('new-report', pole.id)}
        height="580px"
      />
    </div>
  );
};
