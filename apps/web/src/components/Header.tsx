import React from 'react';
import { Lightbulb, MapPin, Shield, User } from 'lucide-react';
import { UserRole } from '@streetlight-care/shared';

interface HeaderProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentRole, onRoleChange }) => {
  return (
    <header className="app-header">
      <div className="brand-wrapper">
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

      <div className="role-switcher" role="group" aria-label="Select User Role">
        <button
          className={`role-pill-btn ${currentRole === UserRole.RESIDENT ? 'active' : ''}`}
          onClick={() => onRoleChange(UserRole.RESIDENT)}
        >
          <User size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: -1 }} />
          Resident
        </button>
        <button
          className={`role-pill-btn ${currentRole === UserRole.ADMIN ? 'active' : ''}`}
          onClick={() => onRoleChange(UserRole.ADMIN)}
        >
          <Shield size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: -1 }} />
          Admin
        </button>
      </div>
    </header>
  );
};
