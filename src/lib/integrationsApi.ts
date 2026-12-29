import { auth } from './firebase';
import { getGoogleWorkspaceSession, type GoogleServiceId } from './googleWorkspaceAuth';

export type IntegrationStatusKind =
  | 'Not Connected'
  | 'Connecting'
  | 'Connected'
  | 'Expired'
  | 'Error'
  | 'Permission Required';

export type ThirdPartyProviderId = 'github' | 'slack' | 'discord';

export interface ThirdPartyStatus {
  provider: ThirdPartyProviderId;
  status: IntegrationStatusKind;
  serverConfigured: boolean;
  missingEnvVars: string[];
  accountLabel: string | null;
  connectedAt: string | null;
  lastSyncedAt: string | null;
  scopes: string[];
  lastError: string | null;
  botConfigured?: boolean;
  callbackUrl: string;
}

export interface IntegrationsOverviewResponse {
  callbackUrl: string;
  firebase: {
    status: IntegrationStatusKind;
    accountLabel: string;
    scopes: string[];
  };
  thirdParty: Record<ThirdPartyProviderId, ThirdPartyStatus>;
}

export class IntegrationApiError extends Error {
  readonly status: number;
  readonly errorCode: string;

  constructor(message: string, status: number, errorCode = 'REQUEST_FAILED') {
    super(message);
    this.name = 'IntegrationApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

async function buildHeaders(googleService?: GoogleServiceId): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new IntegrationApiError('Sign in to LifeOS to access integrations.', 401, 'AUTH_REQUIRED');
  const idToken = await user.getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (googleService) {
    const ws = getGoogleWorkspaceSession(googleService);
    if (ws.accessToken) {
      headers['X-Google-Access-Token'] = ws.accessToken;
    }
  }
  return headers;
}

async function apiJson<T>(url: string, init: RequestInit = {}, googleService?: GoogleServiceId): Promise<T> {
  const authHeaders = await buildHeaders(googleService);
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...authHeaders,
      ...(init.headers || {}),
    },
  });
  const raw = await res.text();
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html') || raw.trimStart().startsWith('<')) {
    if (res.status === 200) {
      throw new IntegrationApiError(
        `API endpoint ${url} returned HTML instead of JSON. Deploy the Express backend to enable /api/integrations/* routes.`,
        502,
        'NON_JSON_RESPONSE'
      );
    }
    throw new IntegrationApiError(
      `API endpoint ${url} returned an HTML error page (HTTP ${res.status}).`,
      res.status,
      'NON_JSON_RESPONSE'
    );
  }
  let data: Record<string, unknown> = {};
  if (raw.trim().length > 0) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new IntegrationApiError(
        `API endpoint ${url} returned invalid non-JSON output (HTTP ${res.status}).`,
        res.status,
        'INVALID_JSON'
      );
    }
  }
  if (!res.ok) {
    const msg = (data.error as string | undefined) || `Request failed (HTTP ${res.status})`;
    const code = (data.errorCode as string | undefined) || (res.status === 401 ? 'TOKEN_MISSING' : res.status === 403 ? 'PERMISSION_REQUIRED' : 'REQUEST_FAILED');
    throw new IntegrationApiError(msg, res.status, code);
  }
  return data as T;
}

export function fetchIntegrationsStatus() {
  return apiJson<IntegrationsOverviewResponse>('/api/integrations/status');
}

export interface GoogleVerifyResult {
  valid: boolean;
  status?: IntegrationStatusKind;
  email?: string;
  scopes: string[];
  expiresInSeconds?: number;
  services: {
    google_calendar: IntegrationStatusKind;
    gmail: IntegrationStatusKind;
    google_drive: IntegrationStatusKind;
  };
  capabilities?: {
    google_calendar: { canRead: boolean; canWrite: boolean };
    gmail: { canRead: boolean; canCompose: boolean };
    google_drive: { canRead: boolean; canWrite: boolean };
  };
  error?: string;
  lastSyncedAt?: string;
}

