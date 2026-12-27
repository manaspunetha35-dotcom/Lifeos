import { auth } from './firebase';
import { getGoogleWorkspaceSession } from './googleWorkspaceAuth';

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

async function buildHeaders(includeGoogleToken = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to LifeOS to access integrations.');
  const idToken = await user.getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
  if (includeGoogleToken) {
    const ws = getGoogleWorkspaceSession();
    if (ws.accessToken) {
      headers['X-Google-Access-Token'] = ws.accessToken;
    }
  }
  return headers;
}

async function apiJson<T>(url: string, init: RequestInit = {}, includeGoogle = false): Promise<T> {
  const authHeaders = await buildHeaders(includeGoogle);
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...authHeaders,
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (HTTP ${res.status})`);
  }
  return data as T;
}

export function fetchIntegrationsStatus() {
  return apiJson<IntegrationsOverviewResponse>('/api/integrations/status');
}

export function verifyGoogleWorkspaceToken() {
  return apiJson<{
    valid: boolean;
    email?: string;
    scopes: string[];
    expiresInSeconds?: number;
    services: {
      google_calendar: IntegrationStatusKind;
      gmail: IntegrationStatusKind;
      google_drive: IntegrationStatusKind;
    };
    lastSyncedAt: string;
  }>('/api/integrations/google/verify', { method: 'POST' }, true);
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
  }>(`/api/integrations/google/calendar/events${qs}`, {}, true);
}

export function checkCalendarFreeBusy(timeMin: string, timeMax: string) {
  return apiJson<{ available: boolean; busySlots: Array<{ start: string; end: string }> }>(
    '/api/integrations/google/calendar/availability',
    { method: 'POST', body: JSON.stringify({ timeMin, timeMax }) },
    true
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
    true
  );
}

export function updateGoogleCalendarEvent(
  eventId: string,
  patch: { title?: string; description?: string; location?: string; startDateTime?: string; endDateTime?: string }
) {
  return apiJson<{ ok: boolean; event: { id: string; title: string; htmlLink: string } }>(
    `/api/integrations/google/calendar/events/${encodeURIComponent(eventId)}`,
    { method: 'PATCH', body: JSON.stringify({ ...patch, confirmed: true }) },
    true
  );
}

export function deleteGoogleCalendarEvent(eventId: string) {
  return apiJson<{ deleted: boolean }>(
    `/api/integrations/google/calendar/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
    true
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
  }>(`/api/integrations/google/gmail/messages${qs}`, {}, true);
}

export function createGmailDraftMessage(input: { to: string; subject: string; body: string }) {
  return apiJson<{ ok: boolean; draft: { id: string } }>(
    '/api/integrations/google/gmail/drafts',
    { method: 'POST', body: JSON.stringify(input) },
    true
  );
}

export function sendGmailApprovedMessage(input: { to: string; subject: string; body: string }) {
  return apiJson<{ ok: boolean; id: string; sent: boolean }>(
    '/api/integrations/google/gmail/send',
    { method: 'POST', body: JSON.stringify({ ...input, confirmed: true }) },
    true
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
  }>(`/api/integrations/google/drive/files${qs}`, {}, true);
}

export function createGoogleDriveFolder(name: string, parentId?: string) {
  return apiJson<{ ok: boolean; folder: { id: string; name: string; webViewLink?: string } }>(
    '/api/integrations/google/drive/folders',
    { method: 'POST', body: JSON.stringify({ name, parentId }) },
    true
  );
}

export function uploadGoogleDriveTextFile(input: { name: string; content: string; mimeType?: string }) {
  return apiJson<{ ok: boolean; file: { id: string; name: string; webViewLink?: string } }>(
    '/api/integrations/google/drive/upload-text',
    { method: 'POST', body: JSON.stringify(input) },
    true
  );
}

export function previewGoogleDriveFile(fileId: string, mimeType: string) {
  return apiJson<{ content: string; truncated: boolean }>(
    `/api/integrations/google/drive/files/${encodeURIComponent(fileId)}/preview?mimeType=${encodeURIComponent(mimeType)}`,
    {},
    true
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
