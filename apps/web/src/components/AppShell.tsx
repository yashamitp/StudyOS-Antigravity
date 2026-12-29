import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart2,
  Bell,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  FlaskConical,
  FolderClosed,
  Layers,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Moon,
  NotebookText,
  PanelLeft,
  Search,
  Settings,
  SquareCheckBig,
  Sun,
  Timer,
  BookOpen,
  Award,
  Sparkles,
  GraduationCap,
} from 'lucide-react';
import { apiFetch, clearUserOfflineData } from '../lib/api';
import { useThemeStore } from '../lib/theme';
import { DefaultAvatar, StudyOSLogo } from './Icons';

export interface MeResponse {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    role: string;
    onboardingCompleted: boolean;
  };
  settings: {
    workspaceName: string;
    theme: string;
    timeZone: string;
    weeklyGoalMinutes: number;
    weekdayTargetMinutes: number;
    sundayTargetMinutes: number;
    lightDayMinutes: number;
    reminderEnabled: boolean;
    aiEnabled: boolean;
    allowRegistration: boolean;
  };
  badges: {
    openTasksCount: number;
    dueReviewDecksCount: number;
    unreadNotificationsCount: number;
  };
  activeFocus: { id: string; title: string; status: string } | null;
  gamification: { totalXp: number; level: number; progressPercent: number };
  localDateKey: string;
}

