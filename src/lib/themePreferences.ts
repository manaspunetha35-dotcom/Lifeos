export type CustomThemeId = 'midnight' | 'obsidian' | 'arctic' | 'solar';
export type AccentColorId = 'cyan' | 'indigo' | 'emerald' | 'amber' | 'rose';
export type DashboardLayoutId = 'standard' | 'compact' | 'focus';

export interface AppearancePrefs {
  themeId: CustomThemeId;
  accentId: AccentColorId;
  dashboardLayout: DashboardLayoutId;
}

export const THEME_OPTIONS: Array<{
  id: CustomThemeId;
  label: string;
  mode: 'dark' | 'light';
  swatch: string;
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
}> = [
  {
    id: 'midnight',
    label: 'Midnight Navy (Default)',
    mode: 'dark',
    swatch: '#060d20',
    bgCanvas: '#030712',
    bgSurface: 'rgba(10, 17, 36, 0.72)',
    bgElevated: 'rgba(14, 24, 48, 0.88)',
  },
  {
    id: 'obsidian',
    label: 'Deep Obsidian',
    mode: 'dark',
    swatch: '#09090b',
    bgCanvas: '#050507',
    bgSurface: 'rgba(16, 16, 22, 0.78)',
    bgElevated: 'rgba(22, 22, 30, 0.92)',
  },
  {
    id: 'arctic',
    label: 'Arctic Light',
    mode: 'light',
    swatch: '#f4f7fc',
    bgCanvas: '#f4f7fc',
    bgSurface: 'rgba(255, 255, 255, 0.88)',
    bgElevated: 'rgba(255, 255, 255, 0.96)',
  },
  {
    id: 'solar',
    label: 'Warm Sand Light',
    mode: 'light',
    swatch: '#f7f3eb',
    bgCanvas: '#f7f3eb',
    bgSurface: 'rgba(255, 252, 245, 0.9)',
    bgElevated: 'rgba(255, 253, 248, 0.98)',
  },
];

export const ACCENT_OPTIONS: Array<{
  id: AccentColorId;
  label: string;
  primary: string;
  secondary: string;
  borderRgba: string;
}> = [
  { id: 'cyan', label: 'Electric Cyan', primary: '#22d3ee', secondary: '#38bdf8', borderRgba: 'rgba(56, 189, 248, 0.42)' },
  { id: 'indigo', label: 'Indigo Pulse', primary: '#818cf8', secondary: '#6366f1', borderRgba: 'rgba(129, 140, 248, 0.45)' },
  { id: 'emerald', label: 'Emerald Mint', primary: '#34d399', secondary: '#10b981', borderRgba: 'rgba(52, 211, 153, 0.45)' },
  { id: 'amber', label: 'Amber Gold', primary: '#fbbf24', secondary: '#f59e0b', borderRgba: 'rgba(251, 191, 36, 0.45)' },
  { id: 'rose', label: 'Rose Signal', primary: '#fb7185', secondary: '#f43f5e', borderRgba: 'rgba(251, 113, 133, 0.45)' },
];

export const LAYOUT_OPTIONS: Array<{ id: DashboardLayoutId; label: string; description: string }> = [
  { id: 'standard', label: 'Standard Command', description: 'KPI cards, charts, tasks, and quick modules.' },
  { id: 'compact', label: 'Compact Grid', description: 'Tighter spacing showing more modules above the fold.' },
  { id: 'focus', label: 'Focus First', description: 'Highlights today’s priority tasks and upcoming schedule first.' },
];

const STORAGE_KEY = 'lifeos_appearance_v1';

const listeners = new Set<() => void>();
export function subscribeAppearance(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getAppearancePrefs(): AppearancePrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { themeId: 'midnight', accentId: 'cyan', dashboardLayout: 'standard' };
    const parsed = JSON.parse(raw) as Partial<AppearancePrefs>;
    return {
      themeId: THEME_OPTIONS.some((t) => t.id === parsed.themeId) ? parsed.themeId! : 'midnight',
      accentId: ACCENT_OPTIONS.some((a) => a.id === parsed.accentId) ? parsed.accentId! : 'cyan',
      dashboardLayout: LAYOUT_OPTIONS.some((l) => l.id === parsed.dashboardLayout)
        ? parsed.dashboardLayout!
        : 'standard',
    };
  } catch {
    return { themeId: 'midnight', accentId: 'cyan', dashboardLayout: 'standard' };
  }
}

export function saveAppearancePrefs(patch: Partial<AppearancePrefs>): AppearancePrefs {
  const next = { ...getAppearancePrefs(), ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  applyAppearanceToDocument(next);
  listeners.forEach((fn) => fn());
  return next;
}

export function applyAppearanceToDocument(prefs: AppearancePrefs = getAppearancePrefs()): void {
  const root = document.documentElement;
  const theme = THEME_OPTIONS.find((t) => t.id === prefs.themeId) ?? THEME_OPTIONS[0];
  const accent = ACCENT_OPTIONS.find((a) => a.id === prefs.accentId) ?? ACCENT_OPTIONS[0];

  if (theme.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-lifeos-theme', theme.id);
  root.style.setProperty('--bg-canvas', theme.bgCanvas);
  root.style.setProperty('--bg-surface', theme.bgSurface);
  root.style.setProperty('--bg-surface-elevated', theme.bgElevated);
  root.style.setProperty('--accent-cyan', accent.primary);
  root.style.setProperty('--accent-blue', accent.secondary);
  root.style.setProperty('--border-accent', accent.borderRgba);
}
