const KEY_PREFIX = 'lifeos_app_lock_v1';

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string;
  salt: string;
  inactivityMinutes: number; // 0 = manual only, otherwise 1/5/15/30
}

function storageKey(uid: string): string {
  return `${KEY_PREFIX}_${uid}`;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}:lifeos-lock`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getAppLockConfig(uid: string | undefined): AppLockConfig | null {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (typeof parsed.pinHash !== 'string' || typeof parsed.salt !== 'string') return null;
    return {
      enabled: Boolean(parsed.enabled),
      pinHash: parsed.pinHash,
      salt: parsed.salt,
      inactivityMinutes:
        typeof parsed.inactivityMinutes === 'number' ? parsed.inactivityMinutes : 5,
    };
  } catch {
    return null;
  }
}

export async function enableAppLock(
  uid: string,
  pin: string,
  inactivityMinutes: number
): Promise<AppLockConfig> {
  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error('PIN must be 4 to 8 digits.');
  }
  const salt = randomSalt();
  const pinHash = await hashPin(pin, salt);
  const config: AppLockConfig = {
    enabled: true,
    pinHash,
    salt,
    inactivityMinutes,
  };
  window.localStorage.setItem(storageKey(uid), JSON.stringify(config));
  return config;
}

export function updateAppLockTimeout(uid: string, inactivityMinutes: number): AppLockConfig | null {
  const existing = getAppLockConfig(uid);
  if (!existing) return null;
  const next: AppLockConfig = { ...existing, inactivityMinutes };
  window.localStorage.setItem(storageKey(uid), JSON.stringify(next));
  return next;
}

export function disableAppLock(uid: string): void {
  window.localStorage.removeItem(storageKey(uid));
}

export async function verifyAppLockPin(uid: string, pin: string): Promise<boolean> {
  const config = getAppLockConfig(uid);
  if (!config || !config.enabled) return true;
  const attempt = await hashPin(pin, config.salt);
  // Constant-time-style comparison
  if (attempt.length !== config.pinHash.length) return false;
  let diff = 0;
  for (let i = 0; i < attempt.length; i++) {
    diff |= attempt.charCodeAt(i) ^ config.pinHash.charCodeAt(i);
  }
  return diff === 0;
}
