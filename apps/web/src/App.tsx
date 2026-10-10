import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UserRole, EvidenceUpload } from '@streetlight-care/shared';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResidentDashboard } from './pages/ResidentDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { CapturePage } from './pages/CapturePage';
import { NewReportPage } from './pages/NewReportPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReportDetailPage } from './pages/ReportDetailPage';
import { Map, ShieldAlert, WifiOff } from 'lucide-react';

const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('home');
  const [stagedEvidence, setStagedEvidence] = useState<EvidenceUpload | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Online / offline network detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Handle post-login redirection
  useEffect(() => {
    if (isAuthenticated && user) {
      if (currentTab === 'login' || currentTab === 'register') {
        setCurrentTab(user.role === UserRole.ADMIN ? 'admin' : 'resident');
      }
    } else if (!isAuthenticated && !isLoading) {
      if (currentTab === 'admin' || currentTab === 'resident' || currentTab === 'new-report' || currentTab === 'reports' || currentTab === 'report-detail') {
        setCurrentTab('login');
      }
    }
  }, [isAuthenticated, user, currentTab, isLoading]);

  const handleNavigate = (tab: string, param?: any) => {
    if (tab === 'new-report' && param) {
      setStagedEvidence(param);
    } else if (tab === 'report-detail' && param) {
      setSelectedReportId(param);
    }
    setCurrentTab(tab);
  };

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
        return <HomePage onNavigate={handleNavigate} />;

      case 'login':
        return <LoginPage onNavigate={handleNavigate} />;

      case 'register':
        return <RegisterPage onNavigate={handleNavigate} />;

      case 'resident':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        return <ResidentDashboard onNavigate={handleNavigate} />;

      case 'admin':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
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
              <button className="btn-secondary" onClick={() => handleNavigate('home')}>
                Return to Overview
              </button>
            </div>
          );
        }
        return <AdminDashboard onNavigate={handleNavigate} />;

      case 'capture':
        return <CapturePage onNavigate={handleNavigate} />;

      case 'new-report':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        return (
          <NewReportPage
            stagedEvidence={stagedEvidence}
            onNavigate={handleNavigate}
          />
        );

      case 'reports':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        return <ReportsPage onNavigate={handleNavigate} />;

      case 'report-detail':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        if (!selectedReportId) {
          return <ReportsPage onNavigate={handleNavigate} />;
        }
        return (
          <ReportDetailPage
            reportId={selectedReportId}
            onNavigate={handleNavigate}
          />
        );

      case 'map':
        return (
          <div className="placeholder-screen">
            <Map size={48} color="var(--accent-cyan)" style={{ marginBottom: 16 }} />
            <h2>Macche, Belagavi Streetlight Map</h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 500, margin: '8px auto 20px' }}>
              Phase 4 module: Interactive Leaflet geospatial map displaying real-time cluster pins, fault severity heatmaps, and field technician dispatch routes.
            </p>
            <button className="btn-secondary" onClick={() => handleNavigate('home')}>← Back to Overview</button>
          </div>
        );

      default:
        return <HomePage onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className="app-container">
      <Header onNavigate={handleNavigate} />
      {!isOnline && (
        <div className="offline-banner" role="alert" id="offline-status-banner">
          <WifiOff size={16} />
          <span>
            <strong>Offline Mode:</strong> Server is unreachable. Submitting reports, uploading photos, and status updates require an internet connection.
          </span>
        </div>
      )}
      <main className="main-content">{renderContent()}</main>
      <Navigation currentTab={currentTab} onTabChange={handleNavigate} />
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
