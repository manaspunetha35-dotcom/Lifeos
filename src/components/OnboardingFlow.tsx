import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Shield } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import {
  LIFEOS_ROLES,
  SUPPORTED_LANGUAGES,
  WORKSPACE_MODES,
  type WorkspaceMode,
} from '../types/lifeos';
import { FuturisticBackground } from './FuturisticBackground';

const AGE_RANGES = [
  { id: '13_15', label: '13–15 years' },
  { id: '16_17', label: '16–17 years' },
  { id: '18_24', label: '18–24 years' },
  { id: '25_34', label: '25–34 years' },
  { id: '35_49', label: '35–49 years' },
  { id: '50_plus', label: '50+ years' },
  { id: 'prefer_not', label: 'Prefer not to say' },
];

const EDUCATION_LEVELS = [
  'Class 9–10',
  'Class 11–12',
  'Competitive Exam Preparation',
  'Diploma / Certificate',
  'Undergraduate',
  'Postgraduate',
  'Completed Education',
  'Other',
];

const FITNESS_OPTS = ['Gym', 'Home workout', 'Calisthenics', 'Equipment-based', 'Beginner general', 'Mobility & recovery'];
const EQUIP_OPTS = ['None / Bodyweight', 'Dumbbells', 'Resistance bands', 'Pull-up bar', 'Yoga mat', 'Full gym'];

