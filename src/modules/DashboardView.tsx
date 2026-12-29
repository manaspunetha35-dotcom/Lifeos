import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Cpu,
  Dumbbell,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Utensils,
  Wallet,
} from 'lucide-react';
import { getAppearancePrefs, subscribeAppearance, type DashboardLayoutId } from '../lib/themePreferences';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLifeOS } from '../context/LifeOSContext';
import type { NavSection } from '../types/lifeos';
import {
  formatNowClock,
  formatReadableDate,
  getDayOfWeek,
  getGreeting,
  getOffsetDateIso,
  getTodayIso,
} from '../lib/dates';
import { buildDailyBriefLocal } from '../lib/ruleBasedPlanner';

interface Props {
  onNavigate: (section: NavSection) => void;
  onOpenQuickCapture: () => void;
  onOpenSearch?: () => void;
}

export const DashboardView: React.FC<Props> = ({ onNavigate, onOpenQuickCapture, onOpenSearch }) => {
  const {
    profile,
    tasks,
    routines,
    habits,
    goals,
    events,
    workouts,
    mealLogs,
    projects,
    financeEntries,
    knowledgeDocs,
    journalEntries,
    creditEvents,
    timezone,
    updateTask,
    updateHabit,
    showToast,
  } = useLifeOS();

  const [clock, setClock] = useState(() => formatNowClock(timezone));
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayoutId>(
    () => getAppearancePrefs().dashboardLayout
  );

  useEffect(() => {
    return subscribeAppearance(() => setDashboardLayout(getAppearancePrefs().dashboardLayout));
  }, []);

  useEffect(() => {
    setClock(formatNowClock(timezone));
    const id = setInterval(() => setClock(formatNowClock(timezone)), 30_000);
    return () => clearInterval(id);
  }, [timezone]);

  const todayIso = getTodayIso(timezone);
  const todayDow = getDayOfWeek(todayIso);

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayIso || (!t.completed && (!t.dueDate || t.dueDate < todayIso))),
    [tasks, todayIso]
  );
  const completedTodayCount = useMemo(() => todayTasks.filter((t) => t.completed).length, [todayTasks]);
  const habitsDoneToday = useMemo(() => habits.filter((h) => h.completedDates.includes(todayIso)).length, [habits, todayIso]);
  const todayRoutines = useMemo(() => routines.filter((r) => r.days.includes(todayDow) || r.days.length === 0), [routines, todayDow]);
  const routinesDoneToday = useMemo(() => todayRoutines.filter((r) => r.completedDates.includes(todayIso)).length, [todayRoutines, todayIso]);

  const totalActions = todayTasks.length + habits.length + todayRoutines.length;
  const doneActions = completedTodayCount + habitsDoneToday + routinesDoneToday;
  const dailyProgressPct = totalActions > 0 ? Math.round((doneActions / totalActions) * 100) : 0;

  const totalCredits = useMemo(() => creditEvents.reduce((a, b) => a + Math.max(0, b.points), 0), [creditEvents]);

  const avgGoalProgress = useMemo(() => {
    if (goals.length === 0) return 0;
    return Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length);
  }, [goals]);

  const upcomingEvents = useMemo(
    () => events.filter((e) => e.date >= todayIso).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)).slice(0, 5),
    [events, todayIso]
  );

  const weeklyChartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const iso = getOffsetDateIso(idx - 6, timezone);
      const label = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
        new Date(`${iso}T12:00:00Z`)
      );
      const tasksDone = tasks.filter(
        (t) => t.completed && (t.completedAt?.slice(0, 10) === iso || (!t.completedAt && t.dueDate === iso))
      ).length;
      const habitLogs = habits.filter((h) => h.completedDates.includes(iso)).length;
      return { day: label, actions: tasksDone + habitLogs };
    });
  }, [habits, tasks, timezone]);

  const brief = useMemo(
    () =>
      buildDailyBriefLocal({
        todayIso,
        userName: (profile?.displayName || 'there').split(' ')[0],
        tasks,
        events,
        habits,
        routines,
      }),
    [events, habits, profile?.displayName, routines, tasks, todayIso]
  );

  const toggleTask = async (id: string, completed: boolean) => {
    try {
      await updateTask(id, { completed: !completed, completedAt: !completed ? new Date().toISOString() : '' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const toggleHabitToday = async (id: string, dates: string[]) => {
    const next = dates.includes(todayIso) ? dates.filter((d) => d !== todayIso) : [...dates, todayIso];
    try {
      await updateHabit(id, { completedDates: next });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const firstName = (profile?.displayName || 'there').split(' ')[0];
  const modeLabel = (profile?.activeMode || 'personal').toUpperCase();

  const gapClass = dashboardLayout === 'compact' ? 'space-y-4' : 'space-y-6';

  return (
    <div className={`${gapClass} animate-fade-in`}>
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-400">
            {modeLabel} MODE · {clock.dateLabel} · <span className="tabular-nums">{clock.timeLabel}</span>
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {getGreeting(timezone)}, {firstName}
          </h2>
          {profile?.primaryRole && (
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Role: {profile.primaryRole}{profile.additionalRoles?.length ? ` · +${profile.additionalRoles.length} more` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('reports')}
            className="glass-panel inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-medium text-amber-200"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-300" />
            <span className="tabular-nums">{totalCredits} pts</span>
          </button>
          <button
            onClick={onOpenQuickCapture}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" /> Quick Add
          </button>
          <button
            onClick={() => onNavigate('shaurya')}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <Cpu className="h-4 w-4" /> Open Planner
          </button>
        </div>
      </section>

      {/* Quick Actions Bar */}
      <section className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl p-3">
        <span className="px-2 font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-400">
          Quick Actions
        </span>
        <button
          onClick={onOpenQuickCapture}
          className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/12 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
        >
          <Plus className="h-3.5 w-3.5" /> New Task / Note / Event
        </button>
        <button
          onClick={() => onNavigate('focus')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
        >
          <Target className="h-3.5 w-3.5 text-cyan-300" /> Focus Timer
        </button>
        <button
          onClick={() => onNavigate('calendar')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
        >
          <CalendarIcon className="h-3.5 w-3.5 text-sky-300" /> Calendar
        </button>
        {onOpenSearch && (
          <button
            onClick={onOpenSearch}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
          >
            <Search className="h-3.5 w-3.5 text-indigo-300" /> Global Search
          </button>
        )}
        <button
          onClick={() => onNavigate('recycle_bin')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
        >
          <Trash2 className="h-3.5 w-3.5 text-rose-300" /> Recycle Bin
        </button>
      </section>

      {/* Primary KPI Row */}
      {dashboardLayout !== 'focus' && (
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[var(--text-muted)]">Daily Progress</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold tabular-nums">{dailyProgressPct}%</span>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">{doneActions}/{totalActions}</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500" style={{ width: `${dailyProgressPct}%` }} />
          </div>
        </div>

        <button onClick={() => onNavigate('habits')} className="glass-panel rounded-2xl p-5 text-left hover:border-cyan-400/40">
          <p className="text-xs text-[var(--text-muted)]">Habits Today</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{habitsDoneToday}/{habits.length}</p>
          <p className="mt-3 text-xs text-cyan-400">Open Habit Tracker</p>
        </button>

        <button onClick={() => onNavigate('fitness')} className="glass-panel rounded-2xl p-5 text-left hover:border-cyan-400/40">
          <p className="text-xs text-[var(--text-muted)]">Workouts Logged</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{workouts.length}</p>
          <p className="mt-3 text-xs text-emerald-300">Open Fitness OS</p>
        </button>

        <button onClick={() => onNavigate('goals')} className="glass-panel rounded-2xl p-5 text-left hover:border-cyan-400/40">
          <p className="text-xs text-[var(--text-muted)]">Goal Progress</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{avgGoalProgress}%</p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${avgGoalProgress}%` }} />
          </div>
        </button>
      </section>
      )}

      {/* Quick Ecosystem Dock */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { id: 'journal' as NavSection, label: 'Journal', icon: BookOpen, count: journalEntries.length },
          { id: 'fitness' as NavSection, label: 'Fitness', icon: Dumbbell, count: workouts.length },
          { id: 'nutrition' as NavSection, label: 'Nutrition', icon: Utensils, count: mealLogs.length },
          { id: 'finance' as NavSection, label: 'Finance', icon: Wallet, count: financeEntries.length },
          { id: 'professional' as NavSection, label: 'Workspaces', icon: Briefcase, count: projects.length },
          { id: 'knowledge' as NavSection, label: 'Knowledge', icon: Sparkles, count: knowledgeDocs.length },
        ].map((q) => (
          <button
            key={q.id}
            onClick={() => onNavigate(q.id)}
            className="glass-panel flex items-center justify-between rounded-xl px-3.5 py-3 text-left transition hover:border-cyan-400/40"
          >
            <div className="flex items-center gap-2">
              <q.icon className="h-4 w-4 text-cyan-400" />
              <span className="text-xs font-medium">{q.label}</span>
            </div>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">{q.count}</span>
          </button>
        ))}
      </section>

      {/* Chart + SHAURYA Brief */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold">Weekly Momentum</h3>
              <p className="text-xs text-[var(--text-muted)]">Completed tasks and habit check-ins (7 days)</p>
            </div>
            <button onClick={() => onNavigate('reports')} className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:underline">
              Full Report <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="actionsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#060c1f',
                    border: '1px solid rgba(56,189,248,0.28)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Area type="monotone" dataKey="actions" name="Completed" stroke="#38bdf8" strokeWidth={2} fillOpacity={1} fill="url(#actionsGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-elevated rounded-2xl p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15">
                  <Cpu className="h-4 w-4 text-cyan-300" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold">Daily Schedule Snapshot</h3>
                  <p className="text-xs text-[var(--text-muted)]">Live rule-based overview</p>
                </div>
              </div>
              <button
                onClick={() => onNavigate('shaurya')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Plan Day
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium text-cyan-100">{brief.headline}</p>
              <ul className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
                {brief.suggestions.map((s, idx) => (
                  <li key={idx} className="text-xs text-[var(--text-secondary)]">
                    <span className="font-mono text-cyan-400 mr-1.5">0{idx + 1}.</span>{s}
                  </li>
                ))}
              </ul>
              {brief.conflicts.length > 0 && (
                <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                  Overlap warning: {brief.conflicts[0]}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigate('shaurya')}
            className="mt-5 inline-flex items-center justify-between rounded-xl border border-cyan-400/20 px-4 py-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/10"
          >
            <span>Open Schedule &amp; Routine Planner</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Bottom 3 Columns */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Today&apos;s Tasks</h3>
            <button onClick={() => onNavigate('tasks')} className="text-xs text-cyan-300 hover:underline">View all</button>
          </div>
          {todayTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No tasks due today.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {todayTasks.slice(0, 6).map((task) => (
                <div key={task.id} className="flex items-start gap-3 py-2.5">
                  <button onClick={() => void toggleTask(task.id, task.completed)} className="mt-0.5 text-slate-400 hover:text-cyan-300">
                    {task.completed ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Circle className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm ${task.completed ? 'line-through text-slate-500' : ''}`}>{task.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{task.priority} · {task.category}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Daily Habits</h3>
            <button onClick={() => onNavigate('habits')} className="text-xs text-cyan-300 hover:underline">Manage</button>
          </div>
          {habits.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No habits configured yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {habits.slice(0, 6).map((habit) => {
                const done = habit.completedDates.includes(todayIso);
                return (
                  <div key={habit.id} className="flex items-center justify-between gap-3 py-2.5">
                    <p className="truncate text-sm">{habit.title}</p>
                    <button
                      onClick={() => void toggleHabitToday(habit.id, habit.completedDates)}
                      className={`rounded-lg px-3 py-1 text-xs font-medium ${
                        done ? 'bg-emerald-500/20 text-emerald-300' : 'border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {done ? 'Done' : 'Log'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Upcoming Events</h3>
            <button onClick={() => onNavigate('calendar')} className="text-xs text-cyan-300 hover:underline">Calendar</button>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No upcoming events.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className="flex items-start gap-3 py-2.5">
                  <CalendarIcon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{ev.title}</p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {ev.date === todayIso ? 'Today' : formatReadableDate(ev.date)} · {ev.startTime}–{ev.endTime}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
