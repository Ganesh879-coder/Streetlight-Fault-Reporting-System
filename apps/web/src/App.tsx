import React, { useState } from 'react';
import { UserRole } from '@streetlight-care/shared';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { Camera, FileText, Map, Shield } from 'lucide-react';

export const App: React.FC = () => {
  const [currentRole, setCurrentRole] = useState<UserRole>(UserRole.RESIDENT);
  const [currentTab, setCurrentTab] = useState<string>('home');

  const renderContent = () => {
    switch (currentTab) {
      case 'home':
        return <HomePage currentRole={currentRole} onNavigate={(tab) => setCurrentTab(tab)} />;
      case 'capture':
        return (
          <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Camera size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Live Camera & GPS Capture Viewfinder</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 2 module: HTML5 rear camera device stream, real-time geolocation with GPS accuracy gauge, and geofence validation for Macche, Belagavi.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );
      case 'reports':
        return (
          <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <FileText size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Community Fault Reports Directory</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 3 module: Citizen submitted reports, status timelines, AI detection previews, and understandable authenticity indicators.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );
      case 'map':
        return (
          <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Map size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Macche, Belagavi Streetlight Map</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 4 module: Interactive Leaflet geospatial map displaying real-time cluster pins, fault severity heatmaps, and field technician dispatch routes.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );
      case 'admin':
        return (
          <div style={{ padding: '24px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Shield size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Municipal Administrator Console</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 4 & 5 module: Verification controls, multi-factor authenticity risk telemetry, duplicate clustering, status transition logging, and repair evidence archiving.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );
      default:
        return <HomePage currentRole={currentRole} onNavigate={(tab) => setCurrentTab(tab)} />;
    }
  };

  return (
    <div className="app-container">
      <Header currentRole={currentRole} onRoleChange={(role) => setCurrentRole(role)} />
      <main className="main-content">{renderContent()}</main>
      <Navigation currentTab={currentTab} onTabChange={(tab) => setCurrentTab(tab)} role={currentRole} />
    </div>
  );
};