export const OnboardingFlow: React.FC = () => {
  const { user, saveProfile, savePreferences, showToast } = useLifeOS();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [language, setLanguage] = useState('English');
  const [ageRange, setAgeRange] = useState('18_24');
  const [educationLevel, setEducationLevel] = useState('Undergraduate');
  const [primaryRole, setPrimaryRole] = useState<string>('College Student');
  const [additionalRoles, setAdditionalRoles] = useState<string[]>([]);
  const [activeMode, setActiveMode] = useState<WorkspaceMode>('personal');
  const [workTimings, setWorkTimings] = useState('');
  const [studyRequirements, setStudyRequirements] = useState('');
  const [interests, setInterests] = useState('');
  const [fitnessPreferences, setFitnessPreferences] = useState<string[]>(['Beginner general']);
  const [equipment, setEquipment] = useState<string[]>(['None / Bodyweight']);
  const [dietaryPrefs, setDietaryPrefs] = useState('');
  const [allergies, setAllergies] = useState('');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [screenTimePattern, setScreenTimePattern] = useState('');
  const [distractors, setDistractors] = useState('');

  const isMinor = ageRange === '13_15' || ageRange === '16_17';

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const finish = async (skipOptional = false) => {
    setBusy(true);
    try {
      await saveProfile({
        displayName: displayName.trim() || user?.displayName || 'Friend',
        language,
        ageRange,
        educationLevel: skipOptional ? undefined : educationLevel,
        primaryRole,
        additionalRoles,
        activeMode,
        workTimings: skipOptional ? undefined : workTimings,
        studyRequirements: skipOptional ? undefined : studyRequirements,
        interests: skipOptional
          ? undefined
          : interests
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 15),
        fitnessPreferences: skipOptional ? undefined : fitnessPreferences,
        equipment: skipOptional ? undefined : equipment,
        dietaryPrefs: skipOptional ? undefined : dietaryPrefs,
        allergies: skipOptional ? undefined : allergies,
        sleepTime: skipOptional ? undefined : sleepTime,
        wakeTime: skipOptional ? undefined : wakeTime,
        screenTimePattern: skipOptional ? undefined : screenTimePattern,
        distractors: skipOptional ? undefined : distractors,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        theme: 'dark',
        notificationsEnabled: true,
        onboardingCompleted: true,
      });
      await savePreferences({
        primaryProvider: 'none',
        primaryModel: 'unavailable',
        backupProvider: 'none',
        personalityTone: 'balanced',
        humorLevel: 'subtle',
        addressStyle: displayName.trim() || user?.displayName || '',
        memoryEnabled: true,
        retentionDays: 180,
      });
      showToast('LifeOS personalized and ready.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save onboarding.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const steps = ['Identity & Language', 'Roles & Workspace', 'Schedule & Study', 'Wellness & Routine'];

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <FuturisticBackground />
      <div className="relative z-10 w-full max-w-2xl">
        <div className="glass-elevated rounded-3xl p-6 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/icon.svg" alt="LifeOS" className="h-10 w-10 rounded-xl border border-cyan-400/25" />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-400">
                  Step {step + 1} of {steps.length}
                </p>
                <h1 className="font-display text-2xl font-semibold">{steps[step]}</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => finish(true)}
              disabled={busy}
              className="text-xs text-[var(--text-muted)] hover:text-cyan-300"
            >
              Skip optional
            </button>
          </div>

          <div className="mb-6 grid grid-cols-4 gap-2">
            {steps.map((s, idx) => (
              <div
                key={s}
                className={`h-1 rounded-full transition-colors ${
                  idx <= step ? 'bg-cyan-400' : 'bg-slate-700/60'
                }`}
              />
            ))}
          </div>

          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Display Name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your preferred name inside LifeOS"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Preferred Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Age Range</label>
                  <select
                    value={ageRange}
                    onChange={(e) => setAgeRange(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    {AGE_RANGES.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isMinor && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Youth safety mode enabled automatically: LifeOS never collects height/weight,
                    appearance ratings, calorie counting, or weight-loss targets for under-18 users.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Education Qualification (optional)
                </label>
                <select
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {EDUCATION_LEVELS.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Primary Role</label>
                <select
                  value={primaryRole}
                  onChange={(e) => setPrimaryRole(e.target.value)}
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {LIFEOS_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs text-[var(--text-secondary)]">
                  Additional Roles (optional)
                </label>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {LIFEOS_ROLES.filter((r) => r !== primaryRole).map((role) => {
                    const active = additionalRoles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleItem(additionalRoles, setAdditionalRoles, role)}
                        className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                          active
                            ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs text-[var(--text-secondary)]">
                  Default Workspace Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {WORKSPACE_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMode(m.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        activeMode === m.id
                          ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  School, College, or Work Timings (optional)
                </label>
                <input
                  value={workTimings}
                  onChange={(e) => setWorkTimings(e.target.value)}
                  placeholder="e.g. 8:30 AM – 3:00 PM weekdays"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Study or Skill Requirements (optional)
                </label>
                <input
                  value={studyRequirements}
                  onChange={(e) => setStudyRequirements(e.target.value)}
                  placeholder="e.g. Physics, Math revision, TypeScript"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Interests & Hobbies (comma-separated, optional)
                </label>
                <input
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder="e.g. Coding, chess, music, photography"
                  className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Approximate Screen-Time Pattern
                  </label>
                  <input
                    value={screenTimePattern}
                    onChange={(e) => setScreenTimePattern(e.target.value)}
                    placeholder="e.g. 4 hrs/day"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Frequent Distractors
                  </label>
                  <input
                    value={distractors}
                    onChange={(e) => setDistractors(e.target.value)}
                    placeholder="e.g. Short videos, late gaming"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs text-[var(--text-secondary)]">
                  Physical Activity Preferences
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FITNESS_OPTS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleItem(fitnessPreferences, setFitnessPreferences, opt)}
                      className={`rounded-lg border px-2.5 py-1 text-xs ${
                        fitnessPreferences.includes(opt)
                          ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-2 block text-xs text-[var(--text-secondary)]">
                  Available Equipment
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EQUIP_OPTS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleItem(equipment, setEquipment, opt)}
                      className={`rounded-lg border px-2.5 py-1 text-xs ${
                        equipment.includes(opt)
                          ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Dietary Preference (optional)
                  </label>
                  <input
                    value={dietaryPrefs}
                    onChange={(e) => setDietaryPrefs(e.target.value)}
                    placeholder="e.g. Vegetarian, Eggetarian, Balanced"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    Food Allergies (optional)
                  </label>
                  <input
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. Peanuts, lactose, none"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Target Wake Time</label>
                  <input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => setWakeTime(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Target Sleep Time</label>
                  <input
                    type="time"
                    value={sleepTime}
                    onChange={(e) => setSleepTime(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                No body photographs or appearance assessments are required. You can edit any preference anytime in Settings.
              </p>
            </div>
          )}

          <div className="mt-7 flex items-center justify-between">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>

            {step < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-2 text-xs font-semibold text-white"
              >
                Continue <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => finish(false)}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" /> {busy ? 'Launching...' : 'Launch LifeOS'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
