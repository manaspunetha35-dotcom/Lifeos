import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Download,
  Lock,
  LogOut,
  Palette,
  Play,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { COMMON_TIMEZONES } from '../lib/dates';
import type { GoalMilestone, Priority, ThemeMode } from '../types/lifeos';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  getStartupAudioEnabled,
  getStartupIntroEnabled,
  resetStartupIntroSeen,
  setStartupAudioEnabled,
  setStartupIntroEnabled,
} from '../config/developerCredits';
import {
  ACCENT_OPTIONS,
  getAppearancePrefs,
  LAYOUT_OPTIONS,
  saveAppearancePrefs,
  THEME_OPTIONS,
  type AppearancePrefs,
} from '../lib/themePreferences';
import {
  disableAppLock,
  enableAppLock,
  getAppLockConfig,
  updateAppLockTimeout,
} from '../lib/appLock';
import { computeAchievements } from '../lib/achievements';
import { getFocusHistory, subscribeFocusHistory } from '../lib/focusSessions';

interface SettingsViewProps {
  onReplayIntro?: () => void;
  onLockNow?: () => void;
}

interface BackupPreview {
  exportedAt?: string;
  tasks: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown>>;
  events: Array<Record<string, unknown>>;
  goals: Array<Record<string, unknown>>;
  habits: Array<Record<string, unknown>>;
  journalEntries: Array<Record<string, unknown>>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onReplayIntro, onLockNow }) => {
  const {
    user,
    profile,
    tasks,
    goals,
    habits,
    journalEntries,
    studySessions,
    saveProfile,
    logout,
    exportAllDataJson,
    addTask,
    addNote,
    addEvent,
    addGoal,
    addHabit,
    addRecord,
    showToast,
  } = useLifeOS();
  const uid = user?.uid;

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [timezone, setTimezone] = useState(profile?.timezone || 'Asia/Kolkata');
  const [theme, setTheme] = useState<ThemeMode>(profile?.theme || 'dark');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.notificationsEnabled ?? true
  );
  const [dailyFocusMinutesGoal, setDailyFocusMinutesGoal] = useState(
    profile?.dailyFocusMinutesGoal ?? 120
  );
  const [introEnabled, setIntroEnabled] = useState(() => getStartupIntroEnabled());
  const [introAudio, setIntroAudio] = useState(() => getStartupAudioEnabled());
  const [saving, setSaving] = useState(false);

  // Custom appearance (themes, accents, dashboard layout)
  const [appearance, setAppearance] = useState<AppearancePrefs>(() => getAppearancePrefs());

  // App lock state
  const [lockConfig, setLockConfig] = useState(() => getAppLockConfig(uid));
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [inactivityMinutes, setInactivityMinutes] = useState<number>(
    () => getAppLockConfig(uid)?.inactivityMinutes ?? 5
  );
  const [lockBusy, setLockBusy] = useState(false);

  // Data Backup Restore state
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Achievements summary
  const [focusCount, setFocusCount] = useState(() => getFocusHistory(uid).length);
  useEffect(() => {
    setFocusCount(getFocusHistory(uid).length);
    return subscribeFocusHistory(() => setFocusHistoryState());
    function setFocusHistoryState() {
      setFocusCount(getFocusHistory(uid).length);
    }
  }, [uid]);

  useEffect(() => {
    const cfg = getAppLockConfig(uid);
    setLockConfig(cfg);
    if (cfg) setInactivityMinutes(cfg.inactivityMinutes);
  }, [uid]);

  const badges = useMemo(
    () =>
      computeAchievements({
        tasks,
        goals,
        habits,
        journalEntries,
        studySessions,
        focusSessionCount: focusCount,
      }),
    [focusCount, goals, habits, journalEntries, studySessions, tasks]
  );
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveProfile({
        displayName,
        timezone,
        theme,
        notificationsEnabled,
        dailyFocusMinutesGoal,
      });
      showToast('Settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAppearancePatch = (patch: Partial<AppearancePrefs>) => {
    const next = saveAppearancePrefs(patch);
    setAppearance(next);
    if (patch.themeId) {
      const selected = THEME_OPTIONS.find((t) => t.id === patch.themeId);
      if (selected) setTheme(selected.mode);
    }
    showToast('Appearance updated.', 'success');
  };

  const handleSetAppLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    if (!/^\d{4,8}$/.test(pinInput)) {
      showToast('PIN must be 4 to 8 digits.', 'error');
      return;
    }
    if (pinInput !== pinConfirm) {
      showToast('PIN entries do not match.', 'error');
      return;
    }
    setLockBusy(true);
    try {
      const cfg = await enableAppLock(uid, pinInput, inactivityMinutes);
      setLockConfig(cfg);
      setPinInput('');
      setPinConfirm('');
      showToast('App Lock PIN enabled.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to enable App Lock.', 'error');
    } finally {
      setLockBusy(false);
    }
  };

  const handleDisableLock = () => {
    if (!uid) return;
    disableAppLock(uid);
    setLockConfig(null);
    showToast('App Lock disabled.', 'info');
  };

  const handleExport = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup downloaded.', 'success');
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const asArr = (val: unknown) =>
        Array.isArray(val) ? (val.filter((x) => x && typeof x === 'object') as Array<Record<string, unknown>>) : [];
      setBackupPreview({
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
        tasks: asArr(parsed.tasks),
        notes: asArr(parsed.notes),
        events: asArr(parsed.events),
        goals: asArr(parsed.goals),
        habits: asArr(parsed.habits),
        journalEntries: asArr(parsed.journalEntries),
      });
    } catch {
      showToast('Invalid JSON backup file. Please choose a valid LifeOS export.', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!backupPreview) return;
    setRestoring(true);
    let count = 0;
    try {
      for (const t of backupPreview.tasks) {
        if (!t.title) continue;
        await addTask({
          title: String(t.title),
          description: t.description ? String(t.description) : '',
          priority: (t.priority as Priority) || 'medium',
          category: String(t.category || 'Personal'),
          dueDate: t.dueDate ? String(t.dueDate) : undefined,
          dueTime: t.dueTime ? String(t.dueTime) : undefined,
          completed: Boolean(t.completed),
          completedAt: t.completedAt ? String(t.completedAt) : undefined,
          source: 'manual',
        });
        count++;
      }
      for (const n of backupPreview.notes) {
        if (!n.title && !n.content) continue;
        await addNote({
          title: String(n.title || 'Restored Note'),
          content: String(n.content || ''),
          folder: String(n.folder || 'General'),
          tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
          pinned: Boolean(n.pinned),
        });
        count++;
      }
      for (const ev of backupPreview.events) {
        if (!ev.title || !ev.date) continue;
        await addEvent({
          title: String(ev.title),
          date: String(ev.date),
          startTime: String(ev.startTime || '09:00'),
          endTime: String(ev.endTime || '10:00'),
          category: String(ev.category || 'Personal'),
          description: ev.description ? String(ev.description) : undefined,
        });
        count++;
      }
      for (const g of backupPreview.goals) {
        if (!g.title) continue;
        await addGoal({
          title: String(g.title),
          description: g.description ? String(g.description) : undefined,
          horizon: g.horizon === 'long' ? 'long' : 'short',
          category: String(g.category || 'Personal'),
          deadline: g.deadline ? String(g.deadline) : undefined,
          progress: Number(g.progress || 0),
          milestones: Array.isArray(g.milestones) ? (g.milestones as GoalMilestone[]) : [],
        });
        count++;
      }
      for (const h of backupPreview.habits) {
        if (!h.title) continue;
        await addHabit({
          title: String(h.title),
          category: String(h.category || 'Health'),
          targetPerWeek: Number(h.targetPerWeek || 5),
          color: String(h.color || '#38bdf8'),
          completedDates: Array.isArray(h.completedDates) ? h.completedDates.map(String) : [],
        });
        count++;
      }
      for (const j of backupPreview.journalEntries) {
        if (!j.title && !j.reflection) continue;
        await addRecord('journalEntries', {
          date: String(j.date || new Date().toISOString().slice(0, 10)),
          title: String(j.title || 'Restored entry'),
          reflection: String(j.reflection || ''),
          activities: j.activities ? String(j.activities) : undefined,
          achievements: j.achievements ? String(j.achievements) : undefined,
          mood: j.mood ? String(j.mood) : undefined,
        });
        count++;
      }
      setBackupPreview(null);
      showToast(`Restored ${count} record${count === 1 ? '' : 's'} (existing data preserved).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed partway through.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your profile, custom themes, App Lock PIN, backups, and achievements
        </p>
      </div>

      {/* Achievement Summary */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/12">
            <Award className="h-5 w-5 text-amber-300" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Achievement Badges
            </h3>
            <p className="text-xs text-slate-400">
              {unlockedCount} of {badges.length} badges unlocked. View full grid in Reports & Credits.
            </p>
          </div>
        </div>
        <span className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-200 tabular-nums">
          {unlockedCount} / {badges.length}
        </span>
      </div>

      {/* Profile & Preferences */}
      <form onSubmit={handleSave} className="glass-panel rounded-2xl p-6 space-y-5">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Profile & Preferences
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Display name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Time zone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz} className="bg-[#0d1326]">
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Base mode</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            >
              <option value="dark" className="bg-[#0d1326]">Dark Glass (Default)</option>
              <option value="light" className="bg-[#0d1326]">Light Frosted</option>
              <option value="system" className="bg-[#0d1326]">Match System</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Daily focus goal (minutes)
            </label>
            <input
              type="number"
              min={15}
              max={1440}
              value={dailyFocusMinutesGoal}
              onChange={(e) => setDailyFocusMinutesGoal(Number(e.target.value))}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
          />
          Show in-app overdue & upcoming event reminders
        </label>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>

      {/* Custom Themes, Accents & Dashboard Layout */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Palette className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Custom Themes & Layout
            </h3>
            <p className="text-xs text-slate-400">
              Personalize dark/light surfaces, accent colors, and your Command Center layout.
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">Theme</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {THEME_OPTIONS.map((opt) => {
              const active = appearance.themeId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAppearancePatch({ themeId: opt.id })}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/12'
                      : 'border-white/[0.08] hover:border-white/[0.2]'
                  }`}
                >
                  <span
                    className="h-6 w-full rounded-lg border border-white/15"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  <div>
                    <p className="text-xs font-medium text-slate-100">{opt.label}</p>
                    <p className="text-[10px] uppercase text-slate-400">{opt.mode}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">Accent Color</p>
          <div className="flex flex-wrap gap-2.5">
            {ACCENT_OPTIONS.map((acc) => {
              const active = appearance.accentId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => handleAppearancePatch({ accentId: acc.id })}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-cyan-400 bg-white/[0.08] text-white'
                      : 'border-white/[0.08] text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: acc.primary }} />
                  {acc.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">Dashboard Layout</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {LAYOUT_OPTIONS.map((lay) => {
              const active = appearance.dashboardLayout === lay.id;
              return (
                <button
                  key={lay.id}
                  type="button"
                  onClick={() => handleAppearancePatch({ dashboardLayout: lay.id })}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/12'
                      : 'border-white/[0.08] hover:border-white/[0.2]'
                  }`}
                >
                  <p className="text-xs font-semibold text-white">{lay.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{lay.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* App Lock Security */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                App Lock (PIN Security)
              </h3>
              <p className="text-xs text-slate-400">
                Protect your workspace with a salted SHA-256 PIN hash and optional auto-lock timer.
              </p>
            </div>
          </div>
          <span
            className={`rounded-lg px-2.5 py-1 font-mono text-[10px] uppercase ${
              lockConfig?.enabled
                ? 'border border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                : 'border border-white/[0.1] text-slate-400'
            }`}
          >
            {lockConfig?.enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        <form onSubmit={handleSetAppLock} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={8}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder={lockConfig?.enabled ? 'New PIN (4–8 digits)' : 'Set PIN (4–8 digits)'}
            className="glass-input rounded-xl px-3.5 py-2 text-xs font-mono"
          />
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={8}
            value={pinConfirm}
            onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="Confirm PIN"
            className="glass-input rounded-xl px-3.5 py-2 text-xs font-mono"
          />
          <select
            value={inactivityMinutes}
            onChange={(e) => {
              const next = Number(e.target.value);
              setInactivityMinutes(next);
              if (uid && lockConfig?.enabled) {
                const updated = updateAppLockTimeout(uid, next);
                if (updated) setLockConfig(updated);
                showToast('Auto-lock timer updated.', 'success');
              }
            }}
            className="glass-input rounded-xl px-3 py-2 text-xs"
          >
            <option value={0} className="bg-[#0d1326]">Manual lock only</option>
            <option value={1} className="bg-[#0d1326]">Auto-lock after 1 min</option>
            <option value={5} className="bg-[#0d1326]">Auto-lock after 5 min</option>
            <option value={15} className="bg-[#0d1326]">Auto-lock after 15 min</option>
            <option value={30} className="bg-[#0d1326]">Auto-lock after 30 min</option>
          </select>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <button
              type="submit"
              disabled={lockBusy || !pinInput || !pinConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {lockConfig?.enabled ? 'Update PIN' : 'Enable App Lock'}
            </button>
            {lockConfig?.enabled && onLockNow && (
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
              >
                <Lock className="h-3.5 w-3.5" /> Lock Now
              </button>
            )}
            {lockConfig?.enabled && (
              <button
                type="button"
                onClick={handleDisableLock}
                className="rounded-xl border border-rose-500/30 px-4 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
              >
                Disable Lock
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Startup Introduction */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Startup Introduction
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Control the cinematic LifeOS boot sequence shown on first visit. Reduced-motion settings are always respected.
            </p>
          </div>
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
            >
              <Play className="h-3.5 w-3.5" />
              Replay Intro
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={introEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                setIntroEnabled(next);
                setStartupIntroEnabled(next);
                if (next) resetStartupIntroSeen();
                showToast(
                  next
                    ? 'Startup animation enabled for the next launch.'
                    : 'Startup animation disabled.',
                  'success'
                );
              }}
            />
            Enable cinematic startup animation on first launch
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={introAudio}
              onChange={(e) => {
                const next = e.target.checked;
                setIntroAudio(next);
                setStartupAudioEnabled(next);
              }}
            />
            Enable subtle startup sound effects
          </label>
        </div>
      </div>

      {/* Data Backup & Restore */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Data Backup, Restore & Installation
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Export your entire LifeOS workspace as JSON, or safely restore from a previous JSON backup without wiping current data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/[0.12] px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
          >
            <Download className="h-4 w-4" />
            Export JSON Backup
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-200 hover:bg-cyan-500/20"
          >
            <Upload className="h-4 w-4" />
            Restore from JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleSelectBackupFile(e)}
          />
          <PWAInstallButton />
        </div>

        {backupPreview && (
          <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/8 p-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-cyan-200">
                Ready to restore backup
                {backupPreview.exportedAt ? ` (${new Date(backupPreview.exportedAt).toLocaleString()})` : ''}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {backupPreview.tasks.length} tasks · {backupPreview.notes.length} notes ·{' '}
                {backupPreview.events.length} events · {backupPreview.goals.length} goals ·{' '}
                {backupPreview.habits.length} habits · {backupPreview.journalEntries.length} journal entries
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Additive restore: existing records are kept intact and backup items are added.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={restoring}
                onClick={() => void handleConfirmRestore()}
                className="rounded-xl bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
              >
                {restoring ? 'Restoring...' : 'Confirm Restore'}
              </button>
              <button
                disabled={restoring}
                onClick={() => setBackupPreview(null)}
                className="rounded-xl border border-white/[0.12] px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Account */}
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Account
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Signed in as {user?.email} · {user?.emailVerified ? 'Verified email' : 'Verification pending'}
          </p>
        </div>
        <button
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/20"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );
};
