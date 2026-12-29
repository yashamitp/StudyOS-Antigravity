import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, LockKeyhole, Mail, Moon, Sun, User } from 'lucide-react';
import { StudyOSLogin, type Credentials } from '../login/StudyOSLogin';
import { useThemeStore } from '../lib/theme';
import { apiFetch, type ApiError } from '../lib/api';

interface Capabilities {
  googleEnabled: boolean;
  showAllLoginProviders: boolean;
  registrationOpen: boolean;
  smtpConfigured: boolean;
}

function getSafeReturnTo(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login') || raw.startsWith('/register')) {
    return null;
  }
  return raw;
}

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { isDark, toggleLightDark } = useThemeStore();

  const { data: caps } = useQuery<Capabilities>({
    queryKey: ['auth-capabilities'],
    queryFn: () => apiFetch<Capabilities>('/api/auth/capabilities'),
    staleTime: 60_000,
  });

  // Redirect already-authenticated users unless explicitly visiting login in test capture
  useEffect(() => {
    if (params.get('force') === '1') return;
    apiFetch<{ user: { onboardingCompleted: boolean } }>('/api/me')
      .then((me) => {
        const dest = getSafeReturnTo(params.get('returnTo'));
        if (!me.user.onboardingCompleted) navigate('/onboarding', { replace: true });
        else navigate(dest || '/dashboard', { replace: true });
      })
      .catch(() => {
        // Not signed in — stay on login
      });
  }, [navigate, params]);

  async function handleSignIn(input: Credentials) {
    const res = await fetch('/api/auth/sign-in/email', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        rememberMe: input.rememberMe,
      }),
    });

    if (!res.ok) {
      throw new Error('Authentication failed');
    }

    // Confirm server session before routing (Section 5.2)
    const me = await apiFetch<{ user: { onboardingCompleted: boolean }; settings: { theme?: string } }>('/api/me');
    queryClient.setQueryData(['me'], me);
    const dest = getSafeReturnTo(params.get('returnTo'));
    if (!me.user.onboardingCompleted) {
      navigate('/onboarding', { replace: true });
    } else {
      navigate(dest || '/dashboard', { replace: true });
    }
  }

  async function handleGoogle() {
    if (!caps?.googleEnabled) {
      throw new Error('Google OAuth is not configured on this server.');
    }
    const callbackURL = `${window.location.origin}${getSafeReturnTo(params.get('returnTo')) || '/dashboard'}`;
    const res = await fetch('/api/auth/sign-in/social', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL }),
    });
    if (!res.ok) {
      throw new Error('Google sign-in failed');
    }
    const data = (await res.json()) as { url?: string };
    if (data.url) {
      window.location.assign(data.url);
    } else {
      throw new Error('Missing OAuth redirect URL');
    }
  }

  const showGoogle = Boolean(caps?.googleEnabled || caps?.showAllLoginProviders);
  const showRegister = caps ? caps.registrationOpen || caps.showAllLoginProviders : true;
  const showReset = caps ? caps.smtpConfigured || caps.showAllLoginProviders : true;

  return (
    <StudyOSLogin
      dark={isDark}
      onToggleTheme={toggleLightDark}
      onSignIn={handleSignIn}
      onGoogle={showGoogle ? handleGoogle : undefined}
      resetHref={showReset ? '/forgot-password' : undefined}
      registerHref={showRegister ? '/register' : undefined}
    />
  );
}

function AuthSplitShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { isDark, toggleLightDark } = useThemeStore();
  return (
    <main className="so-auth">
      <div className="so-scene">
        <div className="so-wordmark">
          <span aria-hidden="true" />
          StudyOS
        </div>
      </div>
      <section className="so-pane" aria-labelledby="so-auth-heading">
        <button
          type="button"
          className="so-theme"
          onClick={toggleLightDark}
          aria-label={isDark ? 'Use light mode' : 'Use dark mode'}
        >
          {isDark ? <Moon size={19} /> : <Sun size={20} />}
        </button>
        <div className="so-welcome">
          <h1 id="so-auth-heading">{title}</h1>
          <p>{subtitle}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: caps } = useQuery<Capabilities>({
    queryKey: ['auth-capabilities'],
    queryFn: () => apiFetch<Capabilities>('/api/auth/capabilities'),
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/sign-up/email', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || 'Could not create account. Registration may be closed or email already exists.');
      }
      const me = await apiFetch('/api/me');
      queryClient.setQueryData(['me'], me);
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Could not create account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell title="Create account" subtitle="Set up your private StudyOS workspace.">
      {caps && !caps.registrationOpen ? (
        <div className="so-notice" role="alert">
          New account registration is currently disabled by the workspace owner. Contact the owner or sign in with an existing account.
        </div>
      ) : (
        <form onSubmit={onSubmit} aria-busy={busy}>
          <label htmlFor="reg-name">Full name</label>
          <div className="so-field" style={{ marginBottom: 16 }}>
            <User size={17} aria-hidden="true" />
            <input
              id="reg-name"
              name="name"
              type="text"
              required
              autoComplete="name"
              placeholder="Yash Prajapati"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <label htmlFor="reg-email">Email address</label>
          <div className="so-field" style={{ marginBottom: 16 }}>
            <Mail size={17} aria-hidden="true" />
            <input
              id="reg-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <label htmlFor="reg-pass">Password (8+ characters)</label>
          <div className="so-field" style={{ marginBottom: 20 }}>
            <LockKeyhole size={17} aria-hidden="true" />
            <input
              id="reg-pass"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div role="alert" className="so-notice">
              {error}
            </div>
          )}

          <button className="so-submit" type="submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      )}
      <div className="so-signup">
        Already have an account? <Link to="/login">Sign in</Link>
      </div>
    </AuthSplitShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await fetch('/api/auth/request-password-reset', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          redirectTo: `${window.location.origin}/reset-password`,
        }),
      });
    } catch {
      // Always show generic response to prevent account enumeration
    } finally {
      setBusy(false);
      setSubmitted(true);
    }
  }

  return (
    <AuthSplitShell title="Reset password" subtitle="We will send a single-use recovery link if an account matches.">
      {submitted ? (
        <div>
          <div className="so-notice" role="status">
            If an account exists for <strong>{email}</strong>, a single-use password reset link has been sent. Check your inbox (or local dev mail catcher).
          </div>
          <Link to="/login" className="so-google" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: 'var(--txt)' }}>
            <ArrowLeft size={16} /> Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} aria-busy={busy}>
          <label htmlFor="fp-email">Email address</label>
          <div className="so-field" style={{ marginBottom: 20 }}>
            <Mail size={17} aria-hidden="true" />
            <input
              id="fp-email"
              type="email"
              name="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button className="so-submit" type="submit" disabled={busy}>
            {busy ? 'Sending link…' : 'Send reset link'} <ArrowRight size={17} />
          </button>
        </form>
      )}
      <div className="so-signup">
        Remembered your password? <Link to="/login">Sign in</Link>
      </div>
    </AuthSplitShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      setError('Reset token is missing or expired. Request a new password reset link.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: password, token }),
      });
      if (!res.ok) {
        throw new Error('This reset link is invalid or has expired. Please request a new one.');
      }
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 1800);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell title="Set new password" subtitle="Choose a fresh password for your StudyOS account.">
      {done ? (
        <div className="so-notice" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <CheckCircle2 size={18} style={{ color: 'var(--g)' }} />
          Password updated! Redirecting to sign in…
        </div>
      ) : (
        <form onSubmit={onSubmit} aria-busy={busy}>
          <label htmlFor="rp-pass">New password</label>
          <div className="so-field" style={{ marginBottom: 16 }}>
            <LockKeyhole size={17} />
            <input
              id="rp-pass"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <label htmlFor="rp-confirm">Confirm new password</label>
          <div className="so-field" style={{ marginBottom: 20 }}>
            <LockKeyhole size={17} />
            <input
              id="rp-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Repeat password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          {error && (
            <div role="alert" className="so-notice">
              {error}
            </div>
          )}
          <button className="so-submit" type="submit" disabled={busy}>
            {busy ? 'Updating password…' : 'Update password'} <ArrowRight size={17} />
          </button>
        </form>
      )}
      <div className="so-signup">
        <Link to="/login">Back to sign in</Link>
      </div>
    </AuthSplitShell>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');
  const [msg, setMsg] = useState('Verifying your email address…');

  useEffect(() => {
    if (!token) {
      setState('err');
      setMsg('Verification token is missing.');
      return;
    }
    fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`, { credentials: 'include' })
      .then((r) => {
        if (!r.ok) throw new Error('Verification link is invalid or expired.');
        setState('ok');
        setMsg('Email verified! You can now continue to your workspace.');
      })
      .catch((e: ApiError) => {
        setState('err');
        setMsg(e.message || 'Verification failed.');
      });
  }, [token]);

  return (
    <AuthSplitShell title="Email verification" subtitle="Confirming your account address.">
      <div className="so-notice" role="status">
        {msg}
      </div>
      {state !== 'loading' && (
        <Link to="/dashboard" className="so-submit" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
          Open workspace <ArrowRight size={17} />
        </Link>
      )}
    </AuthSplitShell>
  );
}
