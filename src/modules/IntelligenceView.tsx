import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Coffee,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { getTodayIso } from '../lib/dates';
import {
  generateDailyPlan,
  generateRoutinePlan,
  generateStudySchedulePlan,
  generateWeeklyPlan,
  timeToMinutes,
  type GeneratedSchedulePlan,
  type PlanBlock,
  type PlanBlockTarget,
  type PlanType,
} from '../lib/ruleBasedPlanner';

const TABS: Array<{ id: PlanType; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'daily', label: 'Daily Plan', icon: Calendar },
  { id: 'weekly', label: 'Weekly Plan', icon: CalendarDays },
  { id: 'routine', label: 'Routine Builder', icon: Repeat },
  { id: 'study', label: 'Study Schedule', icon: BookOpen },
];

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

const STORAGE_KEY_PREFIX = 'lifeos_planner_draft_v1_';

function loadDraft(uid: string | undefined, tab: PlanType): GeneratedSchedulePlan | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${uid || 'anon'}_${tab}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GeneratedSchedulePlan;
    if (!parsed || !Array.isArray(parsed.blocks)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveDraft(uid: string | undefined, tab: PlanType, plan: GeneratedSchedulePlan | null) {
  try {
    const key = `${STORAGE_KEY_PREFIX}${uid || 'anon'}_${tab}`;
    if (!plan) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(plan));
  } catch {
    // Ignore storage quota errors
  }
}

