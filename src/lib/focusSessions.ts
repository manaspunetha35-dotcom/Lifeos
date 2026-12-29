export interface FocusSessionRecord {
  id: string;
  label: string;
  linkedTaskTitle?: string;
  durationMinutes: number;
  completedAt: string;
  dateIso: string;
}

const KEY_PREFIX = 'lifeos_focus_history_v1';

const listeners = new Set<() => void>();
export function subscribeFocusHistory(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function key(uid: string): string {
  return `${KEY_PREFIX}_${uid}`;
}

export function getFocusHistory(uid: string | undefined): FocusSessionRecord[] {
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(key(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FocusSessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function addFocusSessionRecord(
  uid: string | undefined,
  record: Omit<FocusSessionRecord, 'id' | 'completedAt'>
): void {
  if (!uid) return;
  try {
    const next: FocusSessionRecord[] = [
      {
        ...record,
        id: `focus_${Date.now()}`,
        completedAt: new Date().toISOString(),
      },
      ...getFocusHistory(uid),
    ].slice(0, 150);
    window.localStorage.setItem(key(uid), JSON.stringify(next));
    listeners.forEach((fn) => fn());
  } catch {
    // Ignore storage errors
  }
}

export function clearFocusHistory(uid: string | undefined): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(key(uid));
    listeners.forEach((fn) => fn());
  } catch {
    // Ignore
  }
}
