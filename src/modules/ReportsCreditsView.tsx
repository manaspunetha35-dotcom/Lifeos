import React, { useEffect, useMemo, useState } from 'react';
import { Award, Sparkles, Trophy } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLifeOS } from '../context/LifeOSContext';
import { buildWeeklyReportLocal } from '../lib/ruleBasedPlanner';
import { getTodayIso } from '../lib/dates';
import { computeAchievements } from '../lib/achievements';
import { getFocusHistory, subscribeFocusHistory } from '../lib/focusSessions';

const BADGES = [
  { id: 'first_step', label: 'First Spark', desc: 'Earned your first 10 credits', min: 10 },
  { id: 'consistent_50', label: 'Steady Momentum', desc: 'Reached 50 positive credits', min: 50 },
  { id: 'builder_150', label: 'System Builder', desc: 'Reached 150 credits', min: 150 },
  { id: 'master_400', label: 'LifeOS Architect', desc: 'Reached 400 credits', min: 400 },
];

export const ReportsCreditsView: React.FC = () => {
  const {
    timezone,
    tasks,
    habits,
    goals,
    studySessions,
    workouts,
    mealLogs,
    journalEntries,
    creditEvents,
  } = useLifeOS();

  const [report, setReport] = useState<{
    headline: string;
    wins: string[];
    gentleObservations: string[];
    nextWeekFocus: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useLifeOS();
  const [focusCount, setFocusCount] = useState(() => getFocusHistory(user?.uid).length);

  useEffect(() => {
    setFocusCount(getFocusHistory(user?.uid).length);
    return subscribeFocusHistory(() => setFocusCount(getFocusHistory(user?.uid).length));
  }, [user?.uid]);

  const achievements = useMemo(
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

  const totalCredits = useMemo(
    () => creditEvents.reduce((acc, e) => acc + Math.max(0, e.points), 0),
    [creditEvents]
  );

  const chartData = useMemo(
    () => [
      { name: 'Tasks Done', count: tasks.filter((t) => t.completed).length },
      { name: 'Study Sess.', count: studySessions.filter((s) => s.completed).length },
      { name: 'Workouts', count: workouts.length },
      { name: 'Meals', count: mealLogs.length },
      { name: 'Journal', count: journalEntries.length },
    ],
    [journalEntries.length, mealLogs.length, studySessions, tasks, workouts.length]
  );

  const generateReport = () => {
    setBusy(true);
    setError(null);
    try {
      const data = buildWeeklyReportLocal({
        todayIso: getTodayIso(timezone),
        tasks,
        studySessions,
        habits,
        workoutsCount: workouts.length,
        mealsCount: mealLogs.length,
        journalCount: journalEntries.length,
        goals,
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate weekly report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Weekly Report & LifeOS Credits</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Encourage progress without guilt: points are strictly additive and never subtracted as punishment.
          </p>
        </div>
        <div className="glass-elevated flex items-center gap-3 rounded-2xl px-4 py-2.5">
          <Trophy className="h-5 w-5 text-amber-300" />
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Total Credits</p>
            <p className="font-display text-xl font-bold text-amber-200 tabular-nums">{totalCredits}</p>
          </div>
        </div>
      </div>

      {/* Activity Chart */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="mb-4 font-display text-base font-semibold">Logged Activity Snapshot</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(10, 17, 36, 0.94)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="count" fill="#38bdf8" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Achievement Badges */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold">Milestone Achievement Badges</h2>
          <span className="font-mono text-xs text-cyan-300 tabular-nums">
            {achievements.filter((a) => a.unlocked).length} / {achievements.length} unlocked
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {achievements.map((a) => {
            const pct = Math.min(100, Math.round((a.progress / a.target) * 100));
            const tierTone =
              a.tier === 'gold'
                ? 'border-amber-400/45 bg-amber-500/10 text-amber-300'
                : a.tier === 'silver'
                ? 'border-cyan-400/40 bg-cyan-500/10 text-cyan-300'
                : 'border-orange-400/35 bg-orange-500/10 text-orange-300';
            return (
              <div
                key={a.id}
                className={`glass-panel rounded-2xl p-4 transition ${
                  a.unlocked ? tierTone : 'opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Award className={`h-5 w-5 ${a.unlocked ? '' : 'text-slate-500'}`} />
                  <span className="font-mono text-[10px] uppercase tracking-wider">{a.tier}</span>
                </div>
                <p className="mt-2 text-sm font-semibold text-white">{a.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{a.description}</p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1.5 font-mono text-[10px] tabular-nums text-slate-300">
                  {a.unlocked ? 'Unlocked' : `${a.progress} / ${a.target}`}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Credit Badges */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {BADGES.map((b) => {
          const unlocked = totalCredits >= b.min;
          return (
            <div
              key={b.id}
              className={`glass-panel rounded-2xl p-4 transition ${
                unlocked ? 'border-amber-400/40 bg-amber-500/8' : 'opacity-55'
              }`}
            >
              <Award className={`mb-2 h-5 w-5 ${unlocked ? 'text-amber-300' : 'text-slate-500'}`} />
              <p className="text-sm font-semibold">{b.label}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{b.desc}</p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                {unlocked ? 'Unlocked' : `${b.min} pts`}
              </p>
            </div>
          );
        })}
      </div>

      {/* AI Weekly Reflection */}
      <div className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold">Weekly Summary Report</h2>
            <p className="text-xs text-[var(--text-muted)]">Calculated locally from your real tasks, study sessions, habits, and goals.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={generateReport}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" /> {busy ? 'Synthesizing...' : 'Generate Report'}
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {report && (
          <div className="space-y-3 rounded-2xl border border-cyan-400/20 bg-slate-950/45 p-4 text-xs">
            <p className="font-display text-base font-semibold text-cyan-200">{report.headline}</p>
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase text-emerald-400">Wins</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                {report.wins.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase text-sky-400">Observations</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                {report.gentleObservations.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase text-indigo-300">Next Week Focus</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                {report.nextWeekFocus.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Credit Ledger */}
      {creditEvents.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <h2 className="mb-2 font-display text-sm font-semibold">Recent Credit Awards</h2>
          {[...creditEvents].slice(0, 12).map((c) => (
            <div key={c.id} className="flex items-center justify-between text-xs py-1.5 border-b border-[var(--border-hairline)] last:border-0">
              <span className="text-[var(--text-secondary)]">{c.reason}</span>
              <span className="font-mono font-semibold text-emerald-300 tabular-nums">+{c.points}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