export const IntelligenceView: React.FC = () => {
  const {
    user,
    profile,
    timezone,
    tasks,
    events,
    routines,
    goals,
    habits,
    subjects,
    studySessions,
    addEvent,
    addTask,
    addRoutine,
    addStudySession,
    showToast,
  } = useLifeOS();

  const todayIso = getTodayIso(timezone);
  const [activeTab, setActiveTab] = useState<PlanType>('daily');
  const [saving, setSaving] = useState(false);

  // User planner parameters
  const [targetDate, setTargetDate] = useState(todayIso);
  const [dayStart, setDayStart] = useState('08:30');
  const [dayEnd, setDayEnd] = useState('21:00');
  const [focusMinutes, setFocusMinutes] = useState(50);
  const [breakMinutes, setBreakMinutes] = useState(10);
  const [dailyFocusHours, setDailyFocusHours] = useState(3.5);
  const [dailyStudyHours, setDailyStudyHours] = useState(2);
  const [wakeTime, setWakeTime] = useState(profile?.wakeTime || '07:00');
  const [sleepTime, setSleepTime] = useState(profile?.sleepTime || '23:00');
  const [includeWorkout, setIncludeWorkout] = useState(true);
  const [routineDays, setRoutineDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [goalPrompt, setGoalPrompt] = useState('');

  // Plan state & live change detection
  const [plans, setPlans] = useState<Partial<Record<PlanType, GeneratedSchedulePlan>>>({});
  const [planFingerprints, setPlanFingerprints] = useState<Partial<Record<PlanType, string>>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Fingerprint of real user data so we detect when tasks/events/routines/subjects change
  const dataFingerprint = useMemo(() => {
    const tSig = tasks.map((t) => `${t.id}:${t.completed ? 1 : 0}:${t.priority}:${t.dueDate || ''}`).join('|');
    const eSig = events.map((e) => `${e.id}:${e.date}:${e.startTime}-${e.endTime}`).join('|');
    const rSig = routines.map((r) => `${r.id}:${r.startTime}-${r.endTime}:${(r.days || []).join('')}`).join('|');
    const sSig = subjects.map((s) => `${s.id}:${s.chapters.filter((c) => !c.completed).length}`).join('|');
    const gSig = goals.map((g) => `${g.id}:${g.progress}`).join('|');
    return `${tSig}#${eSig}#${rSig}#${sSig}#${gSig}`;
  }, [events, goals, routines, subjects, tasks]);

  // Build plan using deterministic rule-based algorithms
  const buildPlan = (tab: PlanType): GeneratedSchedulePlan => {
    if (tab === 'daily') {
      return generateDailyPlan({
        targetDateIso: targetDate || todayIso,
        dayStart,
        dayEnd,
        focusMinutes,
        breakMinutes,
        goalPrompt,
        tasks,
        events,
        routines,
        goals,
        habits,
      });
    }
    if (tab === 'weekly') {
      return generateWeeklyPlan({
        startDateIso: targetDate || todayIso,
        dailyFocusHours,
        focusMinutes,
        breakMinutes,
        goalPrompt,
        tasks,
        subjects,
        goals,
        habits,
        events,
        routines,
      });
    }
    if (tab === 'routine') {
      return generateRoutinePlan({
        wakeTime,
        sleepTime,
        focusMinutes,
        breakMinutes,
        includeWorkout,
        activeMode: profile?.activeMode,
        primaryRole: profile?.primaryRole,
        todayIso,
        days: routineDays,
      });
    }
    return generateStudySchedulePlan({
      startDateIso: targetDate || todayIso,
      dailyStudyHours,
      sessionMinutes: focusMinutes,
      breakMinutes,
      goalPrompt,
      subjects,
      studySessions,
      events,
      routines,
    });
  };

  // Load saved draft or auto-generate on tab switch
  useEffect(() => {
    setSavedNotice(null);
    setPlans((prev) => {
      if (prev[activeTab]) return prev;
      const draft = loadDraft(user?.uid, activeTab);
      if (draft) {
        return { ...prev, [activeTab]: draft };
      }
      const fresh = buildPlan(activeTab);
      saveDraft(user?.uid, activeTab, fresh);
      return { ...prev, [activeTab]: fresh };
    });
    setPlanFingerprints((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: dataFingerprint }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, user?.uid]);

  const currentPlan = plans[activeTab] ?? null;
  const isStale =
    Boolean(currentPlan) &&
    Boolean(planFingerprints[activeTab]) &&
    planFingerprints[activeTab] !== dataFingerprint &&
    activeTab !== 'routine';

  const handleRegenerate = () => {
    const fresh = buildPlan(activeTab);
    setPlans((prev) => ({ ...prev, [activeTab]: fresh }));
    setPlanFingerprints((prev) => ({ ...prev, [activeTab]: dataFingerprint }));
    saveDraft(user?.uid, activeTab, fresh);
    setSavedNotice(null);
    showToast(`${TABS.find((t) => t.id === activeTab)?.label} regenerated from your current data.`, 'success');
  };

  const updateCurrentBlocks = (updater: (blocks: PlanBlock[]) => PlanBlock[]) => {
    if (!currentPlan) return;
    const nextBlocks = updater(currentPlan.blocks);
    const workMinutes = nextBlocks
      .filter((b) => !['break', 'buffer'].includes(b.kind))
      .reduce((s, b) => s + Math.max(0, b.durationMinutes), 0);
    const breakMins = nextBlocks
      .filter((b) => b.kind === 'break')
      .reduce((s, b) => s + Math.max(0, b.durationMinutes), 0);
    const nextPlan: GeneratedSchedulePlan = {
      ...currentPlan,
      blocks: nextBlocks,
      stats: {
        ...currentPlan.stats,
        workMinutes,
        breakMinutes: breakMins,
      },
    };
    setPlans((prev) => ({ ...prev, [activeTab]: nextPlan }));
    saveDraft(user?.uid, activeTab, nextPlan);
  };

  const handleUpdateBlock = (id: string, patch: Partial<PlanBlock>) => {
    updateCurrentBlocks((blocks) =>
      blocks.map((b) => {
        if (b.id !== id) return b;
        const merged = { ...b, ...patch };
        if (patch.startTime !== undefined || patch.endTime !== undefined) {
          const s = timeToMinutes(merged.startTime, 540);
          const e = timeToMinutes(merged.endTime, s + 30);
          merged.durationMinutes = Math.max(5, e - s);
        }
        return merged;
      })
    );
  };

  const handleDeleteBlock = (id: string) => {
    updateCurrentBlocks((blocks) => blocks.filter((b) => b.id !== id));
  };

  const handleAddBlock = () => {
    const newBlock: PlanBlock = {
      id: `custom-${Date.now()}`,
      title: 'New scheduled block',
      date: targetDate || todayIso,
      startTime: '15:00',
      endTime: '15:45',
      durationMinutes: 45,
      category: activeTab === 'study' ? 'Study' : 'Personal',
      target: activeTab === 'routine' ? 'routine' : activeTab === 'study' ? 'study_session' : 'event',
      priority: 'medium',
      kind: activeTab === 'study' ? 'study' : activeTab === 'routine' ? 'routine' : 'task',
      notes: 'Manually added block.',
      selected: true,
      days: activeTab === 'routine' ? routineDays : undefined,
      subjectId: activeTab === 'study' ? subjects[0]?.id || 'general' : undefined,
      subjectName: activeTab === 'study' ? subjects[0]?.name || 'General' : undefined,
    };
    updateCurrentBlocks((blocks) => [...blocks, newBlock]);
  };

  const handleToggleAll = (checked: boolean) => {
    updateCurrentBlocks((blocks) => blocks.map((b) => ({ ...b, selected: checked })));
  };

  const toggleRoutineDay = (dayId: number) => {
    setRoutineDays((prev) =>
      prev.includes(dayId)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayId)
          : prev
        : [...prev, dayId]
    );
  };

  const selectedBlocks = currentPlan?.blocks.filter((b) => b.selected) ?? [];

  const handleSaveSelected = async () => {
    if (!currentPlan || selectedBlocks.length === 0) {
      showToast('Select at least one block to save to Firestore.', 'info');
      return;
    }
    setSaving(true);
    setSavedNotice(null);
    let savedCount = 0;
    try {
      for (const b of selectedBlocks) {
        if (b.target === 'routine') {
          await addRoutine({
            title: b.title.slice(0, 140),
            category: b.category || 'Routine',
            startTime: b.startTime,
            endTime: b.endTime,
            days: b.days && b.days.length > 0 ? b.days : routineDays,
            completedDates: [],
            notes: b.notes || '',
          });
        } else if (b.target === 'study_session') {
          await addStudySession({
            subjectId: b.subjectId || 'general',
            subjectName: b.subjectName || b.category || 'Study',
            topic: b.title.slice(0, 160),
            date: b.date || todayIso,
            durationMinutes: Math.max(10, Math.min(480, b.durationMinutes || 45)),
            completed: false,
            notes: b.notes || '',
          });
        } else if (b.target === 'task') {
          await addTask({
            title: b.title.slice(0, 180),
            description: b.notes || '',
            priority: b.priority,
            category: b.category || 'Personal',
            dueDate: b.date || todayIso,
            dueTime: b.startTime,
            completed: false,
            source: 'manual',
          });
        } else {
          await addEvent({
            title: b.title.slice(0, 160),
            date: b.date || todayIso,
            startTime: b.startTime,
            endTime: b.endTime,
            category: b.category || 'Planned',
            description: b.notes || '',
          });
        }
        savedCount++;
      }
      setSavedNotice(`Saved ${savedCount} block(s) to your LifeOS Firestore database.`);
      showToast(`Saved ${savedCount} planned item(s) to Firestore.`, 'success');
      setPlanFingerprints((prev) => ({ ...prev, [activeTab]: dataFingerprint }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save some plan items.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openTaskCount = tasks.filter((t) => !t.completed).length;
  const remainingChaptersCount = subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => !c.completed).length,
    0
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-400">
            Deterministic Planning Engine
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-white">
            Schedule &amp; Routine Planner
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Builds conflict-free schedules locally from your {openTaskCount} open task(s),{' '}
            {events.length} event(s), {routines.length} routine(s), {goals.length} goal(s), and{' '}
            {remainingChaptersCount} pending chapter(s).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/12 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate Plan
          </button>
          <button
            type="button"
            disabled={saving || selectedBlocks.length === 0}
            onClick={() => void handleSaveSelected()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Selected ({selectedBlocks.length})
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-xs font-semibold transition ${
                active
                  ? 'border-cyan-400/50 bg-cyan-500/18 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
                  : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:border-white/[0.18] hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Controls Panel */}
      <section className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {activeTab !== 'routine' ? (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                {activeTab === 'daily' ? 'Target Date' : 'Start Date'}
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Wake Time</label>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          {activeTab === 'daily' && (
            <>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Available From</label>
                <input
                  type="time"
                  value={dayStart}
                  onChange={(e) => setDayStart(e.target.value)}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Available Until</label>
                <input
                  type="time"
                  value={dayEnd}
                  onChange={(e) => setDayEnd(e.target.value)}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
            </>
          )}

          {activeTab === 'weekly' && (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Daily Focus Budget (hrs)</label>
              <input
                type="number"
                min={1}
                max={8}
                step={0.5}
                value={dailyFocusHours}
                onChange={(e) => setDailyFocusHours(Number(e.target.value))}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          )}

          {activeTab === 'study' && (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Daily Study Budget (hrs)</label>
              <input
                type="number"
                min={0.5}
                max={8}
                step={0.5}
                value={dailyStudyHours}
                onChange={(e) => setDailyStudyHours(Number(e.target.value))}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          )}

          {activeTab === 'routine' && (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Sleep Time</label>
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Focus Block (min)
            </label>
            <input
              type="number"
              min={20}
              max={120}
              step={5}
              value={focusMinutes}
              onChange={(e) => setFocusMinutes(Number(e.target.value))}
              className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Break Length (min)
            </label>
            <input
              type="number"
              min={5}
              max={30}
              step={5}
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
              className="glass-input w-full rounded-xl px-3 py-2 text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        {activeTab === 'routine' ? (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-[var(--text-secondary)]">Apply days:</span>
              {WEEKDAYS.map((d) => {
                const on = routineDays.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleRoutineDay(d.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      on
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/[0.1] text-slate-400'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={includeWorkout}
                onChange={(e) => setIncludeWorkout(e.target.checked)}
                className="accent-cyan-400"
              />
              Include daily movement / workout block
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={goalPrompt}
              onChange={(e) => setGoalPrompt(e.target.value)}
              placeholder={
                activeTab === 'study'
                  ? 'Optional subject focus (e.g., Physics thermodynamics)'
                  : 'Optional priority focus or custom goal to include in this plan...'
              }
              className="glass-input flex-1 rounded-xl px-3.5 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleRegenerate}
              className="rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
            >
              Apply &amp; Build
            </button>
          </div>
        )}
      </section>

      {/* Change Detection Banner */}
      {isStale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-100">
          <span>Your tasks, events, routines, or syllabus changed since this plan was built.</span>
          <button
            type="button"
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/25 px-3 py-1.5 font-semibold text-cyan-100 hover:bg-cyan-500/35"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Update Plan
          </button>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <Check className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Plan Summary KPIs */}
      {currentPlan && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5 text-cyan-400" /> Focus Time
              </div>
              <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                {(currentPlan.stats.workMinutes / 60).toFixed(1)}h
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Coffee className="h-3.5 w-3.5 text-emerald-400" /> Breaks
              </div>
              <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                {currentPlan.stats.breakMinutes}m
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5 text-sky-400" /> Free Buffer
              </div>
              <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                {(currentPlan.stats.freeMinutes / 60).toFixed(1)}h
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <CheckSquare className="h-3.5 w-3.5 text-indigo-300" /> Blocks Ready
              </div>
              <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                {selectedBlocks.length}/{currentPlan.blocks.length}
              </p>
            </div>
          </section>

          {/* Conflicts Warning */}
          {currentPlan.conflictsDetected.length > 0 && (
            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-1.5 text-xs text-amber-100">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Existing Schedule Overlaps Detected</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {currentPlan.conflictsDetected.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Plan Blocks Editor */}
          <section className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">{currentPlan.title}</h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{currentPlan.summary}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleAll(selectedBlocks.length < currentPlan.blocks.length)}
                  className="rounded-lg border border-white/[0.12] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06]"
                >
                  {selectedBlocks.length < currentPlan.blocks.length ? 'Select All' : 'Deselect All'}
                </button>
                <button
                  type="button"
                  onClick={handleAddBlock}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Block
                </button>
              </div>
            </div>

            {currentPlan.notes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {currentPlan.notes.map((n, i) => (
                  <p key={i} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-300">
                    {n}
                  </p>
                ))}
              </div>
            )}

            {currentPlan.blocks.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                No blocks generated yet. Add tasks or subjects, or click Add Block to start planning.
              </div>
            ) : (
              <div className="space-y-2.5">
                {currentPlan.blocks.map((block) => {
                  const accentClass =
                    block.kind === 'break'
                      ? 'border-emerald-400/25 bg-emerald-500/[0.05]'
                      : block.kind === 'buffer'
                      ? 'border-slate-500/25 bg-slate-500/[0.05]'
                      : block.kind === 'study' || block.kind === 'review'
                      ? 'border-sky-400/25 bg-sky-500/[0.06]'
                      : block.kind === 'workout'
                      ? 'border-amber-400/25 bg-amber-500/[0.05]'
                      : 'border-cyan-400/20 bg-white/[0.02]';

                  return (
                    <div
                      key={block.id}
                      className={`rounded-xl border p-3.5 transition ${accentClass} ${
                        block.selected ? '' : 'opacity-70'
                      }`}
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateBlock(block.id, { selected: !block.selected })}
                            aria-label="Select block"
                            className="shrink-0 text-cyan-400 hover:text-cyan-200"
                          >
                            {block.selected ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-slate-500" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1 space-y-1">
                            <input
                              type="text"
                              value={block.title}
                              onChange={(e) => handleUpdateBlock(block.id, { title: e.target.value })}
                              className="w-full bg-transparent text-sm font-medium text-white focus:outline-none focus:ring-1 focus:ring-cyan-400/50 rounded px-1 -mx-1"
                            />
                            <input
                              type="text"
                              value={block.notes}
                              onChange={(e) => handleUpdateBlock(block.id, { notes: e.target.value })}
                              placeholder="Notes..."
                              className="w-full bg-transparent text-[11px] text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-cyan-400/40 rounded px-1 -mx-1"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {activeTab !== 'routine' && (
                            <input
                              type="date"
                              value={block.date}
                              onChange={(e) => handleUpdateBlock(block.id, { date: e.target.value })}
                              className="glass-input rounded-lg px-2 py-1 text-[11px] font-mono"
                            />
                          )}
                          <input
                            type="time"
                            value={block.startTime}
                            onChange={(e) => handleUpdateBlock(block.id, { startTime: e.target.value })}
                            className="glass-input rounded-lg px-2 py-1 text-[11px] font-mono"
                          />
                          <span className="text-[11px] text-slate-500">–</span>
                          <input
                            type="time"
                            value={block.endTime}
                            onChange={(e) => handleUpdateBlock(block.id, { endTime: e.target.value })}
                            className="glass-input rounded-lg px-2 py-1 text-[11px] font-mono"
                          />
                          <select
                            value={block.target}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, { target: e.target.value as PlanBlockTarget })
                            }
                            className="glass-input rounded-lg px-2 py-1 text-[11px]"
                            title="Save destination in Firestore"
                          >
                            <option value="event">Calendar Event</option>
                            <option value="task">Task</option>
                            <option value="routine">Routine</option>
                            <option value="study_session">Study Session</option>
                          </select>
                          <select
                            value={block.priority}
                            onChange={(e) =>
                              handleUpdateBlock(block.id, {
                                priority: e.target.value as PlanBlock['priority'],
                              })
                            }
                            className="glass-input rounded-lg px-2 py-1 text-[11px]"
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlock(block.id)}
                            aria-label="Remove block"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
