import React, { useState } from 'react';
import { Camera, Plus, Shield, Sparkles, Trash2, Utensils } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { compressImageFile } from '../lib/imageCompress';
import { runMealAnalyze } from '../shaurya/client/shauryaApi';
import { getTodayIso } from '../lib/dates';
import type { ImageAttachment } from '../types/lifeos';

export const NutritionView: React.FC = () => {
  const {
    mealLogs,
    profile,
    preferences,
    isUnder18,
    language,
    addRecord,
    deleteRecord,
    awardCredits,
    timezone,
    showToast,
  } = useLifeOS();
  const todayIso = getTodayIso(timezone);

  const [foodText, setFoodText] = useState('');
  const [mealType, setMealType] = useState('Lunch');
  const [photo, setPhoto] = useState<ImageAttachment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<{
    identifiedMeal: string;
    confidenceNote: string;
    likelyIngredients: string[];
    nutrientHighlights: string[];
    allergyWarnings: string[];
    balancedTips: string[];
    alternatives: { vegetarian: string; nonVegetarian: string };
    estimatedRangeNote?: string;
  } | null>(null);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const c = await compressImageFile(file, 800, 0.72);
      setPhoto({ mimeType: c.mimeType, data: c.base64, previewUrl: c.dataUrl, name: file.name });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    }
  };

  const handleAnalyze = async () => {
    if (!foodText.trim() && !photo) {
      setError('Describe your meal or upload a meal photo first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await runMealAnalyze({
        foodText,
        mealType,
        dietaryPrefs: profile?.dietaryPrefs,
        allergies: profile?.allergies,
        ageRange: profile?.ageRange,
        language,
        images: photo ? [photo] : undefined,
        prefs: preferences,
      });
      setAnalysis(res.data);
      setFoodText(res.data.identifiedMeal);
      showToast('Meal analyzed with educational guidance.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meal analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    const name = (analysis?.identifiedMeal || foodText).trim();
    if (!name) return;
    try {
      await addRecord('mealLogs', {
        name: name.slice(0, 180),
        mealType,
        date: todayIso,
        ingredients: analysis?.likelyIngredients?.slice(0, 30) ?? [],
        photoData: photo?.previewUrl,
        aiAnalysisText: analysis?.confidenceNote
          ? `${analysis.confidenceNote} Nutrients: ${analysis.nutrientHighlights.join(', ')}`
          : undefined,
      });
      await awardCredits(10, `Logged meal: ${name}`, 'nutrition');
      setFoodText('');
      setPhoto(null);
      setAnalysis(null);
      showToast('Meal logged (+10 credits).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save meal.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-semibold">Nutrition & Meal Assistant</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Upload a photo or describe a meal for general educational nutrient awareness and allergy checks.
        </p>
      </div>

      {isUnder18 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <p>
            Balanced growth mode active for under-18 users: calorie counting, restrictive diets, and
            weight-loss targets are intentionally disabled. Focus on nutritious food groups and steady energy.
          </p>
        </div>
      )}

      <div className="glass-elevated rounded-2xl p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={foodText}
            onChange={(e) => setFoodText(e.target.value)}
            placeholder="Meal name or correction (e.g. Dal, rice, salad)"
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm sm:col-span-2"
          />
          <select
            value={mealType}
            onChange={(e) => setMealType(e.target.value)}
            className="glass-input rounded-xl px-3.5 py-2.5 text-sm"
          >
            {['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Post-workout'].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-cyan-400/40">
            <Camera className="h-3.5 w-3.5 text-cyan-400" />
            {photo ? 'Change meal photo' : 'Upload meal photo (optional)'}
            <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={handleAnalyze}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" /> {busy ? 'Analyzing...' : 'Analyze with Intelligence'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200"
          >
            <Plus className="h-3.5 w-3.5" /> Save Meal Log
          </button>
        </div>

        {photo && (
          <img
            src={photo.previewUrl}
            alt="Meal preview"
            className="h-36 w-48 rounded-xl border border-[var(--border-hairline)] object-cover"
          />
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {analysis && (
          <div className="space-y-3 rounded-2xl border border-cyan-400/20 bg-slate-950/45 p-4 text-xs">
            <p className="font-display text-base font-semibold text-cyan-200">{analysis.identifiedMeal}</p>
            <p className="text-amber-200">{analysis.confidenceNote}</p>

            {analysis.allergyWarnings.length > 0 && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-200">
                Allergy alert: {analysis.allergyWarnings.join(', ')}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-cyan-400">Likely Ingredients</p>
                <p className="text-[var(--text-secondary)]">{analysis.likelyIngredients.join(', ') || '—'}</p>
              </div>
              <div>
                <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-cyan-400">Nutrient Highlights</p>
                <p className="text-[var(--text-secondary)]">{analysis.nutrientHighlights.join(', ') || '—'}</p>
              </div>
            </div>

            {!isUnder18 && analysis.estimatedRangeNote && (
              <p className="text-[var(--text-muted)]">Note: {analysis.estimatedRangeNote}</p>
            )}

            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-emerald-400">Balanced Tips</p>
              <ul className="list-disc pl-4 text-[var(--text-secondary)] space-y-0.5">
                {analysis.balancedTips.map((tip, i) => <li key={i}>{tip}</li>)}
              </ul>
            </div>

            <div className="grid gap-2 border-t border-[var(--border-hairline)] pt-2.5 sm:grid-cols-2">
              <p className="text-[var(--text-secondary)]"><strong className="text-emerald-300">Veg option:</strong> {analysis.alternatives.vegetarian}</p>
              <p className="text-[var(--text-secondary)]"><strong className="text-sky-300">Non-veg option:</strong> {analysis.alternatives.nonVegetarian}</p>
            </div>
          </div>
        )}
      </div>

      {mealLogs.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center">
          <Utensils className="mx-auto mb-2 h-7 w-7 text-cyan-400/60" />
          <p className="text-sm font-medium">No meals logged yet</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {[...mealLogs]
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            .map((m) => (
              <div key={m.id} className="glass-panel flex items-start gap-3 rounded-xl p-3.5">
                {m.photoData && (
                  <img src={m.photoData} alt={m.name} className="h-16 w-16 shrink-0 rounded-lg object-cover" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{m.name}</p>
                  <p className="text-[11px] text-cyan-400 tabular-nums">{m.mealType} · {m.date}</p>
                  {m.aiAnalysisText && <p className="mt-1 text-[11px] text-[var(--text-muted)] line-clamp-2">{m.aiAnalysisText}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRecord('mealLogs', m.id)}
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
