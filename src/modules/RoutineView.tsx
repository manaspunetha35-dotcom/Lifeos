import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import type { RoutineItem } from '../types/lifeos';
import { getDayOfWeek, getOffsetDateIso, getTodayIso } from '../lib/dates';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const RoutineView: React.FC = () => {
  const { routines, timezone, addRoutine, updateRoutine, deleteRoutine, showToast } = useLifeOS();
  const todayIso = getTodayIso(timezone);
  const todayDow = getDayOfWeek(todayIso);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineItem | null>(null);
  const [form, setForm] = useState({
    title: '',
    category: 'Morning',
    startTime: '07:00',
    endTime: '07:45',
    days: [1, 2, 3, 4, 5] as number[],
    notes: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      category: 'Morning',
      startTime: '07:00',
      endTime: '07:45',
      days: [0, 1, 2, 3, 4, 5, 6],
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: RoutineItem) => {
    setEditing(r);
    setForm({
      title: r.title,
      category: r.category || 'Routine',
      startTime: r.startTime,
      endTime: r.endTime,
      days: r.days,
      notes: r.notes || '',
    });
    setModalOpen(true);
  };

  const toggleDay = (day: number) => {
    setForm((prev) => ({
      ...prev,
      days: prev.days.includes(day) ? prev.days.filter((d) => d !== day) : [...prev.days, day].sort(),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      if (editing) {
        await updateRoutine(editing.id, form);
        showToast('Routine updated.', 'success');
      } else {
        await addRoutine({ ...form, completedDates: [] });
        showToast('Routine block added.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const toggleCompleteToday = async (r: RoutineItem) => {
    const done = r.completedDates.includes(todayIso);
    const next = done
      ? r.completedDates.filter((d) => d !== todayIso)
      : [...r.completedDates, todayIso];
    try {
      await updateRoutine(r.id, { completedDates: next });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const todaySchedule = useMemo(
    () =>
      routines
        .filter((r) => r.days.includes(todayDow) || r.days.length === 0)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [routines, todayDow]
  );

  const consistencyPct = (r: RoutineItem) => {
    const last7 = Array.from({ length: 7 }, (_, i) => getOffsetDateIso(-i, timezone));
    const scheduledDays = last7.filter((d) => r.days.length === 0 || r.days.includes(getDayOfWeek(d)));
    if (scheduledDays.length === 0) return 0;
    const hit = scheduledDays.filter((d) => r.completedDates.includes(d)).length;
    return Math.round((hit / scheduledDays.length) * 100);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Smart Routine Planner
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Design recurring time blocks and track daily consistency
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add routine block
        </button>
      </div>

      {/* Today's Timetable */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Today&apos;s Timetable ({DAY_LABELS[todayDow]})
          </h3>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {todaySchedule.filter((r) => r.completedDates.includes(todayIso)).length}/{todaySchedule.length} completed
          </span>
        </div>

        {todaySchedule.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No routine blocks scheduled for today yet.
            </p>
            <button
              onClick={openCreate}
              className="mt-3 text-xs font-medium text-indigo-400 hover:underline"
            >
              Build your daily rhythm
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {todaySchedule.map((r) => {
              const done = r.completedDates.includes(todayIso);
              return (
                <div key={r.id} className="flex items-center gap-4 py-3">
                  <span className="w-28 shrink-0 font-mono text-xs tabular-nums text-sky-500 dark:text-sky-300">
                    {r.startTime} – {r.endTime}
                  </span>
                  <button
                    onClick={() => void toggleCompleteToday(r)}
                    className="text-slate-400 hover:text-indigo-400 shrink-0"
                    aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        done ? 'text-slate-500 line-through' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {r.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {r.category || 'Routine'} · {consistencyPct(r)}% 7-day consistency
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* All Recurring Routines */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          All Recurring Schedules
        </h3>
        {routines.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Your saved routine blocks will appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {routines
              .slice()
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
              .map((r) => {
                const pct = consistencyPct(r);
                return (
                  <div key={r.id} className="glass-panel rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs tabular-nums text-sky-500 dark:text-sky-300">
                          {r.startTime} – {r.endTime}
                        </p>
                        <h4 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                          {r.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(r)}
                          aria-label="Edit routine"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => void deleteRoutine(r.id)}
                          aria-label="Delete routine"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {r.days.length === 7
                        ? 'Every day'
                        : r.days.map((d) => DAY_LABELS[d]).join(', ')}
                    </p>
                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>7-day consistency</span>
                        <span className="font-mono tabular-nums">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit routine block' : 'New routine block'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Activity name</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Deep work sprint"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Start time</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">End time</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Morning, Deep Work, Evening..."
              className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Recurring days</label>
            <div className="flex flex-wrap gap-1.5">
              {DAY_LABELS.map((label, idx) => {
                const active = form.days.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-indigo-500 text-white'
                        : 'border border-slate-700 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400"
            >
              {editing ? 'Save changes' : 'Create routine'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
