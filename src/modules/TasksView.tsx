import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import type { Priority, TaskItem } from '../types/lifeos';
import { formatReadableDate, getOffsetDateIso, getTodayIso } from '../lib/dates';

export const TasksView: React.FC<{ globalSearch: string }> = ({ globalSearch }) => {
  const { tasks, goals, timezone, addTask, updateTask, deleteTask, showToast } = useLifeOS();
  const [viewMode, setViewMode] = useState<'all' | 'today' | 'week'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);

  const todayIso = getTodayIso(timezone);
  const weekEndIso = getOffsetDateIso(7, timezone);

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as Priority,
    category: 'Work',
    dueDate: todayIso,
    dueTime: '',
    goalId: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      priority: 'medium',
      category: 'Work',
      dueDate: todayIso,
      dueTime: '',
      goalId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      priority: t.priority,
      category: t.category,
      dueDate: t.dueDate || '',
      dueTime: t.dueTime || '',
      goalId: t.goalId || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      if (editing) {
        await updateTask(editing.id, form);
        showToast('Task updated.', 'success');
      } else {
        await addTask({ ...form, completed: false, source: 'manual' });
        showToast('Task created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save task.', 'error');
    }
  };

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => {
        if (statusFilter === 'active' && t.completed) return false;
        if (statusFilter === 'completed' && !t.completed) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (viewMode === 'today' && t.dueDate !== todayIso && !(t.dueDate && t.dueDate < todayIso && !t.completed)) {
          return false;
        }
        if (viewMode === 'week' && (!t.dueDate || t.dueDate > weekEndIso)) {
          return false;
        }
        if (
          effectiveSearch &&
          !`${t.title} ${t.category} ${t.description || ''}`.toLowerCase().includes(effectiveSearch)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const pOrder = { high: 0, medium: 1, low: 2 };
        if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority];
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });
  }, [effectiveSearch, priorityFilter, statusFilter, tasks, todayIso, viewMode, weekEndIso]);

  const toggleDone = async (t: TaskItem) => {
    try {
      await updateTask(t.id, {
        completed: !t.completed,
        completedAt: !t.completed ? new Date().toISOString() : '',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTask(id);
      showToast('Task deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const priorityLabelColor = (p: Priority) =>
    p === 'high'
      ? 'text-rose-400'
      : p === 'medium'
      ? 'text-amber-400'
      : 'text-slate-400';

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Task Manager
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {tasks.filter((t) => !t.completed).length} active · {tasks.filter((t) => t.completed).length} completed
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          New task
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1">
            {(['all', 'today', 'week'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition capitalize whitespace-nowrap ${
                  viewMode === mode
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'all' ? 'All views' : mode === 'today' ? 'Daily' : 'Weekly'}
              </button>
            ))}
          </div>

          <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1">
            {(['active', 'completed', 'all'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            className="glass-input rounded-lg px-3 py-1.5 text-xs"
          >
            <option value="all" className="bg-[#0d1326]">All priorities</option>
            <option value="high" className="bg-[#0d1326]">High priority</option>
            <option value="medium" className="bg-[#0d1326]">Medium priority</option>
            <option value="low" className="bg-[#0d1326]">Low priority</option>
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks..."
            className="glass-input w-full rounded-lg py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Task List */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No tasks match your current filters.
            </p>
            <button
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/15 px-4 py-2 text-xs font-medium text-indigo-500 dark:text-indigo-200 hover:bg-indigo-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Create task
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {filtered.map((task) => {
              const isOverdue = !task.completed && task.dueDate && task.dueDate < todayIso;
              return (
                <div
                  key={task.id}
                  className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-slate-200/40 dark:hover:bg-white/[0.03]"
                >
                  <button
                    onClick={() => void toggleDone(task)}
                    aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
                    className="mt-0.5 text-slate-400 hover:text-indigo-400 transition shrink-0"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        task.completed
                          ? 'text-slate-500 line-through'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {task.description}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-medium capitalize ${priorityLabelColor(task.priority)}`}>
                        {task.priority}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{task.category}</span>
                      {task.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={`font-mono tabular-nums ${isOverdue ? 'text-rose-400 font-medium' : ''}`}>
                            {isOverdue ? 'Overdue ' : ''}
                            {formatReadableDate(task.dueDate)}
                            {task.dueTime ? ` ${task.dueTime}` : ''}
                          </span>
                        </>
                      )}
                      {task.source === 'shaurya' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-sky-400">Added via Intelligence</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(task)}
                      aria-label="Edit task"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-white/[0.08] dark:hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void handleDelete(task.id)}
                      aria-label="Delete task"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit task' : 'Create task'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Title</label>
            <input
              type="text"
              required
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="What needs to be done?"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional notes or context..."
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="low" className="bg-[#0d1326]">Low</option>
                <option value="medium" className="bg-[#0d1326]">Medium</option>
                <option value="high" className="bg-[#0d1326]">High</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Work, Study, Health..."
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Due date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Due time</label>
              <input
                type="time"
                value={form.dueTime}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          {goals.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Link to goal (optional)</label>
              <select
                value={form.goalId}
                onChange={(e) => setForm({ ...form, goalId: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="" className="bg-[#0d1326]">None</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id} className="bg-[#0d1326]">
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800/80"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400"
            >
              {editing ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
