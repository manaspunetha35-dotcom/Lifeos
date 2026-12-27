import React, { useState } from 'react';
import { Download, LogOut, Play, Save } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { COMMON_TIMEZONES } from '../lib/dates';
import type { ThemeMode } from '../types/lifeos';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  getStartupAudioEnabled,
  getStartupIntroEnabled,
  resetStartupIntroSeen,
  setStartupAudioEnabled,
  setStartupIntroEnabled,
} from '../config/developerCredits';

interface SettingsViewProps {
  onReplayIntro?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onReplayIntro }) => {
  const { user, profile, saveProfile, logout, exportAllDataJson, showToast } = useLifeOS();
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

  const handleExport = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Export downloaded.', 'success');
  };

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your profile, timezone, appearance, notifications, and data exports
        </p>
      </div>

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
            <label className="mb-1 block text-xs font-medium text-slate-400">Theme</label>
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

      {/* Data & App */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Data Export & Installation
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/[0.12] px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
          >
            <Download className="h-4 w-4" />
            Export LifeOS data (JSON)
          </button>
          <PWAInstallButton />
        </div>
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
