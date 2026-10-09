import React from 'react';
import { Lightbulb, MapPin, User, LogOut, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '@streetlight-care/shared';

interface HeaderProps {
  onNavigate: (tab: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ onNavigate }) => {
  const { user, isAuthenticated, logout } = useAuth();

  return (
    <header className="app-header">
      <div className="brand-wrapper" onClick={() => onNavigate('home')} style={{ cursor: 'pointer' }}>
        <div className="brand-icon-wrap">
          <Lightbulb size={24} color="#ffffff" />
        </div>
        <div>
          <h1 className="brand-title">Streetlight Care</h1>
          <div className="brand-subtitle">
            <span className="badge-location">
              <MapPin size={10} /> Macche, Belagavi
            </span>
          </div>
        </div>
      </div>

      <div className="auth-header-actions">
        {isAuthenticated && user ? (
          <div className="user-pill">
            <div className="user-pill-info">
              <span className="user-pill-name">{user.fullName.split(' ')[0]}</span>
              <span className={`user-role-badge ${user.role === UserRole.ADMIN ? 'admin' : 'resident'}`}>
                {user.role}
              </span>
            </div>
            <button
              className="icon-btn-header"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
            </button>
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
  );
};
