import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BookOpen, CalendarDays, Check, Clock, Moon, Sparkles, Sun } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useThemeStore } from '../lib/theme';
import { StudyOSLogo } from '../components/Icons';
import type { MeResponse } from '../components/AppShell';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Singapore',
  'Australia/Sydney',
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isDark, toggleLightDark } = useThemeStore();

  const { data: me } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
  });

  const [displayName, setDisplayName] = useState(me?.user.name || '');
  const [timeZone, setTimeZone] = useState(me?.settings.timeZone || 'Asia/Kolkata');
  const [weekStartDay, setWeekStartDay] = useState(0); // 0 = Monday
  const [weekdayTargetMinutes, setWeekdayTargetMinutes] = useState(90);
  const [sundayTargetMinutes, setSundayTargetMinutes] = useState(120);
  const [lightDayMinutes, setLightDayMinutes] = useState(45);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [quietHoursStart, setQuietHoursStart] = useState('22:30');
  const [quietHoursEnd, setQuietHoursEnd] = useState('07:00');
  const [importStarterPath, setImportStarterPath] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const weeklyHours = ((weekdayTargetMinutes * 6 + sundayTargetMinutes) / 60).toFixed(1).replace(/\.0$/, '');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/onboarding', {
        method: 'POST',
        json: {
          displayName: (displayName || me?.user.name || 'Learner').trim(),
          timeZone,
          weekStartDay,
          weekdayTargetMinutes,
          sundayTargetMinutes,
          lightDayMinutes,
          reminderEnabled,
          quietHoursStart,
          quietHoursEnd,
          importStarterPath,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Could not save onboarding settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ground)', padding: '32px 20px' }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <div className="between" style={{ marginBottom: 28 }}>
          <div className="brand fl" style={{ paddingLeft: 0, height: 'auto' }}>
            <StudyOSLogo size={29} />
            StudyOS
          </div>
          <button type="button" className="sbtn" onClick={toggleLightDark} aria-label="Toggle theme">
            {isDark ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>

        <div className="card" style={{ padding: '28px 32px' }}>
          <h1 style={{ fontFamily: 'Geist, sans-serif', fontSize: 30, letterSpacing: '-1.1px', margin: 0 }}>
            Set up your learning workspace
          </h1>
          <p className="muted" style={{ marginTop: 8, marginBottom: 24 }}>
            Your workspace starts cleanly at zero progress. Every setting below can be adjusted anytime in Settings.
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="ob-name">Your name</label>
                <input
                  id="ob-name"
                  className="so-input"
                  required
                  value={displayName || me?.user.name || ''}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Yash Prajapati"
                />
              </div>

              <div className="so-field-group">
                <label className="so-label" htmlFor="ob-tz">Local timezone</label>
                <select id="ob-tz" className="so-select" value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="card" style={{ padding: 18, marginTop: 8, marginBottom: 18, background: 'var(--soft)' }}>
              <div className="fl gap8" style={{ marginBottom: 12 }}>
                <Clock size={16} style={{ color: 'var(--accent)' }} />
                <strong>Weekly study targets ({weeklyHours} hours / week)</strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
                <div>
                  <label className="so-label" htmlFor="ob-wk">Mon–Sat (min/day)</label>
                  <input
                    id="ob-wk"
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    className="so-input"
                    value={weekdayTargetMinutes}
                    onChange={(e) => setWeekdayTargetMinutes(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="so-label" htmlFor="ob-sun">Sunday (min)</label>
                  <input
                    id="ob-sun"
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    className="so-input"
                    value={sundayTargetMinutes}
                    onChange={(e) => setSundayTargetMinutes(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="so-label" htmlFor="ob-light">Light day (min)</label>
                  <input
                    id="ob-light"
                    type="number"
                    min={15}
                    max={90}
                    step={15}
                    className="so-input"
                    value={lightDayMinutes}
                    onChange={(e) => setLightDayMinutes(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="so-label" htmlFor="ob-start">Week starts on</label>
                  <select id="ob-start" className="so-select" value={weekStartDay} onChange={(e) => setWeekStartDay(Number(e.target.value))}>
                    <option value={0}>Monday (recommended)</option>
                    <option value={6}>Sunday</option>
                  </select>
                </div>
              </div>
              <p className="f12 muted" style={{ marginTop: 10 }}>
                Default rotating shift study windows: Morning (8:00–9:30 PM), Evening (9:00–10:30 AM), Night (4:00–5:00 PM), Day off (2–3 hrs). Editable in Calendar & Settings.
              </p>
            </div>

            <div className="card" style={{ padding: 18, marginBottom: 18 }}>
              <div className="fl gap8" style={{ marginBottom: 12 }}>
                <BookOpen size={16} style={{ color: 'var(--accent)' }} />
                <strong>Starting roadmap</strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <button
                  type="button"
                  onClick={() => setImportStarterPath(true)}
                  className="card"
                  style={{
                    padding: 14,
                    textAlign: 'left',
                    borderColor: importStarterPath ? 'var(--orange)' : 'var(--border)',
                    background: importStarterPath ? 'var(--peach)' : 'var(--paper)',
                  }}
                >
                  <div className="between">
                    <strong>DevOps starter curriculum</strong>
                    {importStarterPath && <Check size={16} style={{ color: 'var(--accent)' }} />}
                  </div>
                  <p className="f12 muted" style={{ marginTop: 6 }}>
                    Full editable path from Linux, Networking & Shell to Docker, Kubernetes, Terraform, CI/CD & AWS — with hands-on labs and self-checks. All progress starts at 0%.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setImportStarterPath(false)}
                  className="card"
                  style={{
                    padding: 14,
                    textAlign: 'left',
                    borderColor: !importStarterPath ? 'var(--orange)' : 'var(--border)',
                    background: !importStarterPath ? 'var(--peach)' : 'var(--paper)',
                  }}
                >
                  <div className="between">
                    <strong>Start with a blank workspace</strong>
                    {!importStarterPath && <Check size={16} style={{ color: 'var(--accent)' }} />}
                  </div>
                  <p className="f12 muted" style={{ marginTop: 6 }}>
                    Create your own custom subjects, topics, tasks, and labs from scratch. You can import the starter curriculum later anytime.
                  </p>
                </button>
              </div>
            </div>

            <div className="between" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <label className="fl gap8 f13" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                />
                Enable study & review reminders
              </label>
              <div className="fl gap8 f12 muted">
                <CalendarDays size={14} /> Quiet hours:
                <input
                  type="time"
                  className="so-input"
                  style={{ width: 105, padding: '4px 8px' }}
                  value={quietHoursStart}
                  onChange={(e) => setQuietHoursStart(e.target.value)}
                />
                to
                <input
                  type="time"
                  className="so-input"
                  style={{ width: 105, padding: '4px 8px' }}
                  value={quietHoursEnd}
                  onChange={(e) => setQuietHoursEnd(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="so-notice" role="alert">
                {error}
              </div>
            )}

            <div className="between">
              <span className="f12 muted fl gap6">
                <Sparkles size={14} /> Works 100% locally with zero API keys required.
              </span>
              <button type="submit" className="btn primary lg" disabled={busy}>
                {busy ? 'Setting up workspace…' : 'Enter StudyOS'} <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
