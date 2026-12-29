import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import {
  addFocusSessionRecord,
  clearFocusHistory,
  getFocusHistory,
  subscribeFocusHistory,
  type FocusSessionRecord,
} from '../lib/focusSessions';
import { getTodayIso } from '../lib/dates';

const PRESETS = [
  { label: 'Deep 50m', minutes: 50 },
  { label: 'Pomodoro 25m', minutes: 25 },
  { label: 'Sprint 15m', minutes: 15 },
];

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(792, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.82);
  } catch {
    // Ignore audio blocked errors
  }
}

export const FocusModeView: React.FC = () => {
  const { user, tasks, timezone, showToast } = useLifeOS();
  const uid = user?.uid;
  const todayIso = getTodayIso(timezone);

  const [durationMinutes, setDurationMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [label, setLabel] = useState('Deep Work Session');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [history, setHistory] = useState<FocusSessionRecord[]>(() => getFocusHistory(uid));
  const [confirmClear, setConfirmClear] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    setHistory(getFocusHistory(uid));
    return subscribeFocusHistory(() => setHistory(getFocusHistory(uid)));
  }, [uid]);

  useEffect(() => {
    if (!running) return;
    finishedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && secondsLeft === 0 && !finishedRef.current) {
      finishedRef.current = true;
      setRunning(false);
      playChime();
      const linkedTask = tasks.find((t) => t.id === linkedTaskId);
      addFocusSessionRecord(uid, {
        label: label.trim() || 'Focus Session',
        linkedTaskTitle: linkedTask?.title,
        durationMinutes,
        dateIso: todayIso,
      });
      showToast(`Focus session completed (${durationMinutes} min).`, 'success');
    }
  }, [durationMinutes, label, linkedTaskId, running, secondsLeft, showToast, tasks, todayIso, uid]);

  const applyPreset = (mins: number) => {
    setRunning(false);
    setDurationMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(durationMinutes * 60);
  };

  const logEarlyComplete = () => {
    const elapsedMinutes = Math.max(1, Math.round((durationMinutes * 60 - secondsLeft) / 60));
    setRunning(false);
    const linkedTask = tasks.find((t) => t.id === linkedTaskId);
    addFocusSessionRecord(uid, {
      label: label.trim() || 'Focus Session',
      linkedTaskTitle: linkedTask?.title,
      durationMinutes: elapsedMinutes,
      dateIso: todayIso,
    });
    setSecondsLeft(durationMinutes * 60);
    showToast(`Logged ${elapsedMinutes} min focus session.`, 'success');
  };

  const totalSeconds = durationMinutes * 60;
  const pct = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const todayMinutes = useMemo(
    () => history.filter((h) => h.dateIso === todayIso).reduce((sum, h) => sum + h.durationMinutes, 0),
    [history, todayIso]
  );

  const activeTasks = useMemo(() => tasks.filter((t) => !t.completed).slice(0, 25), [tasks]);

  const timerCard = (
    <div
      className={`glass-elevated rounded-3xl border border-cyan-400/20 p-6 sm:p-8 flex flex-col items-center text-center ${
        fullscreen ? 'w-full max-w-xl shadow-[0_0_90px_rgba(34,211,238,0.14)]' : ''
      }`}
    >
      <div className="flex w-full items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-400">
          <Target className="h-3.5 w-3.5" /> Focus Mode
        </span>
        <button
          onClick={() => setFullscreen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.06]"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {fullscreen ? 'Exit' : 'Distraction-Free'}
        </button>
      </div>

      <div className="mt-5 w-full max-w-sm space-y-2.5">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="What are you focusing on?"
          className="glass-input w-full rounded-xl px-3.5 py-2 text-center text-sm"
        />
        <select
          value={linkedTaskId}
          onChange={(e) => setLinkedTaskId(e.target.value)}
          className="glass-input w-full rounded-xl px-3 py-2 text-xs"
        >
          <option value="" className="bg-[#0d1326]">Optional: Link an open task</option>
          {activeTasks.map((t) => (
            <option key={t.id} value={t.id} className="bg-[#0d1326]">
              {t.title}
            </option>
          ))}
        </select>
      </div>

      {/* Timer Ring */}
      <div className="relative my-7 flex h-60 w-60 items-center justify-center">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 240 240">
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.14)"
            strokeWidth="10"
          />
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="var(--accent-cyan, #22d3ee)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-5xl font-semibold tracking-tight text-white tabular-nums">
            {mm}:{ss}
          </span>
          <span className="mt-1 font-mono text-[11px] uppercase tracking-widest text-slate-400">
            {running ? 'Focusing' : secondsLeft === 0 ? 'Complete' : 'Ready'}
          </span>
        </div>
      </div>

      {/* Presets + Custom */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.minutes}
            type="button"
            onClick={() => applyPreset(p.minutes)}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              durationMinutes === p.minutes
                ? 'border border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
                : 'border border-white/[0.08] text-slate-300 hover:bg-white/[0.05]'
            }`}
          >
            {p.label}
          </button>
        ))}
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] px-2.5 py-1 text-xs text-slate-300">
          <span>Custom</span>
          <input
            type="number"
            min={1}
            max={180}
            value={durationMinutes}
            onChange={(e) => {
              const v = Math.min(180, Math.max(1, Number(e.target.value) || 25));
              applyPreset(v);
            }}
            className="w-12 bg-transparent text-center font-mono text-cyan-200 focus:outline-none"
          />
          <span>m</span>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={() => {
            if (secondsLeft === 0) setSecondsLeft(durationMinutes * 60);
            setRunning((r) => !r);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? 'Pause' : secondsLeft === totalSeconds ? 'Start Focus' : 'Resume'}
        </button>
        <button
          onClick={resetTimer}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-4 py-2.5 text-sm text-slate-200 hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-4 w-4" /> Reset
        </button>
        {secondsLeft < totalSeconds && (
          <button
            onClick={logEarlyComplete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-2.5 text-sm text-emerald-200 hover:bg-emerald-500/20"
          >
            <CheckCircle2 className="h-4 w-4" /> Save & Finish
          </button>
        )}
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#030712]/98 p-4 backdrop-blur-2xl">
        {timerCard}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-white">Focus Mode</h2>
          <p className="text-xs text-slate-400">
            Distraction-free deep work timer with persistent session history.
          </p>
        </div>
        <div className="glass-panel inline-flex items-center gap-3 rounded-2xl px-4 py-2.5">
          <Clock className="h-4 w-4 text-cyan-400" />
          <div className="text-left">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Today</p>
            <p className="font-mono text-sm font-semibold text-cyan-200 tabular-nums">
              {todayMinutes} min
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">{timerCard}</div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Session History</h3>
              <p className="text-xs text-slate-400">{history.length} recorded sessions</p>
            </div>
            {history.length > 0 && !confirmClear && (
              <button
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    clearFocusHistory(uid);
                    setConfirmClear(false);
                    showToast('Focus history cleared.', 'info');
                  }}
                  className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-200"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {history.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Complete a focus timer to record your session here.
            </p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {history.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{s.label}</p>
                    <p className="truncate text-[11px] text-slate-400">
                      {s.linkedTaskTitle ? `${s.linkedTaskTitle} · ` : ''}
                      {new Date(s.completedAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-cyan-200 tabular-nums">
                    {s.durationMinutes}m
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
