import React, { useMemo, useState } from 'react';
import { CheckCircle2, Droplets, Moon, Shield, Sun } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { getTodayIso } from '../lib/dates';

export const PersonalCareView: React.FC = () => {
  const { careLogs, addRecord, updateRecord, awardCredits, timezone, showToast } = useLifeOS();
  const todayIso = getTodayIso(timezone);

  const todayLog = useMemo(
    () => careLogs.find((c) => c.date === todayIso),
    [careLogs, todayIso]
  );

  const [sleepHours, setSleepHours] = useState(todayLog?.sleepHours ?? 7.5);
  const [sleepQuality, setSleepQuality] = useState(todayLog?.sleepQuality ?? 'Good');
  const [notes, setNotes] = useState(todayLog?.notes ?? '');

  const ensureUpdate = async (patch: Record<string, unknown>, creditReason?: string) => {
    try {
      if (!todayLog) {
        await addRecord('careLogs', {
          date: todayIso,
          morningRoutineDone: false,
          eveningRoutineDone: false,
          waterGlasses: 0,
          ...patch,
        });
      } else {
        await updateRecord('careLogs', todayLog.id, patch);
      }
      if (creditReason) await awardCredits(10, creditReason, 'wellness');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-semibold">Personal Care & Wellness OS</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Morning & evening routines, hydration, sleep consistency, and gentle self-care education.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <p>
          Educational wellness guidance only—not medical diagnosis or treatment. Avoid harsh DIY
          cosmetic experiments; consult a dermatologist or doctor for persistent skin, sleep, or pain concerns.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() =>
            void ensureUpdate(
              { morningRoutineDone: !todayLog?.morningRoutineDone },
              !todayLog?.morningRoutineDone ? 'Completed morning care routine' : undefined
            )
          }
          className={`glass-elevated flex flex-col items-start gap-3 rounded-2xl p-5 text-left transition ${
            todayLog?.morningRoutineDone ? 'border-amber-400/50 bg-amber-500/10' : ''
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Sun className="h-5 w-5 text-amber-300" />
            <CheckCircle2
              className={`h-5 w-5 ${todayLog?.morningRoutineDone ? 'text-emerald-400' : 'text-slate-600'}`}
            />
          </div>
          <div>
            <p className="font-display text-base font-semibold">Morning Care Routine</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Gentle cleanse, moisturize, SPF sun protection, brush & hydrate.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            void ensureUpdate(
              { eveningRoutineDone: !todayLog?.eveningRoutineDone },
              !todayLog?.eveningRoutineDone ? 'Completed evening care routine' : undefined
            )
          }
          className={`glass-elevated flex flex-col items-start gap-3 rounded-2xl p-5 text-left transition ${
            todayLog?.eveningRoutineDone ? 'border-indigo-400/50 bg-indigo-500/10' : ''
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Moon className="h-5 w-5 text-indigo-300" />
            <CheckCircle2
              className={`h-5 w-5 ${todayLog?.eveningRoutineDone ? 'text-emerald-400' : 'text-slate-600'}`}
            />
          </div>
          <div>
            <p className="font-display text-base font-semibold">Evening Wind-Down</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Wash face, oral care, dim screens 30 min before sleep.
            </p>
          </div>
        </button>

        <div className="glass-elevated rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <Droplets className="h-5 w-5 text-sky-400" />
            <span className="font-display text-2xl font-semibold tabular-nums text-sky-300">
              {todayLog?.waterGlasses ?? 0}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">Glasses of water logged today</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                void ensureUpdate({ waterGlasses: Math.max(0, (todayLog?.waterGlasses ?? 0) - 1) })
              }
              className="flex-1 rounded-lg border border-[var(--border-hairline)] py-1.5 text-xs"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() =>
                void ensureUpdate({ waterGlasses: Math.min(40, (todayLog?.waterGlasses ?? 0) + 1) })
              }
              className="flex-1 rounded-lg bg-sky-500/20 border border-sky-400/40 py-1.5 text-xs font-semibold text-sky-200"
            >
              +1 Glass
            </button>
          </div>
        </div>
      </div>

      {/* Sleep Log */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <h2 className="font-display text-base font-semibold">Sleep & Recovery Log ({todayIso})</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Hours slept</label>
            <input
              type="number"
              step={0.5}
              min={0}
              max={24}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Sleep Quality</label>
            <select
              value={sleepQuality}
              onChange={(e) => setSleepQuality(e.target.value)}
              className="glass-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {['Restful', 'Good', 'Okay', 'Interrupted'].map((q) => (
                <option key={q} value={q}>{q}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Recovery Note</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="glass-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            void ensureUpdate({ sleepHours, sleepQuality, notes }, 'Logged sleep recovery');
            showToast('Sleep log updated.', 'success');
          }}
          className="rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-2 text-xs font-semibold text-white"
        >
          Save Sleep Log
        </button>
      </div>
    </div>
  );
};
