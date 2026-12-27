import { Buffer } from 'node:buffer';

export interface GoogleTokenStatus {
  valid: boolean;
  email?: string;
  scopes: string[];
  expiresInSeconds?: number;
  error?: string;
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleTokenStatus> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return { valid: false, scopes: [], error: 'Google access token expired or invalid. Please reconnect.' };
    }
    const data = (await res.json()) as {
      email?: string;
      scope?: string;
      expires_in?: string;
      error_description?: string;
    };
    if (data.error_description) {
      return { valid: false, scopes: [], error: data.error_description };
    }
    return {
      valid: true,
      email: data.email,
      scopes: data.scope ? data.scope.split(' ').filter(Boolean) : [],
      expiresInSeconds: data.expires_in ? Number(data.expires_in) : undefined,
    };
  } catch {
    return { valid: false, scopes: [], error: 'Unable to verify Google token connectivity.' };
  }
}

async function googleFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });
  if (res.status === 204) {
    return {} as T;
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg =
      (json as { error?: { message?: string } })?.error?.message ||
      `Google API error (HTTP ${res.status})`;
    const err = new Error(msg) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }
  return json as T;
}

// ---------- GOOGLE CALENDAR ----------

export async function listCalendarEvents(
  accessToken: string,
  options: { timeMin?: string; timeMax?: string; maxResults?: number; query?: string } = {}
) {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(Math.min(Math.max(options.maxResults ?? 20, 1), 50)),
    timeMin: options.timeMin || new Date().toISOString(),
  });
  if (options.timeMax) params.set('timeMax', options.timeMax);
  if (options.query) params.set('q', options.query);
  const data = await googleFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      attendees?: Array<{ email: string; responseStatus?: string }>;
    }>;
  }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, accessToken);

  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    title: ev.summary || '(Untitled Event)',
    description: ev.description || '',
    location: ev.location || '',
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    htmlLink: ev.htmlLink || '',
    attendeesCount: ev.attendees?.length ?? 0,
  }));
}

export async function checkCalendarAvailability(
  accessToken: string,
  timeMin: string,
  timeMax: string
) {
  const data = await googleFetch<{
    calendars?: {
      primary?: {
        busy?: Array<{ start: string; end: string }>;
        errors?: Array<{ reason: string }>;
      };
    };
  }>('https://www.googleapis.com/calendar/v3/freeBusy', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      timeMin,
      timeMax,
      items: [{ id: 'primary' }],
    }),
  });
  const busy = data.calendars?.primary?.busy ?? [];
  return {
    timeMin,
    timeMax,
    available: busy.length === 0,
    busySlots: busy,
  };
}

export async function createCalendarEvent(
  accessToken: string,
  input: {
    title: string;
    description?: string;
    location?: string;
    startDateTime: string;
    endDateTime: string;
    timeZone?: string;
  }
) {
  const data = await googleFetch<{ id: string; summary?: string; htmlLink?: string }>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: input.title,
        description: input.description,
        location: input.location,
        start: { dateTime: input.startDateTime, timeZone: input.timeZone || 'Asia/Kolkata' },
        end: { dateTime: input.endDateTime, timeZone: input.timeZone || 'Asia/Kolkata' },
      }),
    }
  );
  return { id: data.id, title: data.summary || input.title, htmlLink: data.htmlLink || '' };
}

export async function updateCalendarEvent(
  accessToken: string,
  eventId: string,
  patch: {
    title?: string;
    description?: string;
    location?: string;
    startDateTime?: string;
    endDateTime?: string;
    timeZone?: string;
  }
) {
  const body: Record<string, unknown> = {};
  if (patch.title !== undefined) body.summary = patch.title;
  if (patch.description !== undefined) body.description = patch.description;
  if (patch.location !== undefined) body.location = patch.location;
  if (patch.startDateTime) {
    body.start = { dateTime: patch.startDateTime, timeZone: patch.timeZone || 'Asia/Kolkata' };
  }
  if (patch.endDateTime) {
    body.end = { dateTime: patch.endDateTime, timeZone: patch.timeZone || 'Asia/Kolkata' };
  }
  const data = await googleFetch<{ id: string; summary?: string; htmlLink?: string }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
  return { id: data.id, title: data.summary || '', htmlLink: data.htmlLink || '' };
}

export async function deleteCalendarEvent(accessToken: string, eventId: string) {
  await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' }
  );
  return { deleted: true, eventId };
}

// ---------- GMAIL ----------

function headerVal(headers: Array<{ name?: string; value?: string }> | undefined, name: string): string {
  const found = headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return found?.value ?? '';
}

