import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Dumbbell,
  FileText,
  Flag,
  Gamepad2,
  HeartPulse,
  Info,
  LayoutDashboard,
  Award,
  ListTodo,
  Lock,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  Repeat,
  Search,
  Settings,
  Sparkles,
  Target,
  Timer,
  Trash2,
  Trophy,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import emblemImg from '../assets/images/avatar_command_emblem_1798379963041.jpg';
import { useLifeOS } from '../context/LifeOSContext';
import {
  SUPPORTED_LANGUAGES,
  WORKSPACE_MODES,
  type NavSection,
  type WorkspaceMode,
} from '../types/lifeos';
import { formatReadableDate, getTodayIso } from '../lib/dates';
import { t } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { FuturisticBackground } from './FuturisticBackground';

interface NavItem {
  id: NavSection;
  key: string;
  icon: React.FC<{ className?: string }>;
  group: 'core' | 'wellness' | 'pro' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', key: 'dashboard', icon: LayoutDashboard, group: 'core' },
  { id: 'shaurya', key: 'shaurya', icon: Cpu, group: 'core' },
  { id: 'tasks', key: 'tasks', icon: ListTodo, group: 'core' },
  { id: 'routine', key: 'routine', icon: Timer, group: 'core' },
  { id: 'study', key: 'study', icon: BookOpen, group: 'core' },
  { id: 'habits', key: 'habits', icon: Repeat, group: 'core' },
  { id: 'goals', key: 'goals', icon: Flag, group: 'core' },
  { id: 'notes', key: 'notes', icon: NotebookPen, group: 'core' },
  { id: 'calendar', key: 'calendar', icon: Calendar, group: 'core' },

  { id: 'journal', key: 'journal', icon: FileText, group: 'wellness' },
  { id: 'fitness', key: 'fitness', icon: Dumbbell, group: 'wellness' },
  { id: 'nutrition', key: 'nutrition', icon: Utensils, group: 'wellness' },
  { id: 'alarms', key: 'alarms', icon: AlarmClock, group: 'wellness' },
  { id: 'gaming', key: 'gaming', icon: Gamepad2, group: 'wellness' },
  { id: 'care', key: 'care', icon: HeartPulse, group: 'wellness' },

  { id: 'professional', key: 'professional', icon: Briefcase, group: 'pro' },
  { id: 'finance', key: 'finance', icon: Wallet, group: 'pro' },
  { id: 'knowledge', key: 'knowledge', icon: BookOpen, group: 'pro' },
  { id: 'reports', key: 'reports', icon: Trophy, group: 'pro' },
  { id: 'analytics', key: 'analytics', icon: BarChart3, group: 'pro' },
  { id: 'focus', key: 'focus', icon: Target, group: 'pro' },

  { id: 'recycle_bin', key: 'recycle_bin', icon: Trash2, group: 'system' },
  { id: 'about', key: 'about', icon: Info, group: 'system' },
  { id: 'settings', key: 'settings', icon: Settings, group: 'system' },
];

const GROUPS: Array<{ id: NavItem['group']; label: string }> = [
  { id: 'core', label: 'Core OS' },
  { id: 'wellness', label: 'Wellness & Growth' },
  { id: 'pro', label: 'Work & Intelligence' },
  { id: 'system', label: 'System' },
];

const MOBILE_TABS: NavSection[] = ['dashboard', 'tasks', 'habits', 'shaurya'];

