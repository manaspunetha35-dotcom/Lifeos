import React, { useState } from 'react';
import { CheckCircle2, Circle, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import type { GoalItem } from '../types/lifeos';
import { formatReadableDate } from '../lib/dates';
import { runGoalBreakdown } from '../shaurya/client/shauryaApi';

export const GoalsView: React.FC<{ globalSearch: string }> = ({ globalSearch }) => {
  const { goals, preferences, addGoal, updateGoal, deleteGoal, showToast } = useLifeOS();
  const [horizonFilter, setHorizonFilter] = useState<'all' | 'short' | 'long'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    horizon: 'short' as 'short' | 'long',
    category: 'Career',
    deadline: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      await addGoal({ ...form, progress: 0, milestones: [] });
      setForm({ title: '', description: '', horizon: 'short', category: 'Career', deadline: '' });
      setModalOpen(false);
      showToast('Goal created.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save goal.', 'error');
    }
  };

  const recalcProgress = (milestones: GoalItem['milestones']) => {
    if (milestones.length === 0) return 0;
    return Math.round((milestones.filter((m) => m.done).length / milestones.length) * 100);
  };

  const addMilestone = async (g: GoalItem) => {
    const title = (milestoneInputs[g.id] || '').trim();
    if (!title) return;
    const next = [...g.milestones, { id: `ms-${Date.now()}`, title, done: false }];
    await updateGoal(g.id, { milestones: next, progress: recalcProgress(next) });
    setMilestoneInputs((prev) => ({ ...prev, [g.id]: '' }));
  };

  const toggleMilestone = async (g: GoalItem, msId: string) => {
    const next = g.milestones.map((m) => (m.id === msId ? { ...m, done: !m.done } : m));
    await updateGoal(g.id, { milestones: next, progress: recalcProgress(next) });
  };

  const handleAIBreakdown = async (g: GoalItem) => {
    setAiLoadingId(g.id);
    try {
      const res = await runGoalBreakdown(g.title, g.description || '', g.deadline || '', preferences);
      const newMilestones = [
        ...g.milestones,
        ...res.data.milestones.map((title, i) => ({
          id: `ms-ai-${Date.now()}-${i}`,
          title: title.slice(0, 140),
          done: false,
        })),
      ].slice(0, 30);
      await updateGoal(g.id, {
        aiPlanSummary: res.data.summary,
        milestones: newMilestones,
        progress: recalcProgress(newMilestones),
      });
      showToast(`Added ${res.data.milestones.length} suggested milestones via ${res.model}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Goal breakdown failed.', 'error');
    } finally {
      setAiLoadingId(null);
    }
  };

  const q = globalSearch.trim().toLowerCase();
  const filtered = goals.filter((g) => {
    if (horizonFilter !== 'all' && g.horizon !== horizonFilter) return false;
    if (q && !`${g.title} ${g.category} ${g.description || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Goal Manager
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track short-term and long-term goals with milestone checklists and AI action plans
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1">
            {(['all', 'short', 'long'] as const).map((h) => (
              <button
                key={h}
                onClick={() => setHorizonFilter(h)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                  horizonFilter === h
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {h === 'all' ? 'All' : h === 'short' ? 'Short-term' : 'Long-term'}
              </button>
            ))}
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New goal
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No goals found. Set a clear target and let LifeOS Intelligence break it into milestones.
          </p>
          <button
            onClick={() => setModalOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Create first goal
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filtered.map((g) => (
            <div key={g.id} className="glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {g.horizon === 'short' ? 'Short-term' : 'Long-term'} · {g.category}
                    {g.deadline ? ` · Due ${formatReadableDate(g.deadline)}` : ''}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {g.title}
                  </h3>
                  {g.description && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {g.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => void handleAIBreakdown(g)}
                    disabled={aiLoadingId === g.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-500 dark:text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50 whitespace-nowrap"
                  >
                    {aiLoadingId === g.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    AI Plan
                  </button>
                  <button
                    onClick={() => void deleteGoal(g.id)}
                    aria-label="Delete goal"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Milestone progress</span>
                  <span className="font-mono tabular-nums">{g.progress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all"
                    style={{ width: `${g.progress}%` }}
                  />
                </div>
              </div>

              {g.aiPlanSummary && (
                <p className="rounded-xl border border-indigo-400/20 bg-indigo-500/[0.06] p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {g.aiPlanSummary}
                </p>
              )}

              <div className="space-y-2">
                {g.milestones.map((m) => (
                  <div key={m.id} className="flex items-center gap-2.5 text-sm">
                    <button
                      onClick={() => void toggleMilestone(g, m.id)}
                      className="text-slate-400 hover:text-emerald-400 shrink-0"
                    >
                      {m.done ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <span className={m.done ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200'}>
                      {m.title}
                    </span>
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={milestoneInputs[g.id] || ''}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({ ...prev, [g.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void addMilestone(g);
                      }
                    }}
                    placeholder="Add milestone..."
                    className="glass-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={() => void addMilestone(g)}
                    className="rounded-lg border border-slate-300 dark:border-white/[0.12] px-3 py-1.5 text-xs font-medium hover:bg-white/[0.06]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create goal">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Goal title</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Launch portfolio site"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Horizon</label>
              <select
                value={form.horizon}
                onChange={(e) => setForm({ ...form, horizon: e.target.value as 'short' | 'long' })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="short" className="bg-[#0d1326]">Short-term</option>
                <option value="long" className="bg-[#0d1326]">Long-term</option>
              </select>
            </div>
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
              <label className="mb-1 block text-xs font-medium text-slate-300">Deadline</label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400">
              Create goal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
