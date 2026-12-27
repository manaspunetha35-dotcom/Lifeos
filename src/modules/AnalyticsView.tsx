import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLifeOS } from '../context/LifeOSContext';
import { getOffsetDateIso } from '../lib/dates';

const COLORS = ['#6366f1', '#38bdf8', '#a78bfa', '#34d399', '#f59e0b'];

export const AnalyticsView: React.FC = () => {
  const { tasks, habits, studySessions, goals, timezone } = useLifeOS();
  const [range, setRange] = useState<'7d' | '30d'>('7d');

  const days = range === '7d' ? 7 : 30;

  const seriesData = useMemo(() => {
    return Array.from({ length: days }, (_, idx) => {
      const iso = getOffsetDateIso(idx - (days - 1), timezone);
      const label =
        days === 7
          ? new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
              new Date(`${iso}T12:00:00Z`)
            )
          : iso.slice(5);
      const completedTasks = tasks.filter(
        (t) => t.completed && (t.completedAt?.slice(0, 10) === iso || (!t.completedAt && t.dueDate === iso))
      ).length;
      const habitHits = habits.filter((h) => h.completedDates.includes(iso)).length;
      const studyHours = Number(
        (
          studySessions
            .filter((s) => s.completed && s.date === iso)
            .reduce((a, s) => a + s.durationMinutes, 0) / 60
        ).toFixed(2)
      );
      return { label, completedTasks, habitHits, studyHours };
    });
  }, [days, habits, studySessions, tasks, timezone]);

  const taskByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      map.set(t.category || 'Other', (map.get(t.category || 'Other') ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [tasks]);

  const habitStats = useMemo(() => {
    const windowDates = Array.from({ length: days }, (_, i) => getOffsetDateIso(-i, timezone));
    return habits.map((h) => ({
      name: h.title.length > 18 ? `${h.title.slice(0, 18)}…` : h.title,
      rate: Math.round((windowDates.filter((d) => h.completedDates.includes(d)).length / days) * 100),
    }));
  }, [days, habits, timezone]);

  const completedTasksTotal = tasks.filter((t) => t.completed).length;
  const taskCompletionRate = tasks.length > 0 ? Math.round((completedTasksTotal / tasks.length) * 100) : 0;
  const totalStudyHrs = (
    studySessions.filter((s) => s.completed).reduce((a, s) => a + s.durationMinutes, 0) / 60
  ).toFixed(1);
  const avgHabitRate =
    habitStats.length > 0
      ? Math.round(habitStats.reduce((a, b) => a + b.rate, 0) / habitStats.length)
      : 0;
  const avgGoalProgress =
    goals.length > 0 ? Math.round(goals.reduce((a, g) => a + g.progress, 0) / goals.length) : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real metrics derived directly from your stored LifeOS activity
          </p>
        </div>
        <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1 self-start">
          {(['7d', '30d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                range === r
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {r === '7d' ? 'Last 7 days' : 'Last 30 days'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Task Completion</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {taskCompletionRate}%
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            {completedTasksTotal}/{tasks.length} tasks
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Habit Consistency</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {avgHabitRate}%
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            across {habits.length} habits
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Study Hours</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {totalStudyHrs}h
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            {studySessions.filter((s) => s.completed).length} sessions done
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Goal Completion</p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {avgGoalProgress}%
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            {goals.length} active goals
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
            Tasks & Habit Activity
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="taskArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="habitArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0d1326', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }} />
                <Area type="monotone" dataKey="completedTasks" name="Tasks done" stroke="#818cf8" fill="url(#taskArea)" strokeWidth={2} />
                <Area type="monotone" dataKey="habitHits" name="Habits done" stroke="#38bdf8" fill="url(#habitArea)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
            Study Hours Logged
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seriesData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0d1326', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }} />
                <Bar dataKey="studyHours" name="Hours" fill="#a78bfa" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
            Habit Consistency Breakdown
          </h3>
          {habitStats.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">Add habits to inspect consistency trends.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={habitStats} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                  <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} width={110} />
                  <Tooltip contentStyle={{ backgroundColor: '#0d1326', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="rate" name="Consistency %" fill="#38bdf8" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
            Tasks by Category
          </h3>
          {taskByCategory.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">Add tasks to view category distribution.</p>
          ) : (
            <div className="h-64 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={taskByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {taskByCategory.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0d1326', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '10px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
