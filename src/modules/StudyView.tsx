import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import type { SubjectItem } from '../types/lifeos';
import { formatReadableDate, getTodayIso } from '../lib/dates';
import { buildStudyRevisionTipLocal } from '../lib/ruleBasedPlanner';

export const StudyView: React.FC = () => {
  const {
    subjects,
    studySessions,
    profile,
    timezone,
    addSubject,
    updateSubject,
    deleteSubject,
    addStudySession,
    updateStudySession,
    deleteStudySession,
    showToast,
  } = useLifeOS();

  const [subjectModal, setSubjectModal] = useState(false);
  const [sessionModal, setSessionModal] = useState(false);
  const [chapterInput, setChapterInput] = useState<Record<string, string>>({});
  const [planningId, setPlanningId] = useState<string | null>(null);

  const [subForm, setSubForm] = useState({ name: '', code: '', targetHours: 20, notes: '' });
  const [sesForm, setSesForm] = useState({
    subjectId: '',
    topic: '',
    date: getTodayIso(timezone),
    durationMinutes: 60,
  });

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subForm.name.trim()) return;
    try {
      await addSubject({
        name: subForm.name,
        code: subForm.code,
        color: '#38bdf8',
        targetHours: subForm.targetHours,
        chapters: [],
        notes: subForm.notes,
      });
      setSubForm({ name: '', code: '', targetHours: 20, notes: '' });
      setSubjectModal(false);
      showToast('Subject added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add subject.', 'error');
    }
  };

  const handleAddChapter = async (s: SubjectItem) => {
    const title = (chapterInput[s.id] || '').trim();
    if (!title) return;
    try {
      await updateSubject(s.id, {
        chapters: [
          ...s.chapters,
          { id: `ch-${Date.now()}`, title, completed: false },
        ],
      });
      setChapterInput((prev) => ({ ...prev, [s.id]: '' }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add chapter.', 'error');
    }
  };

  const handleToggleChapter = async (s: SubjectItem, chId: string) => {
    const next = s.chapters.map((c) => (c.id === chId ? { ...c, completed: !c.completed } : c));
    await updateSubject(s.id, { chapters: next });
  };

  const handleAddSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesForm.topic.trim()) return;
    const sub = subjects.find((x) => x.id === sesForm.subjectId);
    try {
      await addStudySession({
        subjectId: sub?.id || 'general',
        subjectName: sub?.name || 'General',
        topic: sesForm.topic,
        date: sesForm.date,
        durationMinutes: sesForm.durationMinutes,
        completed: false,
      });
      setSesForm({ subjectId: '', topic: '', date: getTodayIso(timezone), durationMinutes: 60 });
      setSessionModal(false);
      showToast('Study session scheduled.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to schedule session.', 'error');
    }
  };

  const handleRevisionPlan = async (s: SubjectItem) => {
    setPlanningId(s.id);
    try {
      const remaining = s.chapters.filter((c) => !c.completed).map((c) => c.title);
      const data = buildStudyRevisionTipLocal(s.name, remaining, s.targetHours, profile?.educationLevel);
      const tipText = `${data.strategy}\n${data.recommendedSessions
        .map((x) => `• ${x.topic} (${x.durationMinutes}m · ${x.method})`)
        .join('\n')}`;
      await updateSubject(s.id, { aiRevisionTip: tipText });
      showToast('Revision plan generated locally.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate revision tip.', 'error');
    } finally {
      setPlanningId(null);
    }
  };

  const completedMinutes = studySessions
    .filter((s) => s.completed)
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Study OS
          </h2>
          <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {subjects.length} subjects · {(completedMinutes / 60).toFixed(1)}h completed study time
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSessionModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/[0.12] px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
          >
            <Plus className="h-4 w-4" />
            Schedule session
          </button>
          <button
            onClick={() => setSubjectModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-4 w-4" />
            Add subject
          </button>
        </div>
      </div>

      {/* Subjects Grid */}
      {subjects.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Add your subjects to track syllabus chapters and generate structured revision plans.
          </p>
          <button
            onClick={() => setSubjectModal(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add first subject
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {subjects.map((sub) => {
            const done = sub.chapters.filter((c) => c.completed).length;
            const total = sub.chapters.length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const loggedHrs = (
              studySessions
                .filter((s) => s.completed && s.subjectId === sub.id)
                .reduce((a, s) => a + s.durationMinutes, 0) / 60
            ).toFixed(1);

            return (
              <div key={sub.id} className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {sub.name}
                    </h3>
                    <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {sub.code ? `${sub.code} · ` : ''}
                      {loggedHrs} / {sub.targetHours}h · {pct}% syllabus
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => void handleRevisionPlan(sub)}
                      disabled={planningId === sub.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-500 dark:text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50"
                    >
                      {planningId === sub.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Plan
                    </button>
                    <button
                      onClick={() => void deleteSubject(sub.id)}
                      aria-label="Delete subject"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Chapters */}
                <div className="space-y-2">
                  {sub.chapters.map((ch) => (
                    <div key={ch.id} className="flex items-center gap-2.5 text-sm">
                      <button
                        onClick={() => void handleToggleChapter(sub, ch.id)}
                        className="text-slate-400 hover:text-sky-400 shrink-0"
                      >
                        {ch.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <span
                        className={
                          ch.completed
                            ? 'text-slate-500 line-through'
                            : 'text-slate-800 dark:text-slate-200'
                        }
                      >
                        {ch.title}
                      </span>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={chapterInput[sub.id] || ''}
                      onChange={(e) =>
                        setChapterInput((prev) => ({ ...prev, [sub.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddChapter(sub);
                        }
                      }}
                      placeholder="Add chapter or topic..."
                      className="glass-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => void handleAddChapter(sub)}
                      className="rounded-lg border border-slate-300 dark:border-white/[0.12] px-3 py-1.5 text-xs font-medium hover:bg-white/[0.06]"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {sub.aiRevisionTip && (
                  <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    <p className="mb-1 font-medium text-sky-400">Revision Schedule Suggestion</p>
                    {sub.aiRevisionTip}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Study Sessions Log */}
      <section className="glass-panel rounded-2xl p-6">
        <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
          Revision & Study Sessions
        </h3>
        {studySessions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No study sessions scheduled yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {studySessions
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((ses) => (
                <div key={ses.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => void updateStudySession(ses.id, { completed: !ses.completed })}
                      className="text-slate-400 hover:text-emerald-400 shrink-0"
                    >
                      {ses.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          ses.completed
                            ? 'text-slate-500 line-through'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {ses.topic}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {ses.subjectName} · {formatReadableDate(ses.date)} · {ses.durationMinutes} min
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => void deleteStudySession(ses.id)}
                    aria-label="Delete session"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
          </div>
        )}
      </section>

      <Modal open={subjectModal} onClose={() => setSubjectModal(false)} title="Add subject">
        <form onSubmit={handleAddSubject} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Subject name</label>
            <input
              type="text"
              required
              autoFocus
              value={subForm.name}
              onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
              placeholder="e.g., Physics"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Code (optional)</label>
              <input
                type="text"
                value={subForm.code}
                onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                placeholder="PHY-101"
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Target hours</label>
              <input
                type="number"
                min={1}
                value={subForm.targetHours}
                onChange={(e) => setSubForm({ ...subForm, targetHours: Number(e.target.value) })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubjectModal(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400">
              Add subject
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={sessionModal} onClose={() => setSessionModal(false)} title="Schedule study session">
        <form onSubmit={handleAddSession} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Subject</label>
            <select
              value={sesForm.subjectId}
              onChange={(e) => setSesForm({ ...sesForm, subjectId: e.target.value })}
              className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
            >
              <option value="" className="bg-[#0d1326]">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0d1326]">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Topic</label>
            <input
              type="text"
              required
              value={sesForm.topic}
              onChange={(e) => setSesForm({ ...sesForm, topic: e.target.value })}
              placeholder="e.g., Thermodynamics Laws revision"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Date</label>
              <input
                type="date"
                value={sesForm.date}
                onChange={(e) => setSesForm({ ...sesForm, date: e.target.value })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Duration (min)</label>
              <input
                type="number"
                min={10}
                max={480}
                step={5}
                value={sesForm.durationMinutes}
                onChange={(e) => setSesForm({ ...sesForm, durationMinutes: Number(e.target.value) })}
                className="glass-input w-full rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSessionModal(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400">
              Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
