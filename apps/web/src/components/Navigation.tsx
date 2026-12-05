import React from 'react';
import { Home, Camera, FileText, Map, Shield, User, LogIn, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '@streetlight-care/shared';

interface NavigationProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
}

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onTabChange }) => {
  const { user, isAuthenticated } = useAuth();

  return (
    <nav className="mobile-nav" aria-label="Mobile Navigation">
      <button
        className={`nav-item ${currentTab === 'home' ? 'active' : ''}`}
        onClick={() => onTabChange('home')}
      >
        <Home size={20} />
        <span>Home</span>
      </button>

      <button
        className={`nav-item ${currentTab === 'reports' ? 'active' : ''}`}
        onClick={() => onTabChange('reports')}
      >
        <FileText size={20} />
        <span>Reports</span>
      </button>

      {/* Center Action Button */}
      <button
        className="nav-item-center"
        onClick={() => onTabChange('capture')}
        title="Report Streetlight Fault"
        aria-label="Report Streetlight Fault"
      >
        <Camera size={24} />
      </button>

      <button
        className={`nav-item ${currentTab === 'map' ? 'active' : ''}`}
        onClick={() => onTabChange('map')}
      >
        <Map size={20} />
        <span>Map</span>
      </button>

      {isAuthenticated && user?.role === UserRole.ADMIN ? (
        <button
          className={`nav-item ${currentTab === 'admin' ? 'active' : ''}`}
          onClick={() => onTabChange('admin')}
        >
          <Shield size={20} />
          <span>Admin</span>
        </button>
      ) : isAuthenticated && user?.role === UserRole.TECHNICIAN ? (
        <button
          className={`nav-item ${currentTab === 'technician' ? 'active' : ''}`}
          id="mobile-nav-technician"
          onClick={() => onTabChange('technician')}
        >
          <Wrench size={20} />
          <span>Work Orders</span>
        </button>
      ) : isAuthenticated ? (
        <button
          className={`nav-item ${currentTab === 'resident' ? 'active' : ''}`}
          onClick={() => onTabChange('resident')}
        >
          <User size={20} />
          <span>Profile</span>
        </button>
      ) : (
        <button
          className={`nav-item ${currentTab === 'login' ? 'active' : ''}`}
          onClick={() => onTabChange('login')}
        >
          <LogIn size={20} />
          <span>Login</span>
        </button>
      )}
    </nav>
  );
};
