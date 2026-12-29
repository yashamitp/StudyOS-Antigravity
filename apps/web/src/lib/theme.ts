import { create } from 'zustand';
import type { ThemePreference } from '@studyos/shared';

const STORAGE_KEY = 'studyos-theme';

function resolveIsDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applyThemeToDom(pref: ThemePreference): boolean {
  const isDark = resolveIsDark(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);
    const art = isDark ? 'url("/assets/Lookout-Night.png")' : 'url("/assets/Lookout-Day.png")';
    document.documentElement.style.setProperty('--art', art);
    document.body?.style.setProperty('--art', art);
  }
  return isDark;
}

function getInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  return 'system';
}

interface ThemeState {
  preference: ThemePreference;
  isDark: boolean;
  setPreference: (pref: ThemePreference, persistRemote?: boolean) => void;
  toggleLightDark: () => void;
  syncFromStorage: () => void;
}

const initialPref = getInitialPreference();
const initialDark = applyThemeToDom(initialPref);

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: initialPref,
  isDark: initialDark,
  setPreference: (pref, persistRemote = true) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // ignore storage restrictions
    }
    const isDark = applyThemeToDom(pref);
    set({ preference: pref, isDark });
    if (persistRemote) {
      fetch('/api/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: pref }),
      }).catch(() => undefined);
    }
  },
  toggleLightDark: () => {
    const next: ThemePreference = get().isDark ? 'light' : 'dark';
    get().setPreference(next, true);
  },
  syncFromStorage: () => {
    const pref = getInitialPreference();
    const isDark = applyThemeToDom(pref);
    set({ preference: pref, isDark });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY) {
      useThemeStore.getState().syncFromStorage();
    }
  });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    const st = useThemeStore.getState();
    if (st.preference === 'system') {
      const isDark = applyThemeToDom('system');
      useThemeStore.setState({ isDark });
    }
  });
}
