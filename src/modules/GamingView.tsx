import React, { useMemo, useState } from 'react';
import { Gamepad2, Monitor, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { getTodayIso } from '../lib/dates';

export const GamingView: React.FC = () => {
  const { gamingSessions, addRecord, deleteRecord, timezone, showToast } = useLifeOS();
  const todayIso = getTodayIso(timezone);
  const [game, setGame] = useState('');
  const [kind, setKind] = useState<'screen' | 'active_physical'>('screen');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [breakTaken, setBreakTaken] = useState(true);
  const [notes, setNotes] = useState('');

  const totals = useMemo(() => {
    const screen = gamingSessions.filter((s) => s.kind === 'screen').reduce((a, b) => a + b.durationMinutes, 0);
    const active = gamingSessions.filter((s) => s.kind === 'active_physical').reduce((a, b) => a + b.durationMinutes, 0);
    return { screen, active };
  }, [gamingSessions]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game.trim()) return;
    try {
      await addRecord('gamingSessions', {
        game: game.trim().slice(0, 140),
        kind,
        date: todayIso,
        durationMinutes: Math.max(1, Math.min(960, durationMinutes)),
        breakTaken,
        notes: notes.trim().slice(0, 1000),
      });
      setGame('');
      setNotes('');
      showToast('Session logged cleanly (no invented calorie estimates).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log session.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-semibold">Gaming & Screen-Time Mode</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Track screen gaming vs active physical play, take eye/stretch breaks, and set gradual balance goals.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 text-cyan-400">
            <Monitor className="h-4 w-4" />
            <span className="font-mono text-[11px] uppercase tracking-wider">Screen Gaming / Time</span>
          </div>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{totals.screen} min</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">20-20-20 tip: look 20 ft away every 20 minutes.</p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 text-emerald-400">
            <Gamepad2 className="h-4 w-4" />
            <span className="font-mono text-[11px] uppercase tracking-wider">Active / Outdoor Play</span>
          </div>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{totals.active} min</p>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Tracked as active minutes only—no fake calorie burn.</p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="glass-elevated rounded-2xl p-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            required
            value={game}
            onChange={(e) => setGame(e.target.value)}
            placeholder="Game or activity name"
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm sm:col-span-2"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'screen' | 'active_physical')}
            className="glass-input rounded-xl px-3 py-2.5 text-sm"
          >
            <option value="screen">Screen gaming</option>
            <option value="active_physical">Active physical play</option>
          </select>
          <input
            type="number"
            min={5}
            max={960}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="glass-input rounded-xl px-3 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={breakTaken}
              onChange={(e) => setBreakTaken(e.target.checked)}
              className="rounded"
            />
            Took hydration / stretch break
          </label>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Log Session
          </button>
        </div>
      </form>

      <div className="space-y-2.5">
        {gamingSessions.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
            No gaming or screen sessions logged yet.
          </div>
        ) : (
          [...gamingSessions]
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            .map((s) => (
              <div key={s.id} className="glass-panel flex items-center justify-between rounded-xl px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{s.game}</p>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {s.date} · {s.kind === 'screen' ? 'Screen' : 'Active Physical'} · {s.durationMinutes} min
                    {s.breakTaken ? ' · Break taken' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRecord('gamingSessions', s.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
        )}
      </div>
    </div>
  );
};