function encodeRfc2822Base64Url(args: { to: string; subject: string; body: string }): string {
  const safeTo = args.to.replace(/[\r\n]/g, '').trim();
  const safeSubject = args.subject.replace(/[\r\n]/g, '').trim();
  const raw = [
    `To: ${safeTo}`,
    `Subject: =?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    args.body,
  ].join('\r\n');
  return Buffer.from(raw, 'utf8').toString('base64url');
}

export async function listGmailMessages(
  accessToken: string,
  options: { q?: string; maxResults?: number } = {}
) {
  const params = new URLSearchParams({
    maxResults: String(Math.min(Math.max(options.maxResults ?? 10, 1), 25)),
  });
  if (options.q?.trim()) params.set('q', options.q.trim());

  const list = await googleFetch<{
    messages?: Array<{ id: string; threadId: string }>;
  }>(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`, accessToken);

  const ids = (list.messages ?? []).slice(0, 12);
  const details = await Promise.all(
    ids.map(async (m) => {
      try {
        const msg = await googleFetch<{
          id: string;
          threadId: string;
          snippet?: string;
          labelIds?: string[];
          payload?: { headers?: Array<{ name?: string; value?: string }> };
        }>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
          accessToken
        );
        return {
          id: msg.id,
          threadId: msg.threadId,
          from: headerVal(msg.payload?.headers, 'From'),
          subject: headerVal(msg.payload?.headers, 'Subject') || '(No Subject)',
          date: headerVal(msg.payload?.headers, 'Date'),
          snippet: msg.snippet || '',
          labelIds: msg.labelIds ?? [],
          unread: (msg.labelIds ?? []).includes('UNREAD'),
        };
      } catch {
        return null;
      }
    })
  );
  return details.filter((d): d is NonNullable<typeof d> => d !== null);
}

export async function createGmailDraft(
  accessToken: string,
  input: { to: string; subject: string; body: string }
) {
  const raw = encodeRfc2822Base64Url(input);
  const data = await googleFetch<{ id: string; message?: { id: string } }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { raw } }),
    }
  );
  return { id: data.id, messageId: data.message?.id };
}

export async function sendGmailMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string }
) {
  const raw = encodeRfc2822Base64Url(input);
  const data = await googleFetch<{ id: string; threadId: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    }
  );
  return { id: data.id, threadId: data.threadId, sent: true };
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
) {
  await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/modify`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addLabelIds, removeLabelIds }),
    }
  );
  return { updated: true, messageId };
}

// ---------- GOOGLE DRIVE ----------

export async function listDriveFiles(
  accessToken: string,
  options: { q?: string; pageSize?: number } = {}
) {
  const params = new URLSearchParams({
    pageSize: String(Math.min(Math.max(options.pageSize ?? 20, 1), 50)),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink,iconLink,parents)',
    orderBy: 'modifiedTime desc',
  });
  const clauses = ['trashed = false'];
  if (options.q?.trim()) {
    const escaped = options.q.trim().replace(/['\\]/g, '\\$&');
    clauses.push(`name contains '${escaped}'`);
  }
  params.set('q', clauses.join(' and '));

  const data = await googleFetch<{
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      modifiedTime?: string;
      size?: string;
      webViewLink?: string;
      parents?: string[];
    }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  return (data.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    isFolder: f.mimeType === 'application/vnd.google-apps.folder',
    modifiedTime: f.modifiedTime || '',
    size: f.size ? Number(f.size) : null,
    webViewLink: f.webViewLink || '',
    parents: f.parents ?? [],
  }));
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
) {
  const meta: Record<string, unknown> = {
    name: name.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) meta.parents = [parentId];
  const data = await googleFetch<{ id: string; name: string; webViewLink?: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meta),
    }
  );
  return data;
}

export async function uploadDriveTextFile(
  accessToken: string,
  input: { name: string; content: string; mimeType?: string; parentId?: string }
) {
  const boundary = `lifeos_${Date.now()}`;
  const metadata: Record<string, unknown> = {
    name: input.name.trim(),
    mimeType: input.mimeType || 'text/plain',
  };
  if (input.parentId) metadata.parents = [input.parentId];
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${input.mimeType || 'text/plain'}; charset=UTF-8`,
    '',
    input.content,
    `--${boundary}--`,
  ].join('\r\n');

  return googleFetch<{ id: string; name: string; webViewLink?: string }>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipartBody,
    }
  );
}

export async function previewDriveFile(accessToken: string, fileId: string, mimeType: string) {
  const isGoogleDoc = mimeType === 'application/vnd.google-apps.document';
  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text/plain`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Unable to read Drive file (HTTP ${res.status}).`);
  }
  const text = await res.text();
  return { content: text.slice(0, 8000), truncated: text.length > 8000 };
}
