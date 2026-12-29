export type RecycleItemKind = 'task' | 'note' | 'event' | 'habit' | 'goal' | 'journal';

export interface RecycleBinEntry {
  binId: string;
  originalId: string;
  kind: RecycleItemKind;
  title: string;
  deletedAt: string;
  payload: Record<string, unknown>;
}

const KEY_PREFIX = 'lifeos_recycle_bin_v1';
const MAX_ITEMS = 120;

const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeRecycleBin(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function key(uid: string): string {
  return `${KEY_PREFIX}_${uid}`;
}

export function getRecycleBinItems(uid: string | undefined): RecycleBinEntry[] {
  if (!uid) return [];
  try {
    const raw = window.localStorage.getItem(key(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecycleBinEntry[]) : [];
  } catch {
    return [];
  }
}

export function pushToRecycleBin(
  uid: string | undefined,
  entry: Omit<RecycleBinEntry, 'binId' | 'deletedAt'>
): void {
  if (!uid) return;
  try {
    const current = getRecycleBinItems(uid);
    const next: RecycleBinEntry[] = [
      {
        ...entry,
        binId: `${entry.kind}_${entry.originalId}_${Date.now()}`,
        deletedAt: new Date().toISOString(),
      },
      ...current,
    ].slice(0, MAX_ITEMS);
    window.localStorage.setItem(key(uid), JSON.stringify(next));
    emit();
  } catch {
    // Ignore storage quota errors
  }
}

export function removeFromRecycleBin(uid: string | undefined, binId: string): void {
  if (!uid) return;
  try {
    const next = getRecycleBinItems(uid).filter((i) => i.binId !== binId);
    window.localStorage.setItem(key(uid), JSON.stringify(next));
    emit();
  } catch {
    // Ignore
  }
}

export function emptyRecycleBin(uid: string | undefined): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(key(uid));
    emit();
  } catch {
    // Ignore
  }
}