const ROUTE_BREADCRUMBS: Record<string, [string, string]> = {
  '/dashboard': ['Workspace', 'Dashboard'],
  '/calendar': ['Workspace', 'Calendar'],
  '/tasks': ['Workspace', 'Tasks'],
  '/analytics': ['Workspace', 'Analytics'],
  '/roadmap': ['Learning', 'Roadmap'],
  '/review': ['Learning', 'Review'],
  '/notes': ['Library', 'Notes'],
  '/labs': ['Library', 'Labs'],
  '/projects': ['Library', 'Projects'],
  '/settings': ['Workspace', 'Settings'],
  '/courses': ['Learning', 'Courses'],
  '/interviews': ['Learning', 'Interview prep'],
};

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isDark, toggleLightDark } = useThemeStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const { data: me } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
  });

  const { data: notifData, refetch: refetchNotifs } = useQuery<{
    notifications: Array<{ id: string; kind: string; title: string; body: string; href: string | null; readAt: string | null }>;
  }>({
    queryKey: ['notifications'],
    queryFn: () => apiFetch('/api/notifications'),
    enabled: notifOpen,
  });

  const { data: searchRes } = useQuery<{
    tasks: Array<{ id: string; title: string }>;
    topics: Array<{ id: string; title: string }>;
    notes: Array<{ id: string; title: string }>;
    labs: Array<{ id: string; title: string }>;
    projects: Array<{ id: string; title: string }>;
    decks: Array<{ id: string; title: string }>;
  }>({
    queryKey: ['search', cmdQuery],
    queryFn: () => apiFetch(`/api/search?q=${encodeURIComponent(cmdQuery)}`),
    enabled: cmdOpen && cmdQuery.trim().length > 0,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const [sectionCrumb, pageCrumb] = ROUTE_BREADCRUMBS[location.pathname] ?? ['Workspace', 'Dashboard'];

  async function handleSignOut() {
    const uid = me?.user.id;
    await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' }).catch(() => undefined);
    clearUserOfflineData(uid);
    queryClient.clear();
    navigate('/login', { replace: true });
  }

  const tasksBadge = me?.badges.openTasksCount ?? 0;
  const reviewBadge = me?.badges.dueReviewDecksCount ?? 0;
  const hasUnreadNotifs = (me?.badges.unreadNotificationsCount ?? 0) > 0;

  return (
    <div className="app-shell">
      <aside
        className={`so-sidebar${sidebarCollapsed ? ' collapsed' : ''}${mobileMenuOpen ? ' mobile-open' : ''}`}
        aria-label="Primary navigation"
      >
        <NavLink to="/dashboard" className="brand fl" onClick={() => setMobileMenuOpen(false)}>
          <StudyOSLogo size={29} />
          StudyOS
        </NavLink>

        <section>
          <div className="cat">Workspace</div>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <LayoutDashboard size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Dashboard
              </>
            )}
          </NavLink>
          <NavLink
            to="/calendar"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <CalendarDays size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Calendar
              </>
            )}
          </NavLink>
          <NavLink
            to="/tasks"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <SquareCheckBig size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Tasks
                {tasksBadge > 0 && <small>{tasksBadge}</small>}
              </>
            )}
          </NavLink>
          <NavLink
            to="/analytics"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <BarChart2 size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Analytics
              </>
            )}
          </NavLink>
        </section>

        <section>
          <div className="cat">Learning</div>
          <NavLink
            to="/roadmap"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <MapIcon size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Roadmap
              </>
            )}
          </NavLink>
          <NavLink
            to="/focus"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <Timer size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Focus mode
              </>
            )}
          </NavLink>
          <NavLink
            to="/review"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <Layers size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Review
                {reviewBadge > 0 && <small>{reviewBadge}</small>}
              </>
            )}
          </NavLink>
        </section>

        <section>
          <div className="cat">Library</div>
          <NavLink
            to="/notes"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <NotebookText size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Notes
              </>
            )}
          </NavLink>
          <NavLink
            to="/labs"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <FlaskConical size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Labs
              </>
            )}
          </NavLink>
          <NavLink
            to="/projects"
            className={({ isActive }) => `nav fl ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            {({ isActive }) => (
              <>
                <FolderClosed size={18} strokeWidth={isActive ? 2 : 1.7} className="ico" />
                Projects
              </>
            )}
          </NavLink>
        </section>

        <NavLink
          to="/settings"
          className={({ isActive }) => `settings nav fl ${isActive ? 'active' : ''}`}
          onClick={() => setMobileMenuOpen(false)}
        >
          <Settings size={18} strokeWidth={1.75} className="ico" />
          Settings
        </NavLink>

        {profileOpen && (
          <div className="so-profile-menu" role="menu">
            <button type="button" className="so-menu-item" onClick={() => { setProfileOpen(false); navigate('/courses'); }}>
              <BookOpen size={15} /> Courses & Resources
            </button>
            <button type="button" className="so-menu-item" onClick={() => { setProfileOpen(false); navigate('/interviews'); }}>
              <GraduationCap size={15} /> Interview prep & Question bank
            </button>
            <button type="button" className="so-menu-item" onClick={() => { setProfileOpen(false); navigate('/analytics?tab=achievements'); }}>
              <Award size={15} /> Achievements & Weekly report
            </button>
            <button type="button" className="so-menu-item" onClick={() => { setProfileOpen(false); setCmdOpen(true); }}>
              <Sparkles size={15} /> Command palette & AI helper
            </button>
            <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
            <button type="button" className="so-menu-item" onClick={handleSignOut} style={{ color: 'var(--accent)' }}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        )}

        <button
          type="button"
          className="profile fl"
          onClick={() => setProfileOpen((v) => !v)}
          aria-expanded={profileOpen}
          aria-label="Workspace account menu"
        >
          <DefaultAvatar name={me?.user.name || 'User'} image={me?.user.image} />
          <div>
            <b>{me?.user.name || 'Loading...'}</b>
            <span>{me?.settings.workspaceName || 'Personal workspace'}</span>
          </div>
          <ChevronsUpDown size={16} strokeWidth={1.65} className="ico" style={{ marginLeft: 'auto', color: 'var(--sub)' }} />
        </button>
      </aside>

      <main className="so-main">
        {!online && (
          <div className="so-offline-banner" role="status">
            Offline mode — viewing cached shell. Note drafts are saved locally and will sync when connection resumes.
          </div>
        )}

        <header className="so-header between">
          <div className="fl gap12">
            <button
              type="button"
              aria-label="Toggle navigation panel"
              onClick={() => {
                if (window.innerWidth <= 1100) {
                  setMobileMenuOpen((v) => !v);
                } else {
                  setSidebarCollapsed((v) => !v);
                }
              }}
            >
              <PanelLeft size={18} strokeWidth={1.75} className="ico" />
            </button>
            <div className="sep" />
            <span>{sectionCrumb}</span>
            <ChevronRight size={14} strokeWidth={1.6} className="ico crumb-chevron" />
            <strong>{pageCrumb}</strong>
          </div>

          <div className="fl gap18" style={{ position: 'relative' }}>
            <button
              type="button"
              className="search fl"
              onClick={() => setCmdOpen(true)}
              aria-label="Open search and command palette"
            >
              <Search size={16} strokeWidth={1.75} className="ico" />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>

            <button
              type="button"
              onClick={toggleLightDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
            >
              {isDark ? <Moon size={19} strokeWidth={1.75} className="ico" /> : <Sun size={19} strokeWidth={1.75} className="ico" />}
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={`bell${hasUnreadNotifs ? ' has-unread' : ''}`}
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell size={18} strokeWidth={1.75} className="ico" />
              </button>

              {notifOpen && (
                <div className="so-popover" role="dialog" aria-label="Notifications">
                  <div className="between" style={{ marginBottom: 10 }}>
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="f12 ac"
                      onClick={async () => {
                        await apiFetch('/api/notifications/read-all', { method: 'POST' });
                        refetchNotifs();
                        queryClient.invalidateQueries({ queryKey: ['me'] });
                      }}
                    >
                      Mark all read
                    </button>
                  </div>
                  {(notifData?.notifications ?? []).length === 0 ? (
                    <p className="f13 muted" style={{ padding: '12px 0' }}>No active notifications.</p>
                  ) : (
                    (notifData?.notifications ?? []).map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: '9px 10px',
                          borderRadius: 8,
                          background: n.readAt ? 'transparent' : 'var(--peach)',
                          borderBottom: '1px solid var(--line)',
                          marginBottom: 4,
                        }}
                      >
                        <div className="between gap8">
                          <button
                            type="button"
                            style={{ textAlign: 'left', flex: 1 }}
                            onClick={async () => {
                              await apiFetch(`/api/notifications/${n.id}/read`, { method: 'POST' });
                              queryClient.invalidateQueries({ queryKey: ['me'] });
                              setNotifOpen(false);
                              if (n.href) navigate(n.href);
                            }}
                          >
                            <div className="f13 strong">{n.title}</div>
                            <div className="f12 muted" style={{ marginTop: 2 }}>{n.body}</div>
                          </button>
                          <button
                            type="button"
                            className="f12 muted"
                            onClick={async () => {
                              await apiFetch(`/api/notifications/${n.id}/dismiss`, { method: 'POST' });
                              refetchNotifs();
                              queryClient.invalidateQueries({ queryKey: ['me'] });
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <article className="so-article">{children}</article>
      </main>

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      {cmdOpen && (
        <div className="so-backdrop" onClick={() => setCmdOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
            <div className="fl gap10" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 12, marginBottom: 14 }}>
              <Search size={17} className="muted" />
              <input
                autoFocus
                className="grow"
                style={{ border: 0, outline: 0, background: 'transparent', fontSize: 14 }}
                placeholder="Search tasks, topics, notes, labs, projects, or jump to module..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
              />
              <kbd className="so-badge">Esc</kbd>
            </div>

            {!cmdQuery.trim() ? (
              <div>
                <div className="cat" style={{ margin: '0 0 8px' }}>Quick navigation</div>
                {[
                  { label: 'Dashboard', to: '/dashboard' },
                  { label: 'Calendar & Shifts', to: '/calendar' },
                  { label: 'Tasks', to: '/tasks' },
                  { label: 'Roadmap', to: '/roadmap' },
                  { label: 'Courses & Resources', to: '/courses' },
                  { label: 'Focus mode', to: '/focus' },
                  { label: 'Spaced review', to: '/review' },
                  { label: 'Interview prep & Question bank', to: '/interviews' },
                  { label: 'Knowledge base (Notes)', to: '/notes' },
                  { label: 'Practical labs', to: '/labs' },
                  { label: 'Projects', to: '/projects' },
                  { label: 'Analytics & Weekly reports', to: '/analytics' },
                  { label: 'Settings & Optional AI helper', to: '/settings' },
                ].map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    className="so-menu-item"
                    onClick={() => {
                      setCmdOpen(false);
                      navigate(item.to);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(['tasks', 'topics', 'notes', 'labs', 'projects', 'decks'] as const).map((group) => {
                  const list = searchRes?.[group] ?? [];
                  if (list.length === 0) return null;
                  const targetRoute =
                    group === 'tasks' ? '/tasks' :
                    group === 'topics' ? '/roadmap' :
                    group === 'notes' ? '/notes' :
                    group === 'labs' ? '/labs' :
                    group === 'projects' ? '/projects' : '/review';
                  return (
                    <div key={group}>
                      <div className="cat" style={{ margin: '4px 0' }}>{group}</div>
                      {list.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="so-menu-item"
                          onClick={() => {
                            setCmdOpen(false);
                            setCmdQuery('');
                            navigate(targetRoute);
                          }}
                        >
                          {item.title}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
