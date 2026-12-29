import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import {
  emptyRecycleBin,
  getRecycleBinItems,
  removeFromRecycleBin,
  subscribeRecycleBin,
  type RecycleBinEntry,
  type RecycleItemKind,
} from '../lib/recycleBin';
import type { GoalMilestone, Priority } from '../types/lifeos';

const KIND_LABELS: Record<RecycleItemKind, string> = {
  task: 'Task',
  note: 'Note',
  event: 'Event',
  habit: 'Habit',
  goal: 'Goal',
  journal: 'Journal',
};

export const RecycleBinView: React.FC = () => {
  const { user, addTask, addNote, addEvent, addHabit, addGoal, addRecord, showToast } = useLifeOS();
  const uid = user?.uid;
  const [items, setItems] = useState<RecycleBinEntry[]>(() => getRecycleBinItems(uid));
  const [filter, setFilter] = useState<'all' | RecycleItemKind>('all');
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    setItems(getRecycleBinItems(uid));
    return subscribeRecycleBin(() => setItems(getRecycleBinItems(uid)));
  }, [uid]);

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.kind === filter)),
    [filter, items]
  );

  const handleRestore = async (entry: RecycleBinEntry) => {
    setRestoringId(entry.binId);
    const p = entry.payload;
    try {
      if (entry.kind === 'task') {
        await addTask({
          title: String(p.title || entry.title),
          description: String(p.description || ''),
          priority: (p.priority as Priority) || 'medium',
          category: String(p.category || 'Personal'),
          dueDate: p.dueDate ? String(p.dueDate) : undefined,
          dueTime: p.dueTime ? String(p.dueTime) : undefined,
          completed: Boolean(p.completed),
          completedAt: p.completedAt ? String(p.completedAt) : undefined,
          goalId: p.goalId ? String(p.goalId) : undefined,
          source: 'manual',
        });
      } else if (entry.kind === 'note') {
        await addNote({
          title: String(p.title || entry.title),
          content: String(p.content || ''),
          folder: String(p.folder || 'General'),
          tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
          pinned: Boolean(p.pinned),
          aiSummary: p.aiSummary ? String(p.aiSummary) : undefined,
        });
      } else if (entry.kind === 'event') {
        await addEvent({
          title: String(p.title || entry.title),
          date: String(p.date || new Date().toISOString().slice(0, 10)),
          startTime: String(p.startTime || '09:00'),
          endTime: String(p.endTime || '10:00'),
          category: String(p.category || 'Personal'),
          description: p.description ? String(p.description) : undefined,
          linkedTaskId: p.linkedTaskId ? String(p.linkedTaskId) : undefined,
          linkedGoalId: p.linkedGoalId ? String(p.linkedGoalId) : undefined,
        });
      } else if (entry.kind === 'habit') {
        await addHabit({
          title: String(p.title || entry.title),
          category: String(p.category || 'Health'),
          targetPerWeek: Number(p.targetPerWeek || 5),
          color: String(p.color || '#38bdf8'),
          completedDates: Array.isArray(p.completedDates) ? p.completedDates.map(String) : [],
        });
      } else if (entry.kind === 'goal') {
        await addGoal({
          title: String(p.title || entry.title),
          description: p.description ? String(p.description) : undefined,
          horizon: p.horizon === 'long' ? 'long' : 'short',
          category: String(p.category || 'Personal'),
          deadline: p.deadline ? String(p.deadline) : undefined,
          progress: Number(p.progress || 0),
          milestones: Array.isArray(p.milestones) ? (p.milestones as GoalMilestone[]) : [],
          aiPlanSummary: p.aiPlanSummary ? String(p.aiPlanSummary) : undefined,
        });
      } else if (entry.kind === 'journal') {
        await addRecord('journalEntries', {
          date: String(p.date || new Date().toISOString().slice(0, 10)),
          title: String(p.title || entry.title),
          reflection: String(p.reflection || ''),
          activities: p.activities ? String(p.activities) : undefined,
          achievements: p.achievements ? String(p.achievements) : undefined,
          mood: p.mood ? String(p.mood) : undefined,
        });
      }
      removeFromRecycleBin(uid, entry.binId);
      showToast(`Restored "${entry.title}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to restore item.', 'error');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-white">Recycle Bin</h2>
          <p className="text-xs text-slate-400">
            Deleted tasks, notes, calendar events, habits, goals, and journal entries are held here so you can restore them anytime.
          </p>
        </div>
        {items.length > 0 && !confirmEmpty && (
          <button
            onClick={() => setConfirmEmpty(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" /> Empty Bin ({items.length})
          </button>
        )}
        {confirmEmpty && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                emptyRecycleBin(uid);
                setConfirmEmpty(false);
                showToast('Recycle bin emptied.', 'info');
              }}
              className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Confirm Empty
            </button>
            <button
              onClick={() => setConfirmEmpty(false)}
              className="rounded-xl border border-white/[0.12] px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'task', 'note', 'event', 'habit', 'goal', 'journal'] as const).map((k) => {
          const count = k === 'all' ? items.length : items.filter((i) => i.kind === k).length;
          return (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                filter === k
                  ? 'border border-cyan-400/40 bg-cyan-500/18 text-cyan-200'
                  : 'border border-white/[0.08] text-slate-400 hover:bg-white/[0.05]'
              }`}
            >
              {k === 'all' ? 'All' : KIND_LABELS[k]} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl py-16 text-center">
          <Trash2 className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm text-slate-300">Recycle Bin is empty</p>
          <p className="mt-1 text-xs text-slate-500">
            Items you delete from Tasks, Notes, Calendar, Habits, Goals, or Journal will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((entry) => (
            <div
              key={entry.binId}
              className="glass-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-cyan-400/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
                    {KIND_LABELS[entry.kind]}
                  </span>
                  <p className="truncate text-sm font-medium text-white">{entry.title}</p>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Deleted {new Date(entry.deletedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  disabled={restoringId === entry.binId}
                  onClick={() => void handleRestore(entry)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {restoringId === entry.binId ? 'Restoring...' : 'Restore'}
                </button>
                {confirmDeleteId === entry.binId ? (
                  <>
                    <button
                      onClick={() => {
                        removeFromRecycleBin(uid, entry.binId);
                        setConfirmDeleteId(null);
                        showToast('Permanently deleted.', 'info');
                      }}
                      className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Delete Forever
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-xl px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/[0.06]"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteId(entry.binId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
