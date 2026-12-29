import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export type GoogleServiceId = 'google_calendar' | 'gmail' | 'google_drive';

export const SERVICE_SCOPES: Record<GoogleServiceId, readonly string[]> = {
  google_calendar: [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.readonly',
  ],
  gmail: ['https://www.googleapis.com/auth/gmail.readonly'],
  google_drive: [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/drive.file',
  ],
};

// Approved scopes registered on the project OAuth client.
export const APPROVED_WORKSPACE_SERVICES: readonly GoogleServiceId[] = ['gmail', 'google_drive'];

export const WORKSPACE_SCOPES = [
  ...SERVICE_SCOPES.gmail,
  ...SERVICE_SCOPES.google_drive,
] as const;

interface ServiceTokenEntry {
  accessToken: string;
  expiresAt: number;
  email: string;
  /** Actual scopes verified from Google tokeninfo (never fabricated). */
  verifiedScopes: string[];
  verified: boolean;
}

// Strict in-memory cache ONLY — never stored in localStorage or sessionStorage.
const serviceTokens: Partial<Record<GoogleServiceId, ServiceTokenEntry>> = {};
let lastKnownEmail: string | null = null;

const listeners = new Set<() => void>();
function emitChange() {
  listeners.forEach((cb) => cb());
}

export function subscribeWorkspaceToken(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearAllGoogleWorkspaceTokens();
  }
});

function isExpired(entry: ServiceTokenEntry | undefined): boolean {
  return Boolean(entry && entry.expiresAt <= Date.now());
}

/**
 * Returns the in-memory session for a specific Google service (or the best available
 * approved token when no specific service is requested).
 */
export function getGoogleWorkspaceSession(service?: GoogleServiceId): {
  accessToken: string | null;
  expiresAt: number | null;
  email: string | null;
  scopes: string[];
  expired: boolean;
  verified: boolean;
} {
  if (service) {
    const entry = serviceTokens[service];
    if (!entry) {
      return {
        accessToken: null,
        expiresAt: null,
        email: null,
        scopes: [],
        expired: false,
        verified: false,
      };
    }
    const expired = isExpired(entry);
    return {
      accessToken: expired ? null : entry.accessToken,
      expiresAt: entry.expiresAt,
      email: entry.email || lastKnownEmail,
      scopes: entry.verifiedScopes,
      expired,
      verified: entry.verified,
    };
  }

  // Fallback: pick any live token with verified scopes (for context bridge)
  for (const svc of ['gmail', 'google_drive', 'google_calendar'] as GoogleServiceId[]) {
    const entry = serviceTokens[svc];
    if (entry && !isExpired(entry)) {
      return {
        accessToken: entry.accessToken,
        expiresAt: entry.expiresAt,
        email: entry.email || lastKnownEmail,
        scopes: entry.verifiedScopes,
        expired: false,
        verified: entry.verified,
      };
    }
  }
  const anyExpired = Object.values(serviceTokens).some((e) => isExpired(e));
  return {
    accessToken: null,
    expiresAt: null,
    email: lastKnownEmail,
    scopes: [],
    expired: anyExpired,
    verified: false,
  };
}

export function setVerifiedGoogleServiceInfo(
  service: GoogleServiceId,
  info: { email?: string; scopes: string[]; expiresInSeconds?: number }
) {
  const existing = serviceTokens[service];
  if (!existing) return;
  existing.verified = true;
  existing.verifiedScopes = info.scopes;
  if (info.email) {
    existing.email = info.email;
    lastKnownEmail = info.email;
  }
  if (typeof info.expiresInSeconds === 'number' && info.expiresInSeconds > 0) {
    existing.expiresAt = Date.now() + Math.max(info.expiresInSeconds - 60, 30) * 1000;
  }
  emitChange();
}

export function clearGoogleServiceToken(service: GoogleServiceId) {
  if (serviceTokens[service]) {
    delete serviceTokens[service];
    emitChange();
  }
}

export function clearAllGoogleWorkspaceTokens() {
  let changed = false;
  for (const key of Object.keys(serviceTokens) as GoogleServiceId[]) {
    delete serviceTokens[key];
    changed = true;
  }
  if (lastKnownEmail !== null) {
    lastKnownEmail = null;
    changed = true;
  }
  if (changed) emitChange();
}

export const clearGoogleWorkspaceToken = clearAllGoogleWorkspaceTokens;

function buildProviderForScopes(scopes: readonly string[]): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of scopes) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

/**
 * Initiates client-side Google OAuth popup requesting ONLY the minimum scopes
 * required for the chosen service. Token stays strictly in memory.
 */
export async function connectGoogleServicePopup(service: GoogleServiceId): Promise<{
  accessToken: string;
  email: string;
  requestedScopes: readonly string[];
}> {
  const requestedScopes = SERVICE_SCOPES[service];
  const provider = buildProviderForScopes(requestedScopes);
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google did not return an access token. Please allow popups and try again.');
  }
  const email = result.user.email || '';
  lastKnownEmail = email;
  serviceTokens[service] = {
    accessToken: credential.accessToken,
    expiresAt: Date.now() + 55 * 60 * 1000,
    email,
    verifiedScopes: [], // Populated only after real server tokeninfo verification
    verified: false,
  };
  emitChange();
  return {
    accessToken: credential.accessToken,
    email,
    requestedScopes,
  };
}

/**
 * Connects all approved Google Workspace services (Gmail & Google Drive) in one popup.
 * Never fabricates scopes — actual granted scopes are verified against Google tokeninfo.
 */
export async function connectGoogleWorkspacePopup(): Promise<{
  accessToken: string;
  email: string;
  requestedScopes: readonly string[];
}> {
  const provider = buildProviderForScopes(WORKSPACE_SCOPES);
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google did not return an access token. Please allow popups and try again.');
  }
  const email = result.user.email || '';
  lastKnownEmail = email;
  const expiresAt = Date.now() + 55 * 60 * 1000;
  for (const svc of APPROVED_WORKSPACE_SERVICES) {
    serviceTokens[svc] = {
      accessToken: credential.accessToken,
      expiresAt,
      email,
      verifiedScopes: [],
      verified: false,
    };
  }
  emitChange();
  return {
    accessToken: credential.accessToken,
    email,
    requestedScopes: WORKSPACE_SCOPES,
  };
}
