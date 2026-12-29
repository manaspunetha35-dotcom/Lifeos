import React, { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, Delete } from 'lucide-react';
import { getAppLockConfig, verifyAppLockPin } from '../lib/appLock';

interface AppLockGateProps {
  uid: string | undefined;
  displayName?: string;
  forceLocked: boolean;
  onUnlock: () => void;
  onAutoLock: () => void;
}

export const AppLockGate: React.FC<AppLockGateProps> = ({
  uid,
  displayName,
  forceLocked,
  onUnlock,
  onAutoLock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!uid || forceLocked) return;
    const config = getAppLockConfig(uid);
    if (!config || !config.enabled || config.inactivityMinutes <= 0) return;

    const ms = config.inactivityMinutes * 60_000;
    const resetTimer = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        onAutoLock();
      }, ms);
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [forceLocked, onAutoLock, uid]);

  useEffect(() => {
    if (!forceLocked) {
      setPin('');
      setError(null);
    }
  }, [forceLocked]);

  if (!forceLocked || !uid) return null;

  const config = getAppLockConfig(uid);
  if (!config || !config.enabled) return null;

  const handleSubmit = async (candidate: string) => {
    if (candidate.length < 4 || checking) return;
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAppLockPin(uid, candidate);
      if (ok) {
        setPin('');
        onUnlock();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } catch {
      setError('Unable to verify PIN right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 8) return;
    setError(null);
    setPin((prev) => `${prev}${d}`);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#030712]/96 p-4 backdrop-blur-2xl">
      <div className="glass-elevated w-full max-w-sm rounded-3xl border border-cyan-400/25 p-7 text-center shadow-[0_0_60px_rgba(34,211,238,0.12)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/12">
          <Lock className="h-7 w-7 text-cyan-300" />
        </div>
        <h2 className="mt-4 font-display text-xl font-semibold text-white">LifeOS Locked</h2>
        <p className="mt-1 text-xs text-slate-400">
          Enter your security PIN to unlock{displayName ? ` ${displayName}'s workspace` : ''}.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit(pin);
          }}
          className="mt-5 space-y-4"
        >
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={8}
            autoFocus
            value={pin}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
              setError(null);
              setPin(digits);
            }}
            placeholder="••••"
            aria-label="Security PIN"
            className="glass-input w-full rounded-2xl py-3 text-center font-mono text-2xl tracking-[0.55em] text-cyan-200 placeholder:text-slate-600"
          />

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 font-mono text-lg text-slate-100 transition hover:border-cyan-400/35 hover:bg-cyan-500/10"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 text-xs font-medium text-slate-400 transition hover:bg-white/[0.08]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 font-mono text-lg text-slate-100 transition hover:border-cyan-400/35 hover:bg-cyan-500/10"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              aria-label="Backspace"
              className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 text-slate-300 transition hover:bg-white/[0.08]"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={pin.length < 4 || checking}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-4 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-45"
          >
            <ShieldCheck className="h-4 w-4" />
            {checking ? 'Verifying...' : 'Unlock Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
};
