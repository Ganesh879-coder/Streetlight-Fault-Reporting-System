import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UserRole, EvidenceUpload } from '@streetlight-care/shared';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResidentDashboard } from './pages/ResidentDashboard';
import { CapturePage } from './pages/CapturePage';
import { ShieldAlert, WifiOff } from 'lucide-react';

const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const TechnicianDashboard = lazy(() =>
  import('./pages/TechnicianDashboard').then((m) => ({ default: m.TechnicianDashboard }))
);
const NewReportPage = lazy(() =>
  import('./pages/NewReportPage').then((m) => ({ default: m.NewReportPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const ReportDetailPage = lazy(() =>
  import('./pages/ReportDetailPage').then((m) => ({ default: m.ReportDetailPage }))
);
const MapPage = lazy(() =>
  import('./pages/MapPage').then((m) => ({ default: m.MapPage }))
);

const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('home');
  const [stagedEvidence, setStagedEvidence] = useState<EvidenceUpload | null>(null);
  const [selectedPoleId, setSelectedPoleId] = useState<string | undefined>(undefined);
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
      if (currentTab === 'login' || currentTab === 'register' || currentTab === 'home') {
        setCurrentTab(
          user.role === UserRole.ADMIN
            ? 'admin'
            : user.role === UserRole.TECHNICIAN
              ? 'technician'
              : 'resident'
        );
      }
    } else if (!isAuthenticated && !isLoading) {
      if (
        currentTab === 'admin' ||
        currentTab === 'technician' ||
        currentTab === 'resident' ||
        currentTab === 'new-report' ||
        currentTab === 'reports' ||
        currentTab === 'report-detail'
      ) {
        setCurrentTab('login');
      }
    }
  }, [isAuthenticated, user, currentTab, isLoading]);

  const handleNavigate = (tab: string, param?: any) => {
    if (tab === 'new-report') {
      if (typeof param === 'string') {
        setSelectedPoleId(param);
      } else if (param && typeof param === 'object' && 'id' in param) {
        setStagedEvidence(param);
      }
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

      case 'technician':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        if (user?.role !== UserRole.TECHNICIAN) {
          return (
            <div className="unauthorized-card">
              <ShieldAlert size={48} color="var(--accent-rose)" style={{ marginBottom: 16 }} />
              <h2>Technician Portal Access Denied</h2>
              <p style={{ color: 'var(--text-secondary)', marginTop: 8, maxWidth: 450, margin: '8px auto 20px' }}>
                Your current account possesses <strong>{user?.role}</strong> privileges. Only authorized
                municipal maintenance technicians may view field work orders.
              </p>
              <button className="btn-secondary" onClick={() => handleNavigate('home')}>
                Return to Overview
              </button>
            </div>
          );
        }
        return <TechnicianDashboard />;

      case 'capture':
        return <CapturePage onNavigate={handleNavigate} />;

      case 'new-report':
        if (!isAuthenticated) {
          return <LoginPage onNavigate={handleNavigate} />;
        }
        return (
          <NewReportPage
            stagedEvidence={stagedEvidence}
            initialStreetlightId={selectedPoleId}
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
        return <MapPage onNavigate={handleNavigate} />;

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
      <main className="main-content">
        <Suspense
          fallback={
            <div className="loading-screen" style={{ minHeight: '40vh' }}>
              <div className="spinner" />
              <p>Loading view...</p>
            </div>
          }
        >
          {renderContent()}
        </Suspense>
      </main>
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
