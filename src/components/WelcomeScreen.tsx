import React, { useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { ArrowRight, Cpu, KeyRound, Mail, Phone, ShieldCheck } from 'lucide-react';
import heroBg from '../assets/images/lifeos_welcome_hero_1798379962387.jpg';
import { useLifeOS } from '../context/LifeOSContext';
import { FuturisticBackground } from './FuturisticBackground';

type AuthMode = 'signin' | 'signup' | 'phone' | 'reset';

export const WelcomeScreen: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, sendPhoneOtp, resetPassword, showToast } =
    useLifeOS();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else if (mode === 'signup') {
        if (!name.trim()) throw new Error('Please enter your name.');
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');
        await signUpWithEmail(email, password, name);
        showToast('Account created! Verify your email from your inbox when convenient.', 'success');
      } else if (mode === 'reset') {
        await resetPassword(email);
        setNotice('Password reset link sent if an account exists for that email.');
      } else if (mode === 'phone') {
        if (!confirmation) {
          if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
            throw new Error('Enter phone number in international E.164 format, e.g. +919876543210');
          }
          const result = await sendPhoneOtp(phone.trim(), 'lifeos-recaptcha-container');
          setConfirmation(result);
          setNotice('OTP dispatched! Enter the verification code sent to your phone.');
        } else {
          await confirmation.confirm(otp.trim());
          showToast('Mobile number verified. Welcome to LifeOS.', 'success');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError('This sign-in method is not enabled yet in Firebase Console Authentication > Sign-in method. Please use Google sign-in or enable it in your Firebase Console.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <img
        src={heroBg}
        alt=""
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-20"
      />
      <FuturisticBackground />

      <div id="lifeos-recaptcha-container" />

      <div className="relative z-10 mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-6 py-12 lg:grid-cols-12">
        {/* Left Brand & Developer Showcase */}
        <div className="flex flex-col items-start gap-6 lg:col-span-7">
          <div className="flex items-center gap-4">
            <img src="/icon.svg" alt="LifeOS" className="h-14 w-14 rounded-2xl border border-cyan-400/30 shadow-lg" />
            <div>
              <p className="font-mono text-xs tracking-[0.26em] text-cyan-400">
                LIFEOS INTELLIGENCE ENGINE
              </p>
              <h1 className="font-display text-5xl font-bold tracking-tight sm:text-6xl">
                LIFEOS
              </h1>
            </div>
          </div>

          <div className="space-y-3">
            <p className="font-display text-2xl font-medium leading-snug text-[var(--text-primary)] sm:text-3xl">
              Your Personal AI-Powered Life Operating System
            </p>
            <p className="font-mono text-sm tracking-wide text-cyan-300">
              Developed by Manas Punetha
            </p>
          </div>

          <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Your life. Organized. Understood. Optimized. Unified command center for tasks, study,
            routines, fitness, balanced nutrition, private journaling, personal finance, workspaces,
            and the built-in{' '}
            <span className="font-semibold text-[var(--text-primary)]">LifeOS Intelligence Engine</span>{' '}
            grounded strictly in your real records.
          </p>

          <div className="grid w-full max-w-xl grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            {[
              { icon: Cpu, title: 'Intelligence Engine', desc: 'Planning, analytics & PDF reports' },
              { icon: ShieldCheck, title: 'Private by Design', desc: 'Owner-isolated cloud storage' },
              { icon: KeyRound, title: 'Multi-Role OS', desc: 'Student, creator, work & wellness' },
            ].map((item) => (
              <div key={item.title} className="glass-panel rounded-2xl p-3.5">
                <item.icon className="mb-2 h-4 w-4 text-cyan-400" />
                <p className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="lg:col-span-5">
          <div className="glass-elevated rounded-3xl p-6 sm:p-7">
            <h2 className="font-display text-xl font-semibold">Enter Command Center</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Sign in with Google, Email, or Mobile OTP to sync your private LifeOS workspace.
            </p>

            {/* Primary Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.27c0-.85-.07-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.94H1.3v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.3 14.31a7.2 7.2 0 0 1 0-4.62v-3.1H1.3a12 12 0 0 0 0 10.82l4-3.1z" />
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.59l4 3.1c.94-2.84 3.58-4.94 6.7-4.94z" />
              </svg>
              Continue with Google
            </button>

            {/* Auth Method Tabs */}
            <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-slate-900/50 p-1 text-xs">
              {(
                [
                  { id: 'signin', label: 'Email' },
                  { id: 'signup', label: 'Sign Up' },
                  { id: 'phone', label: 'Mobile OTP' },
                ] as Array<{ id: AuthMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError(null);
                    setNotice(null);
                    setConfirmation(null);
                  }}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    mode === tab.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Display Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Mail className="h-3.5 w-3.5" /> Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {(mode === 'signin' || mode === 'signup') && (
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              {mode === 'phone' && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Phone className="h-3.5 w-3.5" /> Mobile Number (with country code)
                    </label>
                    <input
                      type="tel"
                      required
                      disabled={Boolean(confirmation)}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919876543210"
                      className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                  {confirmation && (
                    <div>
                      <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                        6-Digit Verification Code
                      </label>
                      <input
                        type="text"
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="123456"
                        className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest"
                      />
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'phone'
                  ? confirmation
                    ? 'Verify OTP'
                    : 'Send OTP Code'
                  : 'Send Reset Link'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="hover:text-cyan-300"
                >
                  Forgot password?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="hover:text-cyan-300"
                >
                  Back to sign in
                </button>
              )}
              <span>Version 3.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
