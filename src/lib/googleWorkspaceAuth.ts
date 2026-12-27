import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/drive',
] as const;

export const workspaceProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  workspaceProvider.addScope(scope);
}
workspaceProvider.setCustomParameters({ prompt: 'consent select_account' });

// Strict in-memory cache ONLY — never stored in localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt: number | null = null;
let cachedEmail: string | null = null;
let cachedScopes: string[] = [];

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
    clearGoogleWorkspaceToken();
  }
});

export function getGoogleWorkspaceSession(): {
  accessToken: string | null;
  expiresAt: number | null;
  email: string | null;
  scopes: string[];
  expired: boolean;
} {
  const expired = Boolean(cachedTokenExpiresAt && cachedTokenExpiresAt <= Date.now());
  return {
    accessToken: expired ? null : cachedAccessToken,
    expiresAt: cachedTokenExpiresAt,
    email: cachedEmail,
    scopes: cachedScopes,
    expired,
  };
}

export function clearGoogleWorkspaceToken() {
  cachedAccessToken = null;
  cachedTokenExpiresAt = null;
  cachedEmail = null;
  cachedScopes = [];
  emitChange();
}

export async function connectGoogleWorkspacePopup(): Promise<{
  accessToken: string;
  email: string;
  scopes: string[];
}> {
  const result = await signInWithPopup(auth, workspaceProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google did not return an access token. Please allow popups and try again.');
  }
  cachedAccessToken = credential.accessToken;
  cachedEmail = result.user.email || '';
  cachedTokenExpiresAt = Date.now() + 55 * 60 * 1000;
  cachedScopes = [...WORKSPACE_SCOPES];
  emitChange();
  return {
    accessToken: cachedAccessToken,
    email: cachedEmail,
    scopes: cachedScopes,
  };
}
