import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UserRole } from '@streetlight-care/shared';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResidentDashboard } from './pages/ResidentDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { Camera, FileText, Map, ShieldAlert } from 'lucide-react';

const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('home');

  // Handle post-login redirection
  useEffect(() => {
    if (isAuthenticated && user) {
      if (currentTab === 'login' || currentTab === 'register') {
        setCurrentTab(user.role === UserRole.ADMIN ? 'admin' : 'resident');
      }
    } else if (!isAuthenticated && !isLoading) {
      if (currentTab === 'admin' || currentTab === 'resident') {
        setCurrentTab('login');
      }
    }
  }, [isAuthenticated, user, currentTab, isLoading]);

  if (isLoading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Restoring secure session...</p>
      </div>
    );
  }

  const renderContent = () => {
    switch (currentTab) {
      case 'home':
        return <HomePage onNavigate={(tab) => setCurrentTab(tab)} />;

      case 'login':
        return <LoginPage onNavigate={(tab) => setCurrentTab(tab)} />;

      case 'register':
        return <RegisterPage onNavigate={(tab) => setCurrentTab(tab)} />;

      case 'resident':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={(tab) => setCurrentTab(tab)} />;
        }
        return <ResidentDashboard onNavigate={(tab) => setCurrentTab(tab)} />;

      case 'admin':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={(tab) => setCurrentTab(tab)} />;
        }
        if (user?.role !== UserRole.ADMIN) {
          return (
            <div className="unauthorized-card">
              <ShieldAlert size={48} color="var(--accent-rose)" style={{ marginBottom: 16 }} />
              <h2>Administrative Access Denied</h2>
              <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 450, margin: '8px auto 20px' }}>
                Your current account possesses <strong>{user?.role}</strong> privileges. Only verified
                municipal administrators may view this console.
              </p>
              <button className="btn-secondary" onClick={() => setCurrentTab('home')}>
                Return to Overview
              </button>
            </div>
          );
        }
        return <AdminDashboard onNavigate={(tab) => setCurrentTab(tab)} />;

      case 'capture':
        return (
          <div className="placeholder-screen">
            <Camera size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Live Camera & GPS Capture Viewfinder</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 2 module: Live HTML5 rear camera device stream, real-time geolocation with GPS accuracy gauge, and geofence validation for Macche, Belagavi.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );

      case 'reports':
        return (
          <div className="placeholder-screen">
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
          <div className="placeholder-screen">
            <Map size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Macche, Belagavi Streetlight Map</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 4 module: Interactive Leaflet geospatial map displaying real-time cluster pins, fault severity heatmaps, and field technician dispatch routes.
            </p>
            <button className="btn-secondary" onClick={() => setCurrentTab('home')}>← Back to Overview</button>
          </div>
        );

      default:
        return <HomePage onNavigate={(tab) => setCurrentTab(tab)} />;
    }
  };

  return (
    <div className="app-container">
      <Header onNavigate={(tab) => setCurrentTab(tab)} />
      <main className="main-content">{renderContent()}</main>
      <Navigation currentTab={currentTab} onTabChange={(tab) => setCurrentTab(tab)} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
};
