import React, { useState, useEffect } from 'react';
import { Lightbulb, MapPin, User, LogOut, LogIn, Camera, Bell, Settings, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '@streetlight-care/shared';
import { NotificationDrawer } from './NotificationDrawer';
import { ProfileModal } from './ProfileModal';

interface HeaderProps {
  onNavigate: (tab: string, param?: any) => void;
}

export const Header: React.FC<HeaderProps> = ({ onNavigate }) => {
  const { user, isAuthenticated, logout } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);

  // Poll or fetch unread count when authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadNotifCount(0);
      return;
    }

    const fetchUnread = async () => {
      try {
        const res = await fetch('/api/v1/notifications', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data.success && typeof data.data.unreadCount === 'number') {
            setUnreadNotifCount(data.data.unreadCount);
          }
        }
      } catch {
        // Quiet fallback
      }
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  return (
    <>
      <header className="app-header">
        <div className="brand-wrapper" onClick={() => onNavigate('home')} style={{ cursor: 'pointer' }}>
          <div className="brand-icon-wrap">
            <Lightbulb size={24} color="#ffffff" />
          </div>
          <div>
            <h1 className="brand-title">Streetlight Care</h1>
            <div className="brand-subtitle">
              <span className="badge-location">
                <MapPin size={10} /> Belagavi City
              </span>
            </div>
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <nav className="desktop-header-nav" aria-label="Desktop Navigation">
          <button
            className="header-nav-btn"
            id="desktop-nav-home"
            onClick={() => onNavigate('home')}
          >
            Overview
          </button>
          {isAuthenticated && user?.role !== UserRole.TECHNICIAN && (
            <button
              className="header-nav-btn"
              id="desktop-nav-reports"
              onClick={() => onNavigate('reports')}
            >
              My Complaints
            </button>
          )}
          {user?.role !== UserRole.TECHNICIAN && (
            <button
              className="header-nav-btn header-nav-cta"
              id="desktop-nav-capture"
              onClick={() => onNavigate('new-report')}
            >
              <Camera size={14} />
              <span>Report Fault</span>
            </button>
          )}
          {isAuthenticated && user?.role === UserRole.ADMIN ? (
            <button
              className="header-nav-btn header-nav-admin"
              id="desktop-nav-admin"
              onClick={() => onNavigate('admin')}
            >
              Admin Console
            </button>
          ) : isAuthenticated && user?.role === UserRole.TECHNICIAN ? (
            <>
              <button
                className="header-nav-btn header-nav-admin"
                id="desktop-nav-technician"
                onClick={() => onNavigate('technician')}
              >
                <Wrench size={14} />
                <span>Technician Portal</span>
              </button>
              <button
                className="header-nav-btn"
                id="desktop-nav-map"
                onClick={() => onNavigate('map')}
              >
                Status Map
              </button>
            </>
          ) : (
            <button
              className="header-nav-btn"
              id="desktop-nav-map"
              onClick={() => onNavigate('map')}
            >
              Status Map
            </button>
          )}
        </nav>

        <div className="auth-header-actions">
          {isAuthenticated && user ? (
            <div className="header-user-controls flex-center gap-2">
              {/* Notification Bell Button */}
              <button
                className="icon-btn-header notif-bell-btn"
                onClick={() => setIsNotifOpen(true)}
                title="View notifications"
                aria-label={`Notifications, ${unreadNotifCount} unread`}
                id="btn-header-notifications"
              >
                <Bell size={18} />
                {unreadNotifCount > 0 && (
                  <span className="notif-badge-bubble" id="header-unread-count">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              <div className="user-pill">
                <div
                  className="user-pill-info"
                  onClick={() => setIsProfileOpen(true)}
                  style={{ cursor: 'pointer' }}
                  title="Manage resident profile & settings"
                >
                  <span className="user-pill-name">{user.fullName.split(' ')[0]}</span>
                  <span
                    className={`user-role-badge ${
                      user.role === UserRole.ADMIN
                        ? 'admin'
                        : user.role === UserRole.TECHNICIAN
                          ? 'admin'
                          : 'resident'
                    }`}
                  >
                    {user.role}
                  </span>
                </div>
                <button
                  className="icon-btn-header"
                  onClick={() => setIsProfileOpen(true)}
                  title="Profile Settings"
                  aria-label="Account Settings"
                >
                  <Settings size={15} />
                </button>
                <button
                  className="icon-btn-header"
                  onClick={logout}
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut size={16} />
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn-secondary"
                onClick={() => onNavigate('login')}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              >
                <LogIn size={14} />
                <span>Login</span>
              </button>
              <button
                className="btn-primary"
                onClick={() => onNavigate('register')}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              >
                <User size={14} />
                <span>Register</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Notification Drawer Modal */}
      <NotificationDrawer
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onNavigateReport={(repId) =>
          onNavigate(user?.role === UserRole.TECHNICIAN ? 'technician' : 'report-detail', repId)
        }
        onUnreadChange={(cnt) => setUnreadNotifCount(cnt)}
      />

      {/* Resident Profile & Settings Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </>
  );
};
