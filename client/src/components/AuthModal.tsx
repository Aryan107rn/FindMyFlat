import { useEffect, useState, type FormEvent } from 'react';
import type { PublicUser, UserRole } from '@findmyflat/shared';
import { LogOut, ShieldCheck, UserRound, X } from 'lucide-react';
import { api } from '../api';

interface AuthModalProps {
  open: boolean;
  user: PublicUser | null;
  initialMode?: 'login' | 'register';
  initialRole?: Extract<UserRole, 'tenant' | 'owner'>;
  onClose: () => void;
  onAuthenticated: (user: PublicUser) => Promise<void> | void;
  onLogout: () => Promise<void> | void;
}

export function AuthModal({
  open,
  user,
  initialMode = 'login',
  initialRole = 'tenant',
  onClose,
  onAuthenticated,
  onLogout,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Extract<UserRole, 'tenant' | 'owner'>>(initialRole);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setRole(initialRole);
      setError(null);
    }
  }, [open, initialMode, initialRole]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name, email, password, phone, role })
          : await api.login({ email, password });
      await onAuthenticated(res.user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet auth-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Account">
        <div className="modal-head">
          <h2>{user ? 'Your FindMyFlat Account' : mode === 'login' ? 'Sign In' : 'Create Account'}</h2>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {user ? (
          <div className="modal-body">
            <div className="account-card">
              <div className="account-avatar">
                <UserRound size={22} />
              </div>
              <div>
                <strong>{user.name}</strong>
                <div className="account-meta">{user.email}</div>
                {user.phone && <div className="account-meta">{user.phone}</div>}
                <span className="tier-pill role-badge">
                  <ShieldCheck size={12} /> {user.role}
                </span>
              </div>
            </div>
            <p className="bench-note" style={{ marginTop: 12 }}>
              {user.role === 'owner' || user.role === 'admin'
                ? 'You can post new Nagpur listings, manage your own properties, and respond to tenant visit requests.'
                : 'Your saved flats stay synced to your account, and you can request property visits directly.'}
            </p>
            <div className="modal-foot" style={{ paddingInline: 0, borderTop: 'none' }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
              >
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="modal-body">
            <div className="auth-switch">
              <button
                type="button"
                className={`pop-pill ${mode === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`pop-pill ${mode === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
              >
                Register
              </button>
            </div>

            {mode === 'register' && (
              <>
                <div className="form-field">
                  <label htmlFor="auth-name">Full Name</label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g., Aarav Deshmukh"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="auth-role">I am signing up as</label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as Extract<UserRole, 'tenant' | 'owner'>)}
                  >
                    <option value="tenant">Tenant (Save flats &amp; request visits)</option>
                    <option value="owner">Owner / Broker (Post &amp; manage listings)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="auth-phone">Phone (optional)</label>
                  <input
                    id="auth-phone"
                    type="tel"
                    placeholder="+91 98230 00000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="form-field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && <div className="form-error">{error}</div>}

            <div className="modal-foot" style={{ paddingInline: 0, borderTop: 'none' }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
