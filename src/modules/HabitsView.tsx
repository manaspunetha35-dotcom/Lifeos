import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import { computeStreak } from '../lib/validation';
import { getOffsetDateIso, getTodayIso } from '../lib/dates';

export const HabitsView: React.FC = () => {
  const { habits, timezone, addHabit, updateHabit, deleteHabit, showToast } = useLifeOS();
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Health', targetPerWeek: 5 });

  const todayIso = getTodayIso(timezone);

  const dates = useMemo(() => {
    const count = range === 'week' ? 7 : 30;
    return Array.from({ length: count }, (_, i) => getOffsetDateIso(i - (count - 1), timezone));
  }, [range, timezone]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      await addHabit({
        title: form.title,
        category: form.category,
        targetPerWeek: form.targetPerWeek,
        color: '#38bdf8',
        completedDates: [],
      });
      setForm({ title: '', category: 'Health', targetPerWeek: 5 });
      setModalOpen(false);
      showToast('Habit created.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create habit.', 'error');
    }
  };

  const toggleDate = async (habitId: string, existing: string[], dateIso: string) => {
    const next = existing.includes(dateIso)
      ? existing.filter((d) => d !== dateIso)
      : [...existing, dateIso];
    try {
      await updateHabit(habitId, { completedDates: next });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Habit Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track daily consistency across weekly and monthly views
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1">
            {(['week', 'month'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition ${
                  range === r
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r === 'week' ? '7 Days' : '30 Days'}
              </button>
            ))}
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New habit
          </button>
        </div>
      </div>

      {habits.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No habits created yet. Build consistency with one small daily cue.
          </p>
          <button
            onClick={() => setModalOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add first habit
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {habits.map((h) => {
            const streak = computeStreak(h.completedDates, todayIso);
            const hits = dates.filter((d) => h.completedDates.includes(d)).length;
            const rate = Math.round((hits / dates.length) * 100);
            const todayDone = h.completedDates.includes(todayIso);

            return (
              <div key={h.id} className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {h.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {h.category} · {streak}d streak · {rate}% ({hits}/{dates.length})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void toggleDate(h.id, h.completedDates, todayIso)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        todayDone
                          ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-300'
                          : 'bg-indigo-500 text-white hover:bg-indigo-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {todayDone ? 'Done today' : 'Mark today'}
                    </button>
                    <button
                      onClick={() => void deleteHabit(h.id)}
                      aria-label="Delete habit"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {range === 'week' ? (
                  <div className="mt-4 grid grid-cols-7 gap-2">
                    {dates.map((iso) => {
                      const done = h.completedDates.includes(iso);
                      const label = new Intl.DateTimeFormat('en-US', {
                        weekday: 'short',
                        timeZone: 'UTC',
                      }).format(new Date(`${iso}T12:00:00Z`));
                      return (
                        <button
                          key={iso}
                          onClick={() => void toggleDate(h.id, h.completedDates, iso)}
                          className={`flex flex-col items-center justify-center rounded-xl py-2.5 text-xs transition ${
                            done
                              ? 'bg-indigo-500/25 border border-indigo-400/40 text-indigo-700 dark:text-sky-200'
                              : 'border border-slate-200 dark:border-white/[0.08] text-slate-500 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="mt-0.5 font-mono text-[11px] tabular-nums">
                            {iso.slice(8)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {dates.map((iso) => {
                      const done = h.completedDates.includes(iso);
                      return (
                        <button
                          key={iso}
                          title={iso}
                          onClick={() => void toggleDate(h.id, h.completedDates, iso)}
                          className={`h-6 w-6 rounded-md transition ${
                            done
                              ? 'bg-indigo-500 hover:bg-indigo-400'
                              : 'bg-slate-200/80 dark:bg-slate-800/80 hover:bg-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create habit">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Habit name</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., 30 min workout"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Target / week</label>
              <input
                type="number"
                min={1}
                max={7}
                value={form.targetPerWeek}
                onChange={(e) => setForm({ ...form, targetPerWeek: Number(e.target.value) })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400">
              Create habit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
