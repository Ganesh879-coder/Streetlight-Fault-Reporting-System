import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Mail, Lock, Phone, UserPlus, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({ onNavigate }) => {
  const { register, error, clearError } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (fullName.trim().length < 2) {
      setLocalError('Please enter your full name (minimum 2 characters).');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
      });
      // Redirect handled by parent component upon state change
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeError = localError || error;

  return (
    <div className="auth-card-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-badge">
            <UserPlus size={16} color="var(--accent-cyan)" />
            <span>Resident Registration</span>
          </div>
          <h2 className="auth-title">Create Resident Account</h2>
          <p className="auth-subtitle">
            Join fellow residents in Macche, Belagavi to report outages and monitor repair timelines.
          </p>
        </div>

        {activeError && (
          <div className="auth-error-banner" role="alert">
            <AlertCircle size={18} />
            <span>{activeError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="reg-name" className="form-label">
              Full Name *
            </label>
            <div className="input-wrap">
              <User size={18} className="input-icon" />
              <input
                id="reg-name"
                type="text"
                className="form-input"
                placeholder="Ramesh Patil"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-email" className="form-label">
              Email Address *
            </label>
            <div className="input-wrap">
              <Mail size={18} className="input-icon" />
              <input
                id="reg-email"
                type="email"
                className="form-input"
                placeholder="ramesh@macche.belagavi.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-phone" className="form-label">
              Mobile Phone (Optional)
            </label>
            <div className="input-wrap">
              <Phone size={18} className="input-icon" />
              <input
                id="reg-phone"
                type="tel"
                className="form-input"
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-password" className="form-label">
              Password (Min 8 Characters) *
            </label>
            <div className="input-wrap">
              <Lock size={18} className="input-icon" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                disabled={isSubmitting}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-confirm-password" className="form-label">
              Confirm Password *
            </label>
            <div className="input-wrap">
              <Lock size={18} className="input-icon" />
              <input
                id="reg-confirm-password"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="••••••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <span className="spinner-text">Creating Account...</span>
            ) : (
              <>
                <UserPlus size={18} />
                <span>Register as Resident</span>
              </>
            )}
          </button>
        </form>

        <div className="auth-footer">
          <span>Already registered?</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => onNavigate('login')}
          >
            <ArrowLeft size={14} style={{ display: 'inline', marginRight: 4 }} />
            Sign In Here
          </button>
        </div>
      </div>
    </div>
  );
};
