import React, { useMemo, useState } from 'react';
import { Dumbbell, ExternalLink, Plus, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { buildFitnessPlanLocal } from '../lib/ruleBasedPlanner';
import { getTodayIso } from '../lib/dates';

const MODES = ['Gym', 'Home workout', 'Calisthenics', 'Equipment-based', 'Beginner general fitness', 'Mobility & recovery'];
const TARGETS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Full body'];

export const FitnessView: React.FC = () => {
  const {
    workouts,
    profile,
    isUnder18,
    addRecord,
    deleteRecord,
    awardCredits,
    timezone,
    showToast,
  } = useLifeOS();
  const todayIso = getTodayIso(timezone);

  const [mode, setMode] = useState(profile?.fitnessPreferences?.[0] || 'Beginner general fitness');
  const [selectedTargets, setSelectedTargets] = useState<string[]>(['Full body']);
  const [experience, setExperience] = useState('Beginner');
  const [duration, setDuration] = useState(35);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [plan, setPlan] = useState<{
    title: string;
    safetyNote: string;
    warmup: string[];
    exercises: Array<{
      name: string;
      setsReps: string;
      restSeconds: number;
      formCue: string;
      alternative: string;
      videoSearchQuery: string;
    }>;
    cooldown: string[];
    recoveryTip: string;
  } | null>(null);

  const [logTitle, setLogTitle] = useState('');
  const [logDuration, setLogDuration] = useState(30);
  const [logNotes, setLogNotes] = useState('');

  const weeklyMinutes = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    return workouts
      .filter((w) => w.date >= cutoffIso)
      .reduce((acc, w) => acc + w.durationMinutes, 0);
  }, [workouts]);

  const toggleTarget = (t: string) => {
    setSelectedTargets((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleGenerate = () => {
    setAiBusy(true);
    setAiError(null);
    try {
      const data = buildFitnessPlanLocal({
        mode,
        targetAreas: selectedTargets.length > 0 ? selectedTargets : ['Full body'],
        equipment: profile?.equipment ?? ['None / Bodyweight'],
        experience,
        durationMinutes: duration,
        isUnder18,
      });
      setPlan(data);
      showToast('Safe workout plan built locally.', 'success');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate workout plan.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleLogWorkout = async (titleOverride?: string, minsOverride?: number, notesOverride?: string) => {
    const finalTitle = (titleOverride ?? logTitle).trim();
    if (!finalTitle) return;
    try {
      await addRecord('workouts', {
        title: finalTitle.slice(0, 160),
        mode,
        date: todayIso,
        durationMinutes: Math.max(1, Math.min(480, minsOverride ?? logDuration)),
        targetAreas: selectedTargets,
        notes: (notesOverride ?? logNotes).trim().slice(0, 2000),
      });
      await awardCredits(20, `Logged workout: ${finalTitle}`, 'fitness');
      setLogTitle('');
      setLogNotes('');
      showToast('Workout logged (+20 credits). Remember to hydrate and rest!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log workout.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Fitness OS</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Safe, equipment-aware workouts, mobility, and recovery tracking.
          </p>
        </div>
        <div className="glass-panel rounded-2xl px-4 py-2 text-right">
          <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Last 7 Days</p>
          <p className="font-display text-lg font-semibold text-cyan-300 tabular-nums">
            {weeklyMinutes} min
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-100">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p>
          Safety first: Never push through sharp pain, dizziness, or injury—stop immediately and consult a qualified professional.
          {isUnder18 ? ' Youth fitness mode focuses on safe technique, bodyweight strength, and mobility.' : ''}
        </p>
      </div>

      {/* AI Workout Generator */}
      <div className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400" />
          <h2 className="font-display text-base font-semibold">Generate a Safe Workout Plan</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Activity Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Experience</label>
            <select
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {['Beginner', 'Intermediate', 'Consistent'].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Duration (min)</label>
            <input
              type="number"
              min={10}
              max={120}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">Target Focus</label>
          <div className="flex flex-wrap gap-1.5">
            {TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleTarget(t)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                  selectedTargets.includes(t)
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {aiError && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {aiError}
          </div>
        )}

        <button
          type="button"
          disabled={aiBusy}
          onClick={handleGenerate}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Sparkles className="h-3.5 w-3.5" /> {aiBusy ? 'Building safe plan...' : 'Generate Plan'}
        </button>

        {plan && (
          <div className="mt-4 space-y-4 rounded-2xl border border-cyan-400/20 bg-slate-950/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-cyan-200">{plan.title}</h3>
              <button
                type="button"
                onClick={() => void handleLogWorkout(plan.title, duration, plan.recoveryTip)}
                className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200"
              >
                Log Completed
              </button>
            </div>
            <p className="text-xs text-amber-200">{plan.safetyNote}</p>

            <div>
              <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-cyan-400">Warm-up</p>
              <ul className="list-disc pl-5 text-xs text-[var(--text-secondary)] space-y-0.5">
                {plan.warmup.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">Main Exercises</p>
              {plan.exercises.map((ex, i) => (
                <div key={i} className="rounded-xl border border-[var(--border-hairline)] bg-slate-900/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{ex.name}</p>
                    <span className="font-mono text-xs text-cyan-300 tabular-nums">
                      {ex.setsReps} · Rest {ex.restSeconds}s
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">Form: {ex.formCue}</p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--text-muted)]">Alternative: {ex.alternative}</span>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(ex.videoSearchQuery + ' proper form tutorial')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-cyan-300 hover:underline"
                    >
                      Form video guide <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-cyan-400">Cool-down & Recovery</p>
              <ul className="list-disc pl-5 text-xs text-[var(--text-secondary)] space-y-0.5">
                {plan.cooldown.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
              <p className="mt-2 text-xs text-emerald-200">{plan.recoveryTip}</p>
            </div>
          </div>
        )}
      </div>

      {/* Quick Workout Logger */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="mb-3 font-display text-base font-semibold">Log a Workout or Mobility Session</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            value={logTitle}
            onChange={(e) => setLogTitle(e.target.value)}
            placeholder="Session name (e.g. Evening walk)"
            className="glass-input rounded-xl px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="number"
            min={5}
            max={480}
            value={logDuration}
            onChange={(e) => setLogDuration(Number(e.target.value))}
            className="glass-input rounded-xl px-3 py-2 text-sm tabular-nums"
          />
          <button
            type="button"
            onClick={() => void handleLogWorkout()}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-4 py-2 text-xs font-semibold text-emerald-200"
          >
            <Plus className="h-3.5 w-3.5" /> Log Session
          </button>
        </div>
      </div>

      {/* Workout History */}
      {workouts.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <Dumbbell className="mx-auto mb-2 h-7 w-7 text-cyan-400/60" />
          <p className="text-sm font-medium">No workouts logged yet</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {[...workouts]
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            .map((w) => (
              <div key={w.id} className="glass-panel flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{w.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {w.date} · {w.mode} · {w.durationMinutes} min
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRecord('workouts', w.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
