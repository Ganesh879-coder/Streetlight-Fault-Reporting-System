import React from 'react';
import { Home, Camera, FileText, Map, Shield } from 'lucide-react';
import { UserRole } from '@streetlight-care/shared';

interface NavigationProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  role: UserRole;
}

export const Navigation: React.FC<NavigationProps> = ({ currentTab, onTabChange, role }) => {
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
        title="Report New Fault"
        aria-label="Report Fault"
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

      {role === UserRole.ADMIN ? (
        <button
          className={`nav-item ${currentTab === 'admin' ? 'active' : ''}`}
          onClick={() => onTabChange('admin')}
        >
          <Shield size={20} />
          <span>Admin</span>
        </button>
      ) : (
        <button
          className={`nav-item ${currentTab === 'status' ? 'active' : ''}`}
          onClick={() => onTabChange('status')}
        >
          <Home size={20} />
          <span>System</span>
        </button>
      )}
    </nav>
  );
};
