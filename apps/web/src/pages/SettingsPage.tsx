import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Download, Shield, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch, clearUserOfflineData } from '../lib/api';
import { useThemeStore } from '../lib/theme';
import type { MeResponse } from '../components/AppShell';

export function SettingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { preference, setPreference } = useThemeStore();

  const { data: me } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
  });

  const { data: caps } = useQuery<{
    googleEnabled: boolean;
    smtpConfigured: boolean;
    webPushConfigured: boolean;
    webPushPublicKey: string | null;
    aiConfigured: boolean;
    aiProvider: string;
    githubConfigured: boolean;
    youtubeConfigured: boolean;
  }>({
    queryKey: ['auth-capabilities'],
    queryFn: () => apiFetch('/api/auth/capabilities'),
  });

  const { data: sessionsData, refetch: refetchSessions } = useQuery<{
    sessions: Array<{ id: string; userAgent: string | null; ipAddress: string | null; createdAt: string; current: boolean }>;
  }>({
    queryKey: ['auth-sessions'],
    queryFn: () => apiFetch('/api/sessions/auth'),
  });

  const { data: jobsData } = useQuery<{
    jobs: Array<{ id: string; type: string; status: string; attempts: number; lastError: string | null; createdAt: string }>;
  }>({
    queryKey: ['worker-jobs'],
    queryFn: () => apiFetch('/api/settings/jobs'),
  });

  const [displayName, setDisplayName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('Personal workspace');
  const [timeZone, setTimeZone] = useState('Asia/Kolkata');
  const [weekdayTarget, setWeekdayTarget] = useState(90);
  const [sundayTarget, setSundayTarget] = useState(120);
  const [lightDay, setLightDay] = useState(45);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState('');

  // Optional AI preview state
  const [aiContext, setAiContext] = useState('');
  const [aiPreview, setAiPreview] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState('');

  useEffect(() => {
    if (!me) return;
    setDisplayName(me.user.name);
    setWorkspaceName(me.settings.workspaceName);
    setTimeZone(me.settings.timeZone);
    setWeekdayTarget(me.settings.weekdayTargetMinutes);
    setSundayTarget(me.settings.sundayTargetMinutes);
    setLightDay(me.settings.lightDayMinutes);
    setReminderEnabled(me.settings.reminderEnabled);
    setAllowRegistration(me.settings.allowRegistration);
    setAiEnabled(me.settings.aiEnabled);
  }, [me]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSavedNotice('');
    await apiFetch('/api/settings', {
      method: 'PATCH',
      json: {
        displayName,
        workspaceName,
        theme: preference,
        timeZone,
        weekdayTargetMinutes: weekdayTarget,
        sundayTargetMinutes: sundayTarget,
        lightDayMinutes: lightDay,
        weeklyGoalMinutes: weekdayTarget * 6 + sundayTarget,
        reminderEnabled,
        allowRegistration,
        aiEnabled,
      },
    });
    setSavedNotice('Settings saved.');
    queryClient.invalidateQueries({ queryKey: ['me'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }

  async function handleDeleteAccount() {
    await apiFetch('/api/account', { method: 'DELETE', json: { confirmEmail: confirmDeleteEmail } });
    clearUserOfflineData(me?.user.id);
    queryClient.clear();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Settings</h1>
          <div className="under">Profile, theme, rotating shifts, reminders, sessions, optional integrations & data portability</div>
        </div>
        <a href="/api/export/workspace" download className="btn">
          <Download size={15} /> Export workspace JSON
        </a>
      </div>

      {savedNotice && <div className="so-notice" role="status" style={{ marginBottom: 16 }}>{savedNotice}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 20 }}>
        {/* Left: Core Preferences */}
        <form onSubmit={handleSave} className="card" style={{ padding: 22 }}>
          <h2 style={{ marginBottom: 16 }}>Workspace & Study Targets</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="so-field-group">
              <label className="so-label" htmlFor="st-name">Display name</label>
              <input id="st-name" className="so-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label" htmlFor="st-ws">Workspace label</label>
              <input id="st-ws" className="so-input" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label" htmlFor="st-theme">Theme preference</label>
              <select
                id="st-theme"
                className="so-select"
                value={preference}
                onChange={(e) => setPreference(e.target.value as 'light' | 'dark' | 'system')}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </div>
            <div className="so-field-group">
              <label className="so-label" htmlFor="st-tz">IANA Timezone</label>
              <input id="st-tz" className="so-input" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Mon–Sat target (min)</label>
              <input type="number" className="so-input" value={weekdayTarget} onChange={(e) => setWeekdayTarget(Number(e.target.value))} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Sunday target (min)</label>
              <input type="number" className="so-input" value={sundayTarget} onChange={(e) => setSundayTarget(Number(e.target.value))} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Light day (min)</label>
              <input type="number" className="so-input" value={lightDay} onChange={(e) => setLightDay(Number(e.target.value))} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '10px 0 18px' }}>
            <label className="fl gap8 f13" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={reminderEnabled} onChange={(e) => setReminderEnabled(e.target.checked)} />
              Enable in-app reminders and due review notifications
            </label>
            {me?.user.role === 'OWNER' && (
              <label className="fl gap8 f13" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={allowRegistration} onChange={(e) => setAllowRegistration(e.target.checked)} />
                Allow new user registrations (Owner policy)
              </label>
            )}
            <label className="fl gap8 f13" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
              Enable optional AI helper (off by default; requires server API key)
            </label>
          </div>

          <button type="submit" className="btn primary">Save preferences</button>
        </form>

        {/* Right: Capabilities, Sessions, Worker Status & Optional AI Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: 18 }}>
            <h3 className="fl gap8" style={{ marginBottom: 10 }}><Bell size={16} /> Optional integrations status</h3>
            <p className="f12 muted" style={{ marginBottom: 10 }}>
              Core StudyOS features operate without external subscriptions or API keys.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }} className="f13">
              <div className="between"><span>Google OAuth</span><span className="so-badge">{caps?.googleEnabled ? 'Configured' : 'Disabled (email auth active)'}</span></div>
              <div className="between"><span>SMTP / Mail</span><span className="so-badge">{caps?.smtpConfigured ? 'Configured' : 'Not configured'}</span></div>
              <div className="between"><span>VAPID Web Push</span><span className="so-badge">{caps?.webPushConfigured ? 'Ready' : 'In-app fallback'}</span></div>
              <div className="between"><span>Optional AI ({caps?.aiProvider || 'none'})</span><span className="so-badge">{caps?.aiConfigured ? 'Configured' : 'Off'}</span></div>
              <div className="between"><span>YouTube Data API</span><span className="so-badge">{caps?.youtubeConfigured ? 'Configured' : 'Manual entry mode'}</span></div>
            </div>
          </div>

          <div className="card" style={{ padding: 18 }}>
            <h3 className="fl gap8" style={{ marginBottom: 10 }}><Sparkles size={16} /> Optional AI context preview</h3>
            <textarea
              className="so-textarea f12"
              rows={2}
              placeholder="Paste study context to preview secret redaction before any AI call..."
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
            />
            <button
              type="button"
              className="btn sm"
              style={{ marginTop: 8 }}
              onClick={async () => {
                const res = await apiFetch<{ redactedPayloadPreview: string; notice: string }>('/api/ai/preview-context', {
                  method: 'POST',
                  json: { contextText: aiContext },
                });
                setAiPreview(res.redactedPayloadPreview);
                setAiNotice(res.notice);
              }}
            >
              Preview redacted payload
            </button>
            {aiNotice && <div className="f12 muted" style={{ marginTop: 8 }}>{aiNotice}</div>}
            {aiPreview !== null && <pre className="mono f12 card" style={{ padding: 8, marginTop: 6 }}>{aiPreview || '(empty)'}</pre>}
          </div>

          <div className="card" style={{ padding: 18 }}>
            <h3 className="fl gap8" style={{ marginBottom: 10 }}><Shield size={16} /> Active sessions</h3>
            {(sessionsData?.sessions ?? []).map((s) => (
              <div key={s.id} className="between f12" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
                <span>{s.current ? 'Current session' : (s.userAgent?.slice(0, 32) || 'Session')}</span>
                {!s.current && (
                  <button
                    type="button"
                    className="ac"
                    onClick={async () => {
                      await apiFetch(`/api/sessions/auth/${s.id}`, { method: 'DELETE' });
                      void refetchSessions();
                    }}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: 18 }}>
            <h3 style={{ marginBottom: 8 }}>Background jobs</h3>
            {(jobsData?.jobs ?? []).length === 0 ? (
              <p className="f12 muted">No background jobs queued yet.</p>
            ) : (
              (jobsData?.jobs ?? []).slice(0, 5).map((j) => (
                <div key={j.id} className="between f12" style={{ padding: '5px 0', borderTop: '1px solid var(--line)' }}>
                  <span>{j.type}</span>
                  <span className="so-badge">{j.status}{j.lastError ? ` (${j.lastError.slice(0, 24)})` : ''}</span>
                </div>
              ))
            )}
          </div>

          <div className="card" style={{ padding: 18, borderColor: 'var(--peachline)' }}>
            <h3 className="fl gap8 ac" style={{ marginBottom: 8 }}><Trash2 size={15} /> Danger zone</h3>
            <p className="f12 muted" style={{ marginBottom: 8 }}>
              Type your email ({me?.user.email}) to permanently delete your account and all private data.
            </p>
            <div className="fl gap8">
              <input className="so-input" placeholder={me?.user.email} value={confirmDeleteEmail} onChange={(e) => setConfirmDeleteEmail(e.target.value)} />
              <button
                type="button"
                className="btn sm"
                disabled={!me || confirmDeleteEmail.toLowerCase() !== me.user.email.toLowerCase()}
                onClick={handleDeleteAccount}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
