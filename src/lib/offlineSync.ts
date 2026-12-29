import type { NoteItem, TaskItem } from '../types/lifeos';

export interface OfflineQueuedChange {
  id: string;
  entity: 'task' | 'note';
  action: 'create' | 'update';
  targetId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

const CACHE_PREFIX = 'lifeos_offline_cache_v1';
const QUEUE_PREFIX = 'lifeos_offline_queue_v1';

const listeners = new Set<() => void>();
export function subscribeOfflineQueue(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function saveOfflineSnapshot(uid: string | undefined, tasks: TaskItem[], notes: NoteItem[]): void {
  if (!uid) return;
  try {
    window.localStorage.setItem(
      `${CACHE_PREFIX}_${uid}`,
      JSON.stringify({ savedAt: new Date().toISOString(), tasks, notes })
    );
  } catch {
    // Ignore storage quota
  }
}

export function readOfflineSnapshot(uid: string | undefined): {
  savedAt: string | null;
  tasks: TaskItem[];
  notes: NoteItem[];
} {
  if (!uid) return { savedAt: null, tasks: [], notes: [] };
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}_${uid}`);
    if (!raw) return { savedAt: null, tasks: [], notes: [] };
    const parsed = JSON.parse(raw) as { savedAt?: string; tasks?: TaskItem[]; notes?: NoteItem[] };
    return {
      savedAt: parsed.savedAt ?? null,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    };
  } catch {
    return { savedAt: null, tasks: [], notes: [] };
  }
}

export function getOfflineQueue(uid: string | undefined): OfflineQueuedChange[] {
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(`${QUEUE_PREFIX}_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedChange[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineChange(
  uid: string | undefined,
  change: Omit<OfflineQueuedChange, 'id' | 'createdAt'>
): void {
  if (!uid) return;
  try {
    const next: OfflineQueuedChange[] = [
      ...getOfflineQueue(uid),
      { ...change, id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date().toISOString() },
    ];
    window.localStorage.setItem(`${QUEUE_PREFIX}_${uid}`, JSON.stringify(next));
    listeners.forEach((fn) => fn());
  } catch {
    // Ignore
  }
}

export function clearOfflineQueue(uid: string | undefined): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(`${QUEUE_PREFIX}_${uid}`);
    listeners.forEach((fn) => fn());
  } catch {
    // Ignore
  }
}