export async function verifyGoogleWorkspaceToken(service?: GoogleServiceId): Promise<GoogleVerifyResult> {
  const ws = getGoogleWorkspaceSession(service);
  if (!ws.accessToken) {
    return {
      valid: false,
      status: ws.expired ? 'Expired' : 'Not Connected',
      scopes: [],
      services: {
        google_calendar: ws.expired ? 'Expired' : 'Not Connected',
        gmail: ws.expired ? 'Expired' : 'Not Connected',
        google_drive: ws.expired ? 'Expired' : 'Not Connected',
      },
      error: ws.expired ? 'Google access token expired. Please reconnect.' : undefined,
    };
  }
  const authHeaders = await buildHeaders(service ?? 'gmail');
  authHeaders['X-Google-Access-Token'] = ws.accessToken;
  const res = await fetch('/api/integrations/google/verify', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<GoogleVerifyResult>;
  if (!res.ok || !data.valid) {
    const fallbackStatus: IntegrationStatusKind = res.status === 401 ? 'Expired' : 'Error';
    return {
      valid: false,
      status: (data.status as IntegrationStatusKind) || fallbackStatus,
      scopes: [],
      services: {
        google_calendar: (data.status as IntegrationStatusKind) || fallbackStatus,
        gmail: (data.status as IntegrationStatusKind) || fallbackStatus,
        google_drive: (data.status as IntegrationStatusKind) || fallbackStatus,
      },
      error: data.error || 'Google token verification failed.',
    };
  }
  return data as GoogleVerifyResult;
}

// --- Google Calendar ---
export function fetchCalendarEvents(q?: string) {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiJson<{
    events: Array<{
      id: string;
      title: string;
      description: string;
      location: string;
      start: string;
      end: string;
      htmlLink: string;
      attendeesCount: number;
    }>;
  }>(`/api/integrations/google/calendar/events${qs}`, {}, 'google_calendar');
}

export function checkCalendarFreeBusy(timeMin: string, timeMax: string) {
  return apiJson<{ available: boolean; busySlots: Array<{ start: string; end: string }> }>(
    '/api/integrations/google/calendar/availability',
    { method: 'POST', body: JSON.stringify({ timeMin, timeMax }) },
    'google_calendar'
  );
}

export function createGoogleCalendarEvent(input: {
  title: string;
  description?: string;
  location?: string;
  startDateTime: string;
  endDateTime: string;
  timeZone?: string;
}) {
  return apiJson<{ ok: boolean; event: { id: string; title: string; htmlLink: string } }>(
    '/api/integrations/google/calendar/events',
    { method: 'POST', body: JSON.stringify({ ...input, confirmed: true }) },
    'google_calendar'
  );
}

export function updateGoogleCalendarEvent(
  eventId: string,
  patch: { title?: string; description?: string; location?: string; startDateTime?: string; endDateTime?: string }
) {
  return apiJson<{ ok: boolean; event: { id: string; title: string; htmlLink: string } }>(
    `/api/integrations/google/calendar/events/${encodeURIComponent(eventId)}`,
    { method: 'PATCH', body: JSON.stringify({ ...patch, confirmed: true }) },
    'google_calendar'
  );
}

export function deleteGoogleCalendarEvent(eventId: string) {
  return apiJson<{ deleted: boolean }>(
    `/api/integrations/google/calendar/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
    'google_calendar'
  );
}

// --- Gmail ---
export function fetchGmailMessages(q?: string) {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiJson<{
    messages: Array<{
      id: string;
      threadId: string;
      from: string;
      subject: string;
      date: string;
      snippet: string;
      unread: boolean;
      labelIds: string[];
    }>;
  }>(`/api/integrations/google/gmail/messages${qs}`, {}, 'gmail');
}

export function createGmailDraftMessage(input: { to: string; subject: string; body: string }) {
  return apiJson<{ ok: boolean; draft: { id: string } }>(
    '/api/integrations/google/gmail/drafts',
    { method: 'POST', body: JSON.stringify(input) },
    'gmail'
  );
}

export function sendGmailApprovedMessage(input: { to: string; subject: string; body: string }) {
  return apiJson<{ ok: boolean; id: string; sent: boolean }>(
    '/api/integrations/google/gmail/send',
    { method: 'POST', body: JSON.stringify({ ...input, confirmed: true }) },
    'gmail'
  );
}

// --- Google Drive ---
export function fetchDriveFiles(q?: string) {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiJson<{
    files: Array<{
      id: string;
      name: string;
      mimeType: string;
      isFolder: boolean;
      modifiedTime: string;
      size: number | null;
      webViewLink: string;
    }>;
  }>(`/api/integrations/google/drive/files${qs}`, {}, 'google_drive');
}

export function createGoogleDriveFolder(name: string, parentId?: string) {
  return apiJson<{ ok: boolean; folder: { id: string; name: string; webViewLink?: string } }>(
    '/api/integrations/google/drive/folders',
    { method: 'POST', body: JSON.stringify({ name, parentId }) },
    'google_drive'
  );
}

export function uploadGoogleDriveTextFile(input: { name: string; content: string; mimeType?: string }) {
  return apiJson<{ ok: boolean; file: { id: string; name: string; webViewLink?: string } }>(
    '/api/integrations/google/drive/upload-text',
    { method: 'POST', body: JSON.stringify(input) },
    'google_drive'
  );
}

export function previewGoogleDriveFile(fileId: string, mimeType: string) {
  return apiJson<{ content: string; truncated: boolean }>(
    `/api/integrations/google/drive/files/${encodeURIComponent(fileId)}/preview?mimeType=${encodeURIComponent(mimeType)}`,
    {},
    'google_drive'
  );
}

// --- Third-Party OAuth ---
export function fetchThirdPartyOAuthUrl(provider: ThirdPartyProviderId) {
  return apiJson<{ url: string; provider: ThirdPartyProviderId; redirectUri: string }>(
    `/api/integrations/oauth/${provider}/url`
  );
}

export function disconnectThirdPartyProvider(provider: ThirdPartyProviderId) {
  return apiJson<{ ok: boolean }>(
    `/api/integrations/oauth/${provider}/disconnect`,
    { method: 'POST' }
  );
}

// --- GitHub ---
export function fetchGitHubRepos() {
  return apiJson<{
    repos: Array<{
      id: number;
      fullName: string;
      name: string;
      isPrivate: boolean;
      description: string;
      url: string;
      stars: number;
      openIssues: number;
      language: string;
      updatedAt: string;
    }>;
  }>('/api/integrations/github/repos');
}

export function fetchGitHubRepoDetails(repo: string) {
  return apiJson<{
    repo: string;
    issues: Array<{ id: number; number: number; title: string; author: string; url: string; updatedAt: string }>;
    pulls: Array<{ id: number; number: number; title: string; author: string; url: string; updatedAt: string }>;
    commits: Array<{ sha: string; message: string; author: string; date: string; url: string }>;
  }>(`/api/integrations/github/repo-details?repo=${encodeURIComponent(repo)}`);
}

export function createGitHubApprovedIssue(repo: string, title: string, body?: string) {
  return apiJson<{ ok: boolean; issue: { id: number; number: number; title: string; url: string } }>(
    '/api/integrations/github/issues',
    { method: 'POST', body: JSON.stringify({ repo, title, body, confirmed: true }) }
  );
}

// --- Slack ---
export function fetchSlackChannels() {
  return apiJson<{
    channels: Array<{ id: string; name: string; isPrivate: boolean; members: number }>;
  }>('/api/integrations/slack/channels');
}

export function fetchSlackHistory(channelId: string) {
  return apiJson<{
    messages: Array<{ ts: string; user: string; text: string }>;
  }>(`/api/integrations/slack/history?channel=${encodeURIComponent(channelId)}`);
}

export function postSlackApprovedMessage(channelId: string, text: string) {
  return apiJson<{ ok: boolean; ts: string }>(
    '/api/integrations/slack/messages',
    { method: 'POST', body: JSON.stringify({ channelId, text, confirmed: true }) }
  );
}

// --- Discord ---
export function fetchDiscordGuilds() {
  return apiJson<{
    guilds: Array<{ id: string; name: string; owner: boolean }>;
    botConfigured: boolean;
  }>('/api/integrations/discord/guilds');
}

export function fetchDiscordChannels(guildId: string) {
  return apiJson<{ channels: Array<{ id: string; name: string }> }>(
    `/api/integrations/discord/channels?guildId=${encodeURIComponent(guildId)}`
  );
}

export function fetchDiscordMessages(channelId: string) {
  return apiJson<{
    messages: Array<{ id: string; author: string; content: string; timestamp: string }>;
  }>(`/api/integrations/discord/messages?channelId=${encodeURIComponent(channelId)}`);
}

export function postDiscordApprovedMessage(channelId: string, content: string) {
  return apiJson<{ ok: boolean; id: string }>(
    '/api/integrations/discord/messages',
    { method: 'POST', body: JSON.stringify({ channelId, content, confirmed: true }) }
  );
}
