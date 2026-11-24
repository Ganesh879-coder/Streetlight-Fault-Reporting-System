import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  X,
  ShieldCheck,
  Save,
} from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, refreshUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }

    if (isChangingPassword) {
      if (!currentPassword) {
        setErrorMsg('Please enter your current password to set a new password.');
        return;
      }
      if (newPassword.length < 8) {
        setErrorMsg('New password must be at least 8 characters long.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('New passwords do not match.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, string> = {
        fullName: fullName.trim(),
        phone: phone.trim(),
      };

      if (isChangingPassword && newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await fetch('/api/v1/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to update profile.');
      }

      setSuccessMsg('Profile settings updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      confirmPassword && setConfirmPassword('');
      setIsChangingPassword(false);
      await refreshUser();
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred while updating profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex-center gap-2">
            <div className="icon-badge">
              <ShieldCheck size={20} color="var(--accent-cyan)" />
            </div>
            <div>
              <h3 className="modal-title">Resident Profile & Settings</h3>
              <p className="modal-subtitle">Manage your personal details and account credentials</p>
            </div>
          </div>
          <button className="btn-icon-subtle" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {errorMsg && (
            <div className="alert-box error mb-3">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="alert-box success mb-3">
              <CheckCircle2 size={16} color="var(--accent-emerald)" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Account Summary */}
          <div className="profile-hero-chip mb-3">
            <div className="user-avatar-lg">
              {fullName.charAt(0).toUpperCase() || 'R'}
            </div>
            <div>
              <div className="font-semibold text-lg">{fullName || 'Resident'}</div>
              <div className="text-muted text-xs flex-center gap-2">
                <span>{user.email}</span>
                <span>•</span>
                <span className="badge-role-tag">{user.role}</span>
              </div>
            </div>
          </div>

          {/* Full Name */}
          <div className="form-group">
            <label className="form-label" htmlFor="profile-fullname">
              Full Name *
            </label>
            <div className="input-wrap">
              <User size={16} className="input-icon" />
              <input
                id="profile-fullname"
                type="text"
                className="form-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Email (Read only) */}
          <div className="form-group">
            <label className="form-label" htmlFor="profile-email">
              Email Address (Verified)
            </label>
            <div className="input-wrap">
              <Mail size={16} className="input-icon" />
              <input
                id="profile-email"
                type="email"
                className="form-input text-muted"
                value={user.email}
                disabled
              />
            </div>
          </div>

          {/* Phone */}
          <div className="form-group">
            <label className="form-label" htmlFor="profile-phone">
              Phone Number
            </label>
            <div className="input-wrap">
              <Phone size={16} className="input-icon" />
              <input
                id="profile-phone"
                type="tel"
                className="form-input"
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Password Change Toggle */}
          <div className="password-accordion-toggle mt-3 pt-2">
            <button
              type="button"
              className="btn-text-subtle font-semibold"
              onClick={() => setIsChangingPassword(!isChangingPassword)}
            >
              <Lock size={14} />
              <span>{isChangingPassword ? 'Cancel Password Change' : 'Change Password'}</span>
            </button>
          </div>

          {isChangingPassword && (
            <div className="password-fields-box mt-2 p-3 bg-card-subtle rounded-md">
              <div className="form-group mb-2">
                <label className="form-label text-xs" htmlFor="curr-password">
                  Current Password *
                </label>
                <div className="input-wrap">
                  <Lock size={14} className="input-icon" />
                  <input
                    id="curr-password"
                    type={showPasswords ? 'text' : 'password'}
                    className="form-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    required={isChangingPassword}
                  />
                </div>
              </div>

              <div className="form-group mb-2">
                <label className="form-label text-xs" htmlFor="new-password">
                  New Password (Min 8 Chars) *
                </label>
                <div className="input-wrap">
                  <Lock size={14} className="input-icon" />
                  <input
                    id="new-password"
                    type={showPasswords ? 'text' : 'password'}
                    className="form-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    required={isChangingPassword}
                  />
                </div>
              </div>

              <div className="form-group mb-2">
                <label className="form-label text-xs" htmlFor="confirm-new-password">
                  Confirm New Password *
                </label>
                <div className="input-wrap">
                  <Lock size={14} className="input-icon" />
                  <input
                    id="confirm-new-password"
                    type={showPasswords ? 'text' : 'password'}
                    className="form-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    required={isChangingPassword}
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn-text-subtle text-xs mt-1"
                onClick={() => setShowPasswords(!showPasswords)}
              >
                {showPasswords ? <EyeOff size={12} /> : <Eye size={12} />}
                <span>{showPasswords ? 'Hide Passwords' : 'Show Passwords'}</span>
              </button>
            </div>
          )}

          <div className="modal-footer mt-4 flex-between">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <div className="spinner-sm" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
