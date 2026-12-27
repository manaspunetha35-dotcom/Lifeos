import React, { useState } from 'react';
import { ArrowRight, Calendar, Check, Loader2, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { useLifeOS } from '../context/LifeOSContext';
import { runQuickCapture } from '../shaurya/client/shauryaApi';
import { getTodayIso } from '../lib/dates';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface ParsedPreview {
  kind: 'task' | 'event' | 'habit' | 'goal' | 'note' | 'study_session';
  title: string;
  category: string;
  date: string;
  time: string;
  priority: 'low' | 'medium' | 'high';
  durationMinutes?: number;
  notes?: string;
}

export const QuickCaptureModal: React.FC<Props> = ({ open, onClose }) => {
  const {
    timezone,
    preferences,
    addTask,
    addEvent,
    addHabit,
    addGoal,
    addNote,
    addStudySession,
    showToast,
  } = useLifeOS();
  const [input, setInput] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [meta, setMeta] = useState<{ provider: string; model: string } | null>(null);

  const resetAndClose = () => {
    setInput('');
    setPreview(null);
    setError(null);
    setMeta(null);
    onClose();
  };

  const handleParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setParsing(true);
    setError(null);
    setPreview(null);
    try {
      const res = await runQuickCapture(input.trim(), timezone, preferences);
      setPreview(res.data);
      setMeta({ provider: res.provider, model: res.model });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse input.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview) return;
    setSaving(true);
    setError(null);
    try {
      const date = preview.date || getTodayIso(timezone);
      if (preview.kind === 'task') {
        await addTask({
          title: preview.title,
          description: preview.notes || '',
          priority: preview.priority,
          category: preview.category || 'Personal',
          dueDate: date,
          dueTime: preview.time || '',
          completed: false,
          source: 'quick_capture',
        });
      } else if (preview.kind === 'event') {
        const start = preview.time || '09:00';
        const [h, m] = start.split(':').map(Number);
        const endH = String(((h || 9) + 1) % 24).padStart(2, '0');
        const end = `${endH}:${String(m || 0).padStart(2, '0')}`;
        await addEvent({
          title: preview.title,
          date,
          startTime: start,
          endTime: end,
          category: preview.category || 'Personal',
          description: preview.notes || '',
        });
      } else if (preview.kind === 'habit') {
        await addHabit({
          title: preview.title,
          category: preview.category || 'Personal',
          targetPerWeek: 5,
          color: '#38bdf8',
          completedDates: [],
        });
      } else if (preview.kind === 'goal') {
        await addGoal({
          title: preview.title,
          description: preview.notes || '',
          horizon: 'short',
          category: preview.category || 'Personal',
          deadline: preview.date || '',
          progress: 0,
          milestones: [],
        });
      } else if (preview.kind === 'study_session') {
        await addStudySession({
          subjectId: 'general',
          subjectName: preview.category || 'Study',
          topic: preview.title,
          date,
          durationMinutes: preview.durationMinutes || 45,
          completed: false,
          notes: preview.notes || '',
        });
      } else {
        await addNote({
          title: preview.title,
          content: preview.notes || input.trim(),
          folder: preview.category || 'General',
          tags: [],
          pinned: false,
        });
      }
      showToast(`Saved ${preview.kind.replace('_', ' ')}: "${preview.title}"`, 'success');
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Quick Capture"
      subtitle="Type a natural command and LifeOS Intelligence will parse a preview for confirmation."
    >
      <form onSubmit={handleParse} className="space-y-4">
        <div className="relative">
          <input
            type="text"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='e.g., "Study physics tomorrow at 6 PM high priority"'
            className="glass-input w-full rounded-xl px-4 py-3 pr-24 text-sm"
          />
          <button
            type="submit"
            disabled={parsing || !input.trim()}
            className="absolute right-1.5 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-50"
          >
            {parsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Parse
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
      </form>

      {preview && (
        <div className="mt-5 space-y-4 rounded-xl border border-indigo-400/25 bg-indigo-500/[0.06] p-4 animate-fade-in">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-indigo-300">Preview before saving</span>
            {meta && <span className="font-mono">{meta.provider} · {meta.model}</span>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Type</label>
              <select
                value={preview.kind}
                onChange={(e) => setPreview({ ...preview, kind: e.target.value as ParsedPreview['kind'] })}
                className="glass-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="task" className="bg-[#0d1326]">Task</option>
                <option value="event" className="bg-[#0d1326]">Calendar Event</option>
                <option value="study_session" className="bg-[#0d1326]">Study Session</option>
                <option value="habit" className="bg-[#0d1326]">Habit</option>
                <option value="goal" className="bg-[#0d1326]">Goal</option>
                <option value="note" className="bg-[#0d1326]">Note</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Priority</label>
              <select
                value={preview.priority}
                onChange={(e) => setPreview({ ...preview, priority: e.target.value as ParsedPreview['priority'] })}
                className="glass-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="low" className="bg-[#0d1326]">Low</option>
                <option value="medium" className="bg-[#0d1326]">Medium</option>
                <option value="high" className="bg-[#0d1326]">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Action title</label>
            <input
              type="text"
              value={preview.title}
              onChange={(e) => setPreview({ ...preview, title: e.target.value })}
              className="glass-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Category</label>
              <input
                type="text"
                value={preview.category}
                onChange={(e) => setPreview({ ...preview, category: e.target.value })}
                className="glass-input w-full rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Date</label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="date"
                  value={preview.date}
                  onChange={(e) => setPreview({ ...preview, date: e.target.value })}
                  className="glass-input w-full rounded-lg py-2 pl-8 pr-2 text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Time</label>
              <input
                type="time"
                value={preview.time}
                onChange={(e) => setPreview({ ...preview, time: e.target.value })}
                className="glass-input w-full rounded-lg px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/80"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Confirm & Save
            </button>
          </div>
        </div>
      )}

      {!preview && !parsing && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Try:</span>
          {[
            'Study thermodynamics tomorrow at 6 PM',
            'Pay electricity bill Friday high priority',
            'Morning jog habit daily',
          ].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setInput(ex)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
            >
              <span>{ex}</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
};
