import { create } from 'zustand';
import type { ThemeMode } from '@quizpulse/shared';

const STORAGE_KEY = 'quizpulse-theme';

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'system') return getSystemDark() ? 'dark' : 'light';
  return mode;
}

export function applyThemeToDom(mode: ThemeMode): 'light' | 'dark' {
  const resolved = resolveTheme(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}

function readStoredMode(): ThemeMode {
  try {
    const val = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore storage read errors
  }
  return 'system';
}

interface ThemeState {
  mode: ThemeMode;
  resolved: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
  toggleLightDark: () => ThemeMode;
}

const initialMode = readStoredMode();
const initialResolved = applyThemeToDom(initialMode);

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: initialMode,
  resolved: initialResolved,
  setMode: (mode) => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, mode);
      }
    } catch {
      // Ignore storage write errors
    }
    const resolved = applyThemeToDom(mode);
    set({ mode, resolved });
  },
  toggleLightDark: () => {
    const next: ThemeMode = get().resolved === 'dark' ? 'light' : 'dark';
    get().setMode(next);
    return next;
  },
}));

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    const state = useThemeStore.getState();
    if (state.mode === 'system') {
      const resolved = applyThemeToDom('system');
      useThemeStore.setState({ resolved });
    }
  };
  mq.addEventListener?.('change', onChange);
}