interface AppShellProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  onOpenQuickCapture: () => void;
  onOpenSearch?: () => void;
  onLockNow?: () => void;
  appLockEnabled?: boolean;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  active,
  onSelect,
  onOpenQuickCapture,
  onOpenSearch,
  onLockNow,
  appLockEnabled,
  globalSearch,
  onGlobalSearchChange,
  children,
}) => {
  const {
    user,
    profile,
    language,
    tasks,
    events,
    timezone,
    saveProfile,
    logout,
    resendVerificationEmail,
  } = useLifeOS();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const todayIso = getTodayIso(timezone);
  const activeMode: WorkspaceMode = profile?.activeMode || 'personal';

  const alerts = useMemo(() => {
    const overdue = tasks
      .filter((tItem) => !tItem.completed && tItem.dueDate && tItem.dueDate < todayIso)
      .slice(0, 4)
      .map((tItem) => ({
        id: `t-${tItem.id}`,
        title: tItem.title,
        meta: `Overdue · ${formatReadableDate(tItem.dueDate)}`,
        target: 'tasks' as NavSection,
      }));
    const todayEvents = events
      .filter((e) => e.date === todayIso)
      .slice(0, 4)
      .map((e) => ({
        id: `e-${e.id}`,
        title: e.title,
        meta: `Today · ${e.startTime}`,
        target: 'calendar' as NavSection,
      }));
    return [...overdue, ...todayEvents];
  }, [events, tasks, todayIso]);

  const activeItem = NAV_ITEMS.find((i) => i.id === active) ?? NAV_ITEMS[0];

  const handleNav = (id: NavSection) => {
    onSelect(id);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  };

  const renderNavGroups = (isCollapsed: boolean) =>
    GROUPS.map((g) => (
      <div key={g.id} className="space-y-0.5">
        {!isCollapsed && (
          <p className="px-3 pb-1 pt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {g.label}
          </p>
        )}
        {NAV_ITEMS.filter((i) => i.group === g.id).map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          const label = t(language, item.key);
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              title={isCollapsed ? label : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition whitespace-nowrap ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-700 dark:bg-cyan-500/18 dark:text-cyan-200 border border-cyan-400/25'
                  : 'border border-transparent text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-500 dark:text-cyan-300' : ''}`} />
              {!isCollapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </div>
    ));

  return (
    <div className="relative flex min-h-screen w-full text-slate-900 dark:text-slate-100">
      <FuturisticBackground />

      {/* Desktop Sidebar */}
      <aside
        className={`relative z-20 hidden md:flex md:flex-col shrink-0 border-r border-slate-200/80 dark:border-cyan-400/10 bg-white/75 dark:bg-[#040916]/82 backdrop-blur-2xl transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200/80 dark:border-cyan-400/10">
          <button
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <img src="/icon.svg" alt="LifeOS" className="h-8 w-8 shrink-0 rounded-lg" />
            {!collapsed && (
              <div className="leading-none">
                <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  LIFEOS
                </span>
                <p className="font-mono text-[9px] tracking-[0.18em] text-cyan-400">v3.1</p>
              </div>
            )}
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/[0.07]"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {renderNavGroups(collapsed)}
        </nav>

        <div className="p-3 border-t border-slate-200/80 dark:border-cyan-400/10">
          <button
            onClick={onOpenQuickCapture}
            className={`flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2.5 text-sm font-medium text-white transition hover:brightness-110 whitespace-nowrap ${
              collapsed ? 'px-0' : ''
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t(language, 'quickAdd')}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 dark:border-cyan-400/10 bg-white/80 dark:bg-[#040916]/82 px-4 sm:px-6 backdrop-blur-2xl">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/[0.07] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
              {t(language, activeItem.key)}
            </h1>
          </div>

          <div className="hidden lg:flex flex-1 max-w-sm items-center relative">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              onClick={() => onOpenSearch?.()}
              placeholder={t(language, 'searchPlaceholder')}
              className="glass-input w-full rounded-xl py-1.5 pl-9 pr-14 text-xs"
            />
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="absolute right-2 rounded border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:text-cyan-300"
              >
                ⌘K
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Workspace Mode Switcher */}
            <select
              value={activeMode}
              onChange={(e) => void saveProfile({ activeMode: e.target.value as WorkspaceMode })}
              title="Switch Workspace Mode"
              className="glass-input hidden sm:block rounded-xl px-2.5 py-1.5 text-xs font-medium"
            >
              {WORKSPACE_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} Mode
                </option>
              ))}
            </select>

            {/* Language Switcher */}
            <select
              value={language}
              onChange={(e) => void saveProfile({ language: e.target.value })}
              title="Select Language"
              className="glass-input hidden xl:block rounded-xl px-2.5 py-1.5 text-xs"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            <PWAInstallButton compact />

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative rounded-xl p-2 text-slate-600 transition hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/[0.07]"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-cyan-400" />
                )}
              </button>
              {notifOpen && (
                <div className="glass-elevated absolute right-0 mt-2 w-72 rounded-2xl p-3 shadow-2xl animate-fade-in">
                  <div className="mb-2 flex items-center justify-between px-2">
                    <span className="text-xs font-semibold">Reminders</span>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">{alerts.length}</span>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="px-2 py-4 text-xs text-slate-500">
                      No overdue tasks or events scheduled today.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => handleNav(a.target)}
                          className="w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-white/[0.06]"
                        >
                          <p className="truncate text-xs font-medium">{a.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">{a.meta}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-white/[0.07]"
              >
                {user?.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={profile?.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-8 w-8 rounded-lg object-cover border border-cyan-400/25"
                  />
                ) : (
                  <img
                    src={emblemImg}
                    alt="Profile emblem"
                    className="h-8 w-8 rounded-lg object-cover border border-cyan-400/25"
                  />
                )}
              </button>
              {profileOpen && (
                <div className="glass-elevated absolute right-0 mt-2 w-60 rounded-2xl p-2 shadow-2xl animate-fade-in">
                  <div className="border-b border-white/[0.07] px-3 py-2.5">
                    <p className="truncate text-sm font-medium">{profile?.displayName || user?.displayName || 'User'}</p>
                    <p className="truncate text-xs text-slate-400">{user?.email || user?.phoneNumber || ''}</p>
                    {profile?.primaryRole && (
                      <p className="mt-0.5 font-mono text-[10px] text-cyan-400">{profile.primaryRole}</p>
                    )}
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <button
                      onClick={() => handleNav('reports')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/10"
                    >
                      <Award className="h-3.5 w-3.5" /> Achievements & Credits
                    </button>
                    <button
                      onClick={() => handleNav('about')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                    >
                      <Info className="h-3.5 w-3.5" /> About LifeOS
                    </button>
                    <button
                      onClick={() => handleNav('settings')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                    >
                      <Settings className="h-3.5 w-3.5" /> Settings
                    </button>
                    {appLockEnabled && onLockNow && (
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          onLockNow();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/10"
                      >
                        <Lock className="h-3.5 w-3.5" /> Lock App
                      </button>
                    )}
                    <button
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {user && user.email && !user.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 sm:px-6">
            <span>Verify your email ({user.email}) for stronger account security.</span>
            <button onClick={() => void resendVerificationEmail()} className="font-medium underline">
              Resend link
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="glass-elevated flex h-full w-72 flex-col p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/icon.svg" alt="LifeOS" className="h-8 w-8 rounded-lg" />
                <div>
                  <span className="font-display text-lg font-bold">LIFEOS</span>
                  <p className="font-mono text-[9px] text-cyan-400">by Manas Punetha</p>
                </div>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="p-1.5 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">{renderNavGroups(false)}</nav>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-cyan-400/15 bg-[#040916]/94 px-2 backdrop-blur-xl md:hidden">
        {MOBILE_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const isActive = active === id;
          return (
            <button
              key={id}
              onClick={() => handleNav(id)}
              className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition ${
                isActive ? 'text-cyan-300' : 'text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{id === 'shaurya' ? 'Planner' : t(language, item.key)}</span>
            </button>
          );
        })}
        <button
          onClick={onOpenQuickCapture}
          aria-label="Quick add"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-lg"
        >
          <Plus className="h-5 w-5" />
        </button>
      </nav>
    </div>
  );
};
