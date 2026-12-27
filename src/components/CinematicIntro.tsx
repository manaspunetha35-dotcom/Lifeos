import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import {
  DEVELOPER_CREDITS,
  getStartupAudioEnabled,
  setStartupAudioEnabled,
} from '../config/developerCredits';

type IntroScene = 1 | 2 | 3 | 4 | 5;

const ABOUT_LINES = [
  'ONE SYSTEM. YOUR ENTIRE LIFE.',
  'PLAN YOUR DAYS.',
  'TRACK YOUR PROGRESS.',
  'BUILD BETTER ROUTINES.',
  'UNDERSTAND YOUR GROWTH.',
  'LIFEOS — YOUR PERSONAL OPERATING SYSTEM',
] as const;

const SCENE_LABELS = ['Awakening', 'Identity', 'Purpose', 'Credits', 'Ready'] as const;

interface CinematicIntroProps {
  onComplete: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hue: number;
}

function playBootChime(scene: IntroScene): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const freqMap: Record<IntroScene, number[]> = {
      1: [110, 165],
      2: [220, 330],
      3: [261.6],
      4: [293.7, 440],
      5: [329.6, 493.9, 659.3],
    };
    freqMap[scene].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.032, now + idx * 0.08 + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 1.2);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Gracefully ignore audio errors / autoplay blocks
  }
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ onComplete }) => {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const [scene, setScene] = useState<IntroScene>(prefersReducedMotion ? 5 : 1);
  const [aboutIdx, setAboutIdx] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(() => getStartupAudioEnabled());
  const [exiting, setExiting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<IntroScene>(scene);
  sceneRef.current = scene;

  const finishIntro = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onComplete(), prefersReducedMotion ? 80 : 520);
  }, [exiting, onComplete, prefersReducedMotion]);

  // Keyboard Escape skip support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishIntro]);

  // Play optional soft audio cues on scene change
  useEffect(() => {
    if (audioEnabled && !prefersReducedMotion) {
      playBootChime(scene);
    }
  }, [audioEnabled, prefersReducedMotion, scene]);

  // Auto-advance timeline across Scenes 1 → 5
  useEffect(() => {
    if (prefersReducedMotion || exiting) return;
    let timer: number;
    if (scene === 1) {
      timer = window.setTimeout(() => setScene(2), 2900);
    } else if (scene === 2) {
      timer = window.setTimeout(() => {
        setAboutIdx(0);
        setScene(3);
      }, 3600);
    } else if (scene === 3) {
      if (aboutIdx < ABOUT_LINES.length - 1) {
        timer = window.setTimeout(() => setAboutIdx((i) => i + 1), 1450);
      } else {
        timer = window.setTimeout(() => setScene(4), 1900);
      }
    } else if (scene === 4) {
      timer = window.setTimeout(() => setScene(5), 4000);
    } else {
      return;
    }
    return () => window.clearTimeout(timer);
  }, [aboutIdx, exiting, prefersReducedMotion, scene]);

  // Lightweight floating + converging particle canvas
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = width < 640 ? 34 : 58;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35 - 0.08,
      size: 1 + Math.random() * 1.9,
      alpha: 0.18 + Math.random() * 0.52,
      hue: Math.random() > 0.45 ? 190 : 210,
    }));

    const draw = () => {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      const currentScene = sceneRef.current;
      const cx = width / 2;
      const cy = height / 2;

      for (const p of particles) {
        if (currentScene === 2) {
          // Gentle particle convergence toward the LifeOS logo
          const dx = cx - p.x;
          const dy = cy - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist > 78) {
            p.vx += (dx / dist) * 0.032;
            p.vy += (dy / dist) * 0.032;
          } else {
            p.vx *= 0.92;
            p.vy *= 0.92;
          }
          p.vx *= 0.96;
          p.vy *= 0.96;
        } else {
          // Calm ambient drift
          if (Math.abs(p.vx) > 0.45) p.vx *= 0.98;
          if (Math.abs(p.vy) > 0.45) p.vy *= 0.98;
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 92%, 68%, ${currentScene === 1 ? p.alpha * 0.85 : p.alpha})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  const handleToggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    setStartupAudioEnabled(next);
    if (next && !prefersReducedMotion) {
      playBootChime(scene);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="LifeOS Startup Introduction"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#02050d] text-slate-100 transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient Background Layers */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ${
          scene === 1 ? 'opacity-65' : 'opacity-85'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 48%, rgba(14, 165, 233, 0.14), rgba(2, 5, 13, 0) 68%), radial-gradient(ellipse 50% 45% at 22% 18%, rgba(56, 189, 248, 0.08), transparent 60%)',
        }}
      />

      {/* Holographic Grid */}
      <div className="holo-grid pointer-events-none absolute inset-0 opacity-60" />

      {/* Subtle Ambient Light Rays */}
      <div className="animate-intro-ray pointer-events-none absolute -top-1/3 left-1/4 h-[140vh] w-[28vw] bg-gradient-to-b from-cyan-400/12 via-sky-500/5 to-transparent blur-3xl" />
      <div className="animate-intro-ray pointer-events-none absolute -top-1/3 right-1/4 h-[130vh] w-[22vw] bg-gradient-to-b from-blue-500/10 via-cyan-400/4 to-transparent blur-3xl" />

      {/* Subtle Digital Circuit Traces */}
      <svg
        viewBox="0 0 1200 700"
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-1000 ${
          scene === 1 || scene === 2 ? 'opacity-28' : 'opacity-10'
        }`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="#22d3ee" strokeWidth="1" fill="none" strokeOpacity="0.45">
          <path d="M0 140 H220 L260 180 H380" />
          <circle cx="380" cy="180" r="3" fill="#22d3ee" />
          <path d="M0 540 H190 L240 490 H340" />
          <circle cx="340" cy="490" r="3" fill="#38bdf8" />
          <path d="M1200 170 H960 L910 220 H820" />
          <circle cx="820" cy="220" r="3" fill="#22d3ee" />
          <path d="M1200 520 H980 L930 470 H835" />
          <circle cx="835" cy="470" r="3" fill="#38bdf8" />
        </g>
      </svg>

      {/* Canvas Floating / Converging Particles */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* Top Controls */}
      <div className="fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-5 py-5 sm:px-8">
        <button
          type="button"
          onClick={handleToggleAudio}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#050c1f]/65 px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-300 backdrop-blur-md transition hover:border-cyan-400/40 hover:text-cyan-200"
          aria-label={audioEnabled ? 'Mute startup audio' : 'Enable startup audio'}
        >
          {audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-cyan-300" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{audioEnabled ? 'Audio On' : 'Audio Off'}</span>
        </button>

        <button
          type="button"
          onClick={finishIntro}
          className="rounded-full border border-white/12 bg-[#050c1f]/65 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300 backdrop-blur-md transition hover:border-cyan-400/45 hover:text-white"
        >
          Skip Intro
        </button>
      </div>

      {/* Main Stage */}
      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center justify-center px-6 text-center">
        {/* SCENE 1 — SYSTEM AWAKENING */}
        {scene === 1 && (
          <div key="scene-1" className="animate-intro-fade-up flex flex-col items-center gap-5">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <div className="animate-intro-pulse absolute inset-0 rounded-full bg-cyan-400/20 blur-xl" />
              <div className="animate-intro-ring-cw absolute inset-0 rounded-full border border-cyan-400/35 border-t-cyan-300" />
              <div className="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.9)]" />
            </div>
            <p className="font-mono text-xs uppercase tracking-[0.34em] text-cyan-300/90">
              System Awakening
            </p>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-slate-500">
              Initializing Core Environment
            </p>
          </div>
        )}

        {/* SCENE 2 — LIFEOS LOGO REVEAL */}
        {scene === 2 && (
          <div key="scene-2" className="animate-intro-fade-up flex flex-col items-center">
            <div className="relative flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56">
              <div className="animate-intro-pulse absolute inset-6 rounded-full bg-cyan-400/22 blur-2xl" />
              <svg viewBox="0 0 220 220" className="animate-intro-ring-cw absolute inset-0 h-full w-full" aria-hidden="true">
                <circle
                  cx="110"
                  cy="110"
                  r="102"
                  fill="none"
                  stroke="rgba(34,211,238,0.28)"
                  strokeWidth="1"
                  strokeDasharray="18 14 4 14"
                />
              </svg>
              <svg viewBox="0 0 220 220" className="animate-intro-ring-ccw absolute inset-3 h-[calc(100%-24px)] w-[calc(100%-24px)]" aria-hidden="true">
                <circle
                  cx="110"
                  cy="110"
                  r="90"
                  fill="none"
                  stroke="rgba(56,189,248,0.42)"
                  strokeWidth="1.25"
                  strokeDasharray="64 38"
                />
              </svg>
              <img
                src="/icon.svg"
                alt="LifeOS"
                className="relative h-20 w-20 rounded-2xl border border-cyan-300/45 shadow-[0_0_45px_rgba(34,211,238,0.32)] sm:h-24 sm:w-24"
              />
            </div>

            <h1 className="mt-6 font-display text-5xl font-bold tracking-[0.18em] text-white sm:text-6xl">
              LIFEOS
            </h1>
            <p className="mt-3 font-mono text-xs uppercase tracking-[0.28em] text-cyan-300/90 sm:text-sm">
              Your Personal Operating System
            </p>
          </div>
        )}

        {/* SCENE 3 — ABOUT LIFEOS */}
        {scene === 3 && (
          <div key={`scene-3-${aboutIdx}`} className="animate-intro-fade-up flex flex-col items-center gap-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-cyan-400/75">
              0{aboutIdx + 1} / 0{ABOUT_LINES.length}
            </p>
            <h2
              className={`font-display font-semibold tracking-[0.08em] text-white ${
                aboutIdx === ABOUT_LINES.length - 1
                  ? 'text-2xl sm:text-4xl text-cyan-100'
                  : 'text-2xl sm:text-5xl'
              }`}
            >
              {ABOUT_LINES[aboutIdx]}
            </h2>
            <div className="mt-2 h-px w-24 bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />
          </div>
        )}

        {/* SCENE 4 — DEVELOPER CREDITS */}
        {scene === 4 && (
          <div key="scene-4" className="animate-intro-fade-up flex flex-col items-center gap-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.34em] text-slate-400">
              Created &amp; Engineered By
            </p>
            <div className="flex flex-col items-center gap-6">
              {DEVELOPER_CREDITS.map((credit) => (
                <div key={credit.id} className="flex flex-col items-center gap-2.5">
                  <div
                    className="flex flex-wrap justify-center font-display text-4xl font-semibold tracking-[0.2em] text-white sm:text-6xl"
                    style={{ textShadow: '0 0 28px rgba(34, 211, 238, 0.35)' }}
                    aria-label={credit.name}
                  >
                    {credit.name.split('').map((ch, idx) => (
                      <span
                        key={`${credit.id}-${idx}`}
                        className="animate-intro-letter inline-block"
                        style={{ animationDelay: `${idx * 70}ms` }}
                      >
                        {ch === ' ' ? '\u00A0' : ch}
                      </span>
                    ))}
                  </div>
                  <p className="font-mono text-xs uppercase tracking-[0.26em] text-cyan-300/90">
                    {credit.role}
                  </p>
                </div>
              ))}
            </div>
            <div className="h-px w-36 bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />
          </div>
        )}

        {/* SCENE 5 — ENTER LIFEOS */}
        {scene === 5 && (
          <div key="scene-5" className="animate-intro-fade-up flex flex-col items-center gap-6">
            <img
              src="/icon.svg"
              alt="LifeOS"
              className="h-16 w-16 rounded-2xl border border-cyan-300/40 shadow-[0_0_32px_rgba(34,211,238,0.28)]"
            />
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.34em] text-emerald-300/90">
                System Ready
              </p>
              <h2 className="font-display text-4xl font-semibold tracking-[0.12em] text-white sm:text-5xl">
                LIFEOS IS READY
              </h2>
              <p className="pt-1 font-mono text-xs tracking-[0.22em] text-slate-400">
                Your life. Organized. Understood. Optimized.
              </p>
            </div>
            <button
              type="button"
              onClick={finishIntro}
              className="group mt-3 inline-flex items-center gap-3 rounded-full border border-cyan-300/55 bg-gradient-to-r from-sky-500/25 via-cyan-400/20 to-indigo-500/25 px-9 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.26em] text-white shadow-[0_0_34px_rgba(34,211,238,0.28)] backdrop-blur-md transition hover:scale-[1.03] hover:border-cyan-200 hover:shadow-[0_0_46px_rgba(34,211,238,0.45)]"
            >
              Enter LifeOS
              <ArrowRight className="h-4 w-4 text-cyan-200 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Scene Progress Indicator (Interactive) */}
      <div className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5">
        {SCENE_LABELS.map((label, idx) => {
          const target = (idx + 1) as IntroScene;
          const active = scene === target;
          const passed = scene > target;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                setAboutIdx(0);
                setScene(target);
              }}
              aria-label={`Jump to ${label}`}
              className="group flex flex-col items-center gap-1.5 py-1"
            >
              <span
                className={`block h-[2px] rounded-full transition-all duration-300 ${
                  active
                    ? 'w-10 bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.85)]'
                    : passed
                    ? 'w-6 bg-cyan-400/50'
                    : 'w-6 bg-white/15 group-hover:bg-white/35'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
