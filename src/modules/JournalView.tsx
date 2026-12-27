import React, { useMemo, useState } from 'react';
import { BookOpen, Camera, Eye, EyeOff, Lock, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { compressImageFile } from '../lib/imageCompress';
import { getTodayIso } from '../lib/dates';

export const JournalView: React.FC = () => {
  const { journalEntries, addRecord, updateRecord, deleteRecord, awardCredits, timezone, showToast } =
    useLifeOS();
  const todayIso = getTodayIso(timezone);

  const [title, setTitle] = useState('');
  const [reflection, setReflection] = useState('');
  const [activities, setActivities] = useState('');
  const [achievements, setAchievements] = useState('');
  const [mood, setMood] = useState('Grounded');
  const [photoData, setPhotoData] = useState<string>('');
  const [photoPrivacy, setPhotoPrivacy] = useState<'private' | 'hidden'>('private');
  const [busy, setBusy] = useState(false);

  const sorted = useMemo(
    () => [...journalEntries].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [journalEntries]
  );

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      setPhotoData(compressed.dataUrl);
      showToast(`Photo compressed (${Math.round(compressed.sizeBytes / 1024)} KB) for private storage.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !reflection.trim()) return;
    setBusy(true);
    try {
      await addRecord('journalEntries', {
        date: todayIso,
        title: title.trim().slice(0, 180),
        reflection: reflection.trim().slice(0, 8000),
        activities: activities.trim().slice(0, 1500),
        achievements: achievements.trim().slice(0, 1500),
        mood,
        photoData: photoData || undefined,
        photoPrivacy,
      });
      await awardCredits(15, 'Logged daily journal reflection', 'journal');
      setTitle('');
      setReflection('');
      setActivities('');
      setAchievements('');
      setPhotoData('');
      showToast('Private journal entry saved (+15 credits).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save entry.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Daily Progress Journal</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Private reflections, achievements, and activity moments. No appearance scoring or comparisons.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
          <Lock className="h-3.5 w-3.5" /> Owner-isolated private log
        </div>
      </div>

      <form onSubmit={handleSave} className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title (e.g. Finished lab notes)"
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm sm:col-span-2"
          />
          <select
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm"
          >
            {['Grounded', 'Energized', 'Focused', 'Tired', 'Reflective', 'Grateful'].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <textarea
          required
          rows={3}
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="What happened today? What did you learn or appreciate?"
          className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={activities}
            onChange={(e) => setActivities(e.target.value)}
            placeholder="Activities done (optional)"
            className="glass-input rounded-xl px-3.5 py-2 text-sm"
          />
          <input
            value={achievements}
            onChange={(e) => setAchievements(e.target.value)}
            placeholder="Personal achievements or wins (optional)"
            className="glass-input rounded-xl px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-cyan-400/40 hover:text-[var(--text-primary)]">
              <Camera className="h-3.5 w-3.5 text-cyan-400" />
              {photoData ? 'Replace photo' : 'Attach optional activity photo'}
              <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            </label>
            {photoData && (
              <button
                type="button"
                onClick={() => setPhotoData('')}
                className="text-xs text-rose-300 hover:underline"
              >
                Remove photo
              </button>
            )}
            <select
              value={photoPrivacy}
              onChange={(e) => setPhotoPrivacy(e.target.value as 'private' | 'hidden')}
              className="glass-input rounded-xl px-2.5 py-1.5 text-xs"
            >
              <option value="private">Photo visible to me</option>
              <option value="hidden">Blur photo in list</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" /> {busy ? 'Saving...' : 'Save Entry'}
          </button>
        </div>

        {photoData && (
          <img
            src={photoData}
            alt="Journal preview"
            className={`h-32 w-48 rounded-xl border border-[var(--border-hairline)] object-cover ${
              photoPrivacy === 'hidden' ? 'blur-md' : ''
            }`}
          />
        )}
      </form>

      {sorted.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center">
          <BookOpen className="mx-auto mb-2 h-8 w-8 text-cyan-400/60" />
          <p className="text-sm font-medium">Your private journal is empty</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Record today&apos;s reflections, projects, or moments—your entries stay strictly private.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sorted.map((entry) => (
            <div key={entry.id} className="glass-panel rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-cyan-400 tabular-nums">
                    {entry.date} · {entry.mood || 'Reflective'}
                  </p>
                  <h3 className="font-display text-base font-semibold">{entry.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  {entry.photoData && (
                    <button
                      type="button"
                      title="Toggle blur privacy"
                      onClick={() =>
                        void updateRecord('journalEntries', entry.id, {
                          photoPrivacy: entry.photoPrivacy === 'hidden' ? 'private' : 'hidden',
                        })
                      }
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-slate-800/60 hover:text-cyan-300"
                    >
                      {entry.photoPrivacy === 'hidden' ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    title="Delete entry"
                    onClick={() => void deleteRecord('journalEntries', entry.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {entry.photoData && (
                <div className="relative">
                  <img
                    src={entry.photoData}
                    alt={entry.title}
                    className={`h-44 w-full rounded-xl object-cover border border-[var(--border-hairline)] ${
                      entry.photoPrivacy === 'hidden' ? 'blur-lg' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void updateRecord('journalEntries', entry.id, { photoData: '' })}
                    className="absolute bottom-2 right-2 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[10px] text-rose-200 hover:bg-rose-600/80"
                  >
                    Delete photo
                  </button>
                </div>
              )}

              <p className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                {entry.reflection}
              </p>

              {(entry.activities || entry.achievements) && (
                <div className="space-y-1 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                  {entry.activities && <p><span className="text-[var(--text-secondary)]">Activities:</span> {entry.activities}</p>}
                  {entry.achievements && <p><span className="text-emerald-300">Wins:</span> {entry.achievements}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
