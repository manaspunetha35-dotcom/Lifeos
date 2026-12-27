// Exact volumetric boundaries matching firebase-blueprint.json
export const LIMITS = {
  DISPLAY_NAME: 100,
  EMAIL: 180,
  TIMEZONE: 64,
  TASK_TITLE: 180,
  TASK_DESC: 2000,
  CATEGORY: 60,
  ROUTINE_TITLE: 160,
  ROUTINE_NOTES: 1000,
  HABIT_TITLE: 140,
  GOAL_TITLE: 180,
  GOAL_DESC: 2000,
  GOAL_MILESTONES: 30,
  SUBJECT_NAME: 120,
  SUBJECT_CHAPTERS: 60,
  NOTE_TITLE: 200,
  NOTE_CONTENT: 20000,
  NOTE_FOLDER: 80,
  NOTE_TAGS: 12,
  EVENT_TITLE: 180,
  EVENT_DESC: 2000,
  MEMORY_CONTENT: 1500,
  DATES_LIST: 365,
  SUMMARY: 4000,
} as const;

export function clampStr(val: string | undefined | null, max: number): string {
  if (!val) return '';
  return val.trim().slice(0, max);
}

export function clampId(val: string | undefined | null): string {
  if (!val) return '';
  return val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function clampTags(tags: string[]): string[] {
  return tags
    .map((t) => t.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, LIMITS.NOTE_TAGS);
}

export function computeStreak(completedDates: string[], todayIso: string): number {
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  const [y, m, d] = todayIso.split('-').map(Number);
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10);
    if (set.has(dt)) {
      streak += 1;
    } else if (i === 0) {
      // Allow streak to continue if today isn't logged yet
      continue;
    } else {
      break;
    }
  }
  return streak;
}
