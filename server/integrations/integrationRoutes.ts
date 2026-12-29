import express, { type Request, type Response, type Router } from 'express';
import { z } from 'zod';
import type { VerifiedFirebaseUser } from '../auth/verifyFirebaseToken.ts';
import {
  STATE_COOKIE_NAME,
  STATE_COOKIE_OPTIONS,
  consumeOAuthState,
  createOAuthState,
  generatePkcePair,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  type ThirdPartyProvider,
} from './oauthHelpers.ts';
import {
  deleteTokenRecord,
  getDecryptedAccessToken,
  getTokenRecord,
  markTokenSynced,
  saveEncryptedToken,
} from './tokenStore.ts';
import {
  checkCalendarAvailability,
  createCalendarEvent,
  createDriveFolder,
  createGmailDraft,
  deleteCalendarEvent,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  modifyGmailMessageLabels,
  previewDriveFile,
  sendGmailMessage,
  updateCalendarEvent,
  uploadDriveTextFile,
  verifyGoogleAccessToken,
} from './googleWorkspaceService.ts';
import {
  createGitHubIssue,
  getGitHubProfile,
  listGitHubCommits,
  listGitHubIssues,
  listGitHubPullRequests,
  listGitHubRepos,
} from './githubService.ts';
import {
  getSlackChannelHistory,
  listSlackChannels,
  postSlackMessage,
} from './slackService.ts';
import {
  getDiscordChannelMessages,
  getDiscordProfile,
  listDiscordGuildChannels,
  listDiscordGuilds,
  postDiscordChannelMessage,
} from './discordService.ts';

export interface AuthedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

const PROVIDER_CONFIG: Record<
  ThirdPartyProvider,
  { clientIdEnv: string; clientSecretEnv: string; scopes: string }
> = {
  github: {
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    scopes: 'read:user repo',
  },
  slack: {
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    scopes: 'channels:read,groups:read,channels:history,chat:write,users:read',
  },
  discord: {
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    scopes: 'identify guilds',
  },
};

function isProviderConfigured(provider: ThirdPartyProvider): boolean {
  const cfg = PROVIDER_CONFIG[provider];
  const cid = process.env[cfg.clientIdEnv]?.trim();
  const csec = process.env[cfg.clientSecretEnv]?.trim();
  return Boolean(cid && csec);
}

function getGoogleToken(req: Request): string | null {
  const raw = req.headers['x-google-access-token'];
  if (typeof raw === 'string' && raw.trim().length > 10) return raw.trim();
  return null;
}

function sendGoogleApiError(res: Response, err: unknown, fallback: string, serviceLabel: string) {
  const rawStatus =
    err && typeof err === 'object' && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 502;
  const msg = err instanceof Error ? err.message : fallback;
  const lower = msg.toLowerCase();
  const isAuth = rawStatus === 401 || lower.includes('invalid credentials') || lower.includes('unauthenticated');
  const isPerm =
    rawStatus === 403 ||
    lower.includes('insufficient authentication scopes') ||
    lower.includes('insufficient permission') ||
    lower.includes('has not been used in project') ||
    lower.includes('access not configured');
  const status = isAuth ? 401 : isPerm ? 403 : rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;
  const errorCode = isAuth ? 'TOKEN_EXPIRED' : isPerm ? 'PERMISSION_REQUIRED' : 'GOOGLE_API_ERROR';
  const friendly = isAuth
    ? `${serviceLabel} session expired or invalid. Please reconnect Google.`
    : isPerm
    ? `${serviceLabel} permission required or API not enabled: ${msg}`
    : msg;
  res.status(status).json({ error: friendly, errorCode });
}

function requireThirdPartyToken(req: AuthedRequest, res: Response, provider: ThirdPartyProvider): string | null {
  const uid = req.user?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const { accessToken, expired, record } = getDecryptedAccessToken(uid, provider);
  if (!record) {
    res.status(401).json({ error: `${provider} is not connected. Authorize it in About & Integrations.`, code: 'NOT_CONNECTED' });
    return null;
  }
  if (expired || !accessToken) {
    res.status(401).json({ error: `${provider} session expired. Please reconnect.`, code: 'EXPIRED' });
    return null;
  }
  return accessToken;
}

export function createIntegrationRouter(
  requireAuth: (req: AuthedRequest, res: Response, next: express.NextFunction) => void | Promise<void>
): Router {
  const router = express.Router();

  // ---- Combined truthful status endpoint ----
  router.get('/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.uid;
    const redirectUri = getRedirectUri('/auth/callback');
    const build3pStatus = (provider: ThirdPartyProvider) => {
      const cfg = PROVIDER_CONFIG[provider];
      const serverConfigured = isProviderConfigured(provider);
      const record = getTokenRecord(uid, provider);
      const expired = Boolean(record?.expiresAt && record.expiresAt <= Date.now());
      let status: 'Not Connected' | 'Connected' | 'Expired' | 'Error' | 'Permission Required' = 'Not Connected';
      if (record) {
        status = expired ? 'Expired' : record.lastError ? 'Error' : 'Connected';
      }
      return {
        provider,
        status,
        serverConfigured,
        missingEnvVars: serverConfigured ? [] : [cfg.clientIdEnv, cfg.clientSecretEnv],
        accountLabel: record?.accountLabel ?? null,
        connectedAt: record?.connectedAt ?? null,
        lastSyncedAt: record?.lastSyncedAt ?? null,
        scopes: record?.scopes ?? [],
        lastError: record?.lastError ?? (!serverConfigured ? `Set ${cfg.clientIdEnv} and ${cfg.clientSecretEnv} in server secrets.` : null),
        botConfigured: provider === 'discord' ? Boolean(process.env['DISCORD_BOT_TOKEN']?.trim()) : undefined,
        callbackUrl: redirectUri,
      };
    };

    res.json({
      callbackUrl: redirectUri,
      firebase: {
        status: 'Connected',
        accountLabel: req.user?.email || req.user?.uid || 'Authenticated user',
        scopes: ['Cloud Firestore (owner-isolated)', 'Firebase Authentication'],
      },
      thirdParty: {
        github: build3pStatus('github'),
        slack: build3pStatus('slack'),
        discord: build3pStatus('discord'),
      },
      envHints: {
        github: { configured: isProviderConfigured('github'), vars: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] },
        slack: { configured: isProviderConfigured('slack'), vars: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'] },
        discord: {
          configured: isProviderConfigured('discord'),
          botConfigured: Boolean(process.env['DISCORD_BOT_TOKEN']?.trim()),
          vars: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN (optional)'],
        },
      },
    });
  });

  // ---- Google Workspace Verification ----
  router.post('/google/verify', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({
        valid: false,
        status: 'Not Connected',
        errorCode: 'TOKEN_MISSING',
        error: 'No Google access token provided. Click Connect Google to authorize.',
      });
      return;
    }
    const info = await verifyGoogleAccessToken(token);
    if (!info.valid) {
      res.status(401).json({
        valid: false,
        status: 'Expired',
        errorCode: 'TOKEN_EXPIRED',
        error: info.error || 'Google access token expired or invalid. Please reconnect.',
      });
      return;
    }
    const hasCalRead = info.scopes.some(
      (s) => s.includes('/calendar.readonly') || s.includes('/calendar.events') || s.endsWith('/calendar')
    );
    const hasCalWrite = info.scopes.some(
      (s) => s.includes('/calendar.events') || s.endsWith('/calendar')
    );
    const hasGmailRead = info.scopes.some(
      (s) => s.includes('/gmail.readonly') || s.includes('/gmail.modify') || s.includes('mail.google.com')
    );
    const hasGmailCompose = info.scopes.some(
      (s) => s.includes('/gmail.compose') || s.includes('/gmail.send') || s.includes('/gmail.modify') || s.includes('mail.google.com')
    );
    const hasDriveRead = info.scopes.some(
      (s) => s.includes('/drive.readonly') || s.includes('/drive.file') || s.endsWith('/drive')
    );
    const hasDriveWrite = info.scopes.some(
      (s) => s.includes('/drive.file') || s.endsWith('/drive')
    );
    res.json({
      valid: true,
      email: info.email,
      scopes: info.scopes,
      expiresInSeconds: info.expiresInSeconds,
      services: {
        google_calendar: hasCalRead ? 'Connected' : 'Permission Required',
        gmail: hasGmailRead ? 'Connected' : 'Permission Required',
        google_drive: hasDriveRead ? 'Connected' : 'Permission Required',
      },
      capabilities: {
        google_calendar: { canRead: hasCalRead, canWrite: hasCalWrite },
        gmail: { canRead: hasGmailRead, canCompose: hasGmailCompose },
        google_drive: { canRead: hasDriveRead, canWrite: hasDriveWrite },
      },
      lastSyncedAt: new Date().toISOString(),
    });
  });

  // ---- Google Calendar ----
  router.get('/google/calendar/events', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Calendar first.' });
      return;
    }
    try {
      const events = await listCalendarEvents(token, {
        timeMin: typeof req.query['timeMin'] === 'string' ? req.query['timeMin'] : undefined,
        timeMax: typeof req.query['timeMax'] === 'string' ? req.query['timeMax'] : undefined,
        query: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        maxResults: req.query['maxResults'] ? Number(req.query['maxResults']) : 20,
      });
      res.json({ events });
    } catch (err) {
      sendGoogleApiError(res, err, 'Calendar read failed.', 'Google Calendar');
    }
  });

  router.post('/google/calendar/availability', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Calendar first.' });
      return;
    }
    const parsed = z.object({ timeMin: z.string().min(10), timeMax: z.string().min(10) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide valid timeMin and timeMax ISO timestamps.' });
      return;
    }
    try {
      const result = await checkCalendarAvailability(token, parsed.data.timeMin, parsed.data.timeMax);
      res.json(result);
    } catch (err) {
      sendGoogleApiError(res, err, 'Availability check failed.', 'Google Calendar');
    }
  });

  router.post('/google/calendar/events', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Calendar first.' });
      return;
    }
    const parsed = z
      .object({
        title: z.string().min(1).max(200),
        description: z.string().max(2000).optional(),
        location: z.string().max(200).optional(),
        startDateTime: z.string().min(10),
        endDateTime: z.string().min(10),
        timeZone: z.string().max(64).optional(),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Event details and explicit confirmation are required.' });
      return;
    }
    try {
      const created = await createCalendarEvent(token, parsed.data);
      res.json({ ok: true, event: created });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to create event.', 'Google Calendar');
    }
  });

  router.patch('/google/calendar/events/:eventId', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Calendar first.' });
      return;
    }
    const parsed = z
      .object({
        title: z.string().min(1).max(200).optional(),
        description: z.string().max(2000).optional(),
        location: z.string().max(200).optional(),
        startDateTime: z.string().min(10).optional(),
        endDateTime: z.string().min(10).optional(),
        timeZone: z.string().max(64).optional(),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid update fields and confirmation are required.' });
      return;
    }
    try {
      const updated = await updateCalendarEvent(token, String(req.params['eventId']), parsed.data);
      res.json({ ok: true, event: updated });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to update event.', 'Google Calendar');
    }
  });

  router.delete('/google/calendar/events/:eventId', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Calendar first.' });
      return;
    }
    try {
      const out = await deleteCalendarEvent(token, String(req.params['eventId']));
      res.json(out);
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to delete event.', 'Google Calendar');
    }
  });

  // ---- Gmail ----
  router.get('/google/gmail/messages', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Gmail first.' });
      return;
    }
    try {
      const messages = await listGmailMessages(token, {
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        maxResults: req.query['maxResults'] ? Number(req.query['maxResults']) : 12,
      });
      res.json({ messages });
    } catch (err) {
      sendGoogleApiError(res, err, 'Gmail read failed.', 'Gmail');
    }
  });

  router.post('/google/gmail/drafts', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Gmail first.' });
      return;
    }
    const parsed = z
      .object({
        to: z.string().email(),
        subject: z.string().min(1).max(200),
        body: z.string().min(1).max(20000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide valid recipient email, subject, and body.' });
      return;
    }
    try {
      const draft = await createGmailDraft(token, parsed.data);
      res.json({ ok: true, draft });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to save draft.', 'Gmail');
    }
  });

  router.post('/google/gmail/send', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Gmail first.' });
      return;
    }
    const parsed = z
      .object({
        to: z.string().email(),
        subject: z.string().min(1).max(200),
        body: z.string().min(1).max(20000),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sending email requires valid fields and explicit user approval.' });
      return;
    }
    try {
      const sent = await sendGmailMessage(token, parsed.data);
      res.json({ ok: true, ...sent });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to send email.', 'Gmail');
    }
  });

  router.post('/google/gmail/messages/:messageId/labels', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Gmail first.' });
      return;
    }
    const parsed = z
      .object({
        addLabelIds: z.array(z.string().max(64)).max(10).default([]),
        removeLabelIds: z.array(z.string().max(64)).max(10).default([]),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid label modification payload.' });
      return;
    }
    try {
      const out = await modifyGmailMessageLabels(
        token,
        String(req.params['messageId']),
        parsed.data.addLabelIds,
        parsed.data.removeLabelIds
      );
      res.json(out);
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to organize email.', 'Gmail');
    }
  });

  // ---- Google Drive ----
  router.get('/google/drive/files', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Drive first.' });
      return;
    }
    try {
      const files = await listDriveFiles(token, {
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        pageSize: req.query['pageSize'] ? Number(req.query['pageSize']) : 20,
      });
      res.json({ files });
    } catch (err) {
      sendGoogleApiError(res, err, 'Drive listing failed.', 'Google Drive');
    }
  });

  router.post('/google/drive/folders', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Drive first.' });
      return;
    }
    const parsed = z
      .object({ name: z.string().min(1).max(160), parentId: z.string().max(160).optional() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Folder name is required.' });
      return;
    }
    try {
      const folder = await createDriveFolder(token, parsed.data.name, parsed.data.parentId);
      res.json({ ok: true, folder });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to create folder.', 'Google Drive');
    }
  });

  router.post('/google/drive/upload-text', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Drive first.' });
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(1).max(160),
        content: z.string().min(1).max(200000),
        mimeType: z.string().max(80).optional(),
        parentId: z.string().max(160).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'File name and content are required.' });
      return;
    }
    try {
      const file = await uploadDriveTextFile(token, parsed.data);
      res.json({ ok: true, file });
    } catch (err) {
      sendGoogleApiError(res, err, 'Failed to upload file.', 'Google Drive');
    }
  });

  router.get('/google/drive/files/:fileId/preview', requireAuth, async (req: Request, res: Response) => {
    const token = getGoogleToken(req);
    if (!token) {
      res.status(401).json({ error: 'Connect Google Drive first.' });
      return;
    }
    const mimeType = typeof req.query['mimeType'] === 'string' ? req.query['mimeType'] : 'text/plain';
    try {
      const preview = await previewDriveFile(token, String(req.params['fileId']), mimeType);
      res.json(preview);
    } catch (err) {
      sendGoogleApiError(res, err, 'Preview unavailable for this file type.', 'Google Drive');
    }
  });

  // ---- Third-Party OAuth Start (GitHub, Slack, Discord) ----
  router.get('/oauth/:provider/url', requireAuth, (req: AuthedRequest, res: Response) => {
    const providerParam = String(req.params['provider']) as ThirdPartyProvider;
    if (!['github', 'slack', 'discord'].includes(providerParam)) {
      res.status(400).json({ error: 'Unsupported OAuth provider.' });
      return;
    }
    const cfg = PROVIDER_CONFIG[providerParam];
    const clientId = process.env[cfg.clientIdEnv]?.trim();
    const clientSecret = process.env[cfg.clientSecretEnv]?.trim();
    if (!clientId || !clientSecret) {
      res.status(503).json({
        error: `${cfg.clientIdEnv} and ${cfg.clientSecretEnv} are not configured in server secrets (Settings > Secrets).`,
        missingEnvVars: [cfg.clientIdEnv, cfg.clientSecretEnv],
      });
      return;
    }

    const usePkce = providerParam === 'discord';
    const pkce = usePkce ? generatePkcePair() : undefined;
    const { state, nonce } = createOAuthState(providerParam, req.user!.uid, pkce?.codeVerifier);

    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const redirectUri = getRedirectUri('/auth/callback');
    let authUrl = '';
    if (providerParam === 'github') {
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: cfg.scopes,
        state,
      });
      authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
    } else if (providerParam === 'slack') {
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: cfg.scopes,
        state,
      });
      authUrl = `https://slack.com/oauth/v2/authorize?${params.toString()}`;
    } else {
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: cfg.scopes,
        state,
        code_challenge: pkce!.codeChallenge,
        code_challenge_method: 'S256',
      });
      authUrl = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
    }

    res.json({ url: authUrl, provider: providerParam, redirectUri });
  });

  // ---- Disconnect Third-Party Provider ----
  router.post('/oauth/:provider/disconnect', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const providerParam = String(req.params['provider']) as ThirdPartyProvider;
    if (!['github', 'slack', 'discord'].includes(providerParam)) {
      res.status(400).json({ error: 'Unsupported provider.' });
      return;
    }
    deleteTokenRecord(req.user!.uid, providerParam);
    res.json({ ok: true, provider: providerParam });
  });

  // ---- GitHub Routes ----
  router.get('/github/repos', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'github');
    if (!token) return;
    try {
      const repos = await listGitHubRepos(token);
      markTokenSynced(req.user!.uid, 'github', null);
      res.json({ repos });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub request failed.';
      markTokenSynced(req.user!.uid, 'github', msg);
      res.status(502).json({ error: msg });
    }
  });

  router.get('/github/repo-details', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'github');
    if (!token) return;
    const repo = typeof req.query['repo'] === 'string' ? req.query['repo'].trim() : '';
    if (!repo || !repo.includes('/')) {
      res.status(400).json({ error: 'Provide repo query parameter as owner/repo.' });
      return;
    }
    try {
      const [issues, pulls, commits] = await Promise.all([
        listGitHubIssues(token, repo),
        listGitHubPullRequests(token, repo),
        listGitHubCommits(token, repo),
      ]);
      markTokenSynced(req.user!.uid, 'github', null);
      res.json({ repo, issues: issues.filter((i) => !i.isPullRequest), pulls, commits });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load repository details.';
      markTokenSynced(req.user!.uid, 'github', msg);
      res.status(502).json({ error: msg });
    }
  });

  router.post('/github/issues', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'github');
    if (!token) return;
    const parsed = z
      .object({
        repo: z.string().min(3).max(160),
        title: z.string().min(1).max(200),
        body: z.string().max(10000).optional(),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Repository, title, and explicit confirmation are required.' });
      return;
    }
    try {
      const issue = await createGitHubIssue(token, parsed.data.repo, parsed.data.title, parsed.data.body);
      res.json({ ok: true, issue });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to create issue.' });
    }
  });

  // ---- Slack Routes ----
  router.get('/slack/channels', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'slack');
    if (!token) return;
    try {
      const channels = await listSlackChannels(token);
      markTokenSynced(req.user!.uid, 'slack', null);
      res.json({ channels });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Slack channels fetch failed.';
      markTokenSynced(req.user!.uid, 'slack', msg);
      res.status(502).json({ error: msg });
    }
  });

  router.get('/slack/history', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'slack');
    if (!token) return;
    const channelId = typeof req.query['channel'] === 'string' ? req.query['channel'].trim() : '';
    if (!channelId) {
      res.status(400).json({ error: 'channel query parameter is required.' });
      return;
    }
    try {
      const messages = await getSlackChannelHistory(token, channelId, 15);
      markTokenSynced(req.user!.uid, 'slack', null);
      res.json({ messages });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Slack history fetch failed.' });
    }
  });

  router.post('/slack/messages', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'slack');
    if (!token) return;
    const parsed = z
      .object({
        channelId: z.string().min(2).max(64),
        text: z.string().min(1).max(4000),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Channel ID, message text, and confirmation are required.' });
      return;
    }
    try {
      const result = await postSlackMessage(token, parsed.data.channelId, parsed.data.text);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Slack post failed.' });
    }
  });

  // ---- Discord Routes ----
  router.get('/discord/guilds', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'discord');
    if (!token) return;
    try {
      const guilds = await listDiscordGuilds(token);
      markTokenSynced(req.user!.uid, 'discord', null);
      res.json({ guilds, botConfigured: Boolean(process.env['DISCORD_BOT_TOKEN']?.trim()) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Discord guilds fetch failed.';
      markTokenSynced(req.user!.uid, 'discord', msg);
      res.status(502).json({ error: msg });
    }
  });

  router.get('/discord/channels', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'discord');
    if (!token) return;
    const guildId = typeof req.query['guildId'] === 'string' ? req.query['guildId'].trim() : '';
    if (!guildId) {
      res.status(400).json({ error: 'guildId query parameter is required.' });
      return;
    }
    try {
      const channels = await listDiscordGuildChannels(guildId);
      res.json({ channels });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Discord channels fetch failed.' });
    }
  });

  router.get('/discord/messages', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'discord');
    if (!token) return;
    const channelId = typeof req.query['channelId'] === 'string' ? req.query['channelId'].trim() : '';
    if (!channelId) {
      res.status(400).json({ error: 'channelId query parameter is required.' });
      return;
    }
    try {
      const messages = await getDiscordChannelMessages(channelId, 15);
      res.json({ messages });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Discord messages fetch failed.' });
    }
  });

  router.post('/discord/messages', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = requireThirdPartyToken(req, res, 'discord');
    if (!token) return;
    const parsed = z
      .object({
        channelId: z.string().min(2).max(64),
        content: z.string().min(1).max(2000),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Channel ID, content, and confirmation are required.' });
      return;
    }
    try {
      const result = await postDiscordChannelMessage(parsed.data.channelId, parsed.data.content);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Discord send failed.' });
    }
  });

  return router;
}

// ---- Shared top-level OAuth callback handler (/auth/callback & /auth/callback/) ----
export async function handleOAuthCallback(req: Request, res: Response): Promise<void> {
  const errorParam = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = (req.cookies as Record<string, string> | undefined)?.[STATE_COOKIE_NAME];

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

  const pending = consumeOAuthState(state, stateNonce);
  if (errorParam || !code || !pending) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, pending?.provider, errorParam || 'Invalid or expired OAuth state'));
    return;
  }

  const { provider, ownerUid, codeVerifier } = pending;
  const cfg = PROVIDER_CONFIG[provider];
  const clientId = process.env[cfg.clientIdEnv]?.trim() || '';
  const clientSecret = process.env[cfg.clientSecretEnv]?.trim() || '';
  const redirectUri = getRedirectUri('/auth/callback');

  try {
    if (provider === 'github') {
      const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        scope?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'GitHub token exchange failed');
      }
      const profile = await getGitHubProfile(tokenData.access_token);
      saveEncryptedToken({
        ownerUid,
        provider: 'github',
        accessToken: tokenData.access_token,
        accountLabel: `@${profile.login}`,
        accountId: profile.id,
        scopes: tokenData.scope ? tokenData.scope.split(',').filter(Boolean) : cfg.scopes.split(' '),
      });
    } else if (provider === 'slack') {
      const tokenResp = await fetch('https://slack.com/api/oauth.v2.access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const tokenData = (await tokenResp.json()) as {
        ok?: boolean;
        access_token?: string;
        scope?: string;
        error?: string;
        team?: { id?: string; name?: string };
      };
      if (!tokenResp.ok || !tokenData.ok || !tokenData.access_token) {
        throw new Error(tokenData.error || 'Slack token exchange failed');
      }
      saveEncryptedToken({
        ownerUid,
        provider: 'slack',
        accessToken: tokenData.access_token,
        accountLabel: tokenData.team?.name || 'Slack Workspace',
        accountId: tokenData.team?.id,
        scopes: tokenData.scope ? tokenData.scope.split(',').filter(Boolean) : cfg.scopes.split(','),
      });
    } else {
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      });
      if (codeVerifier) body.set('code_verifier', codeVerifier);
      const tokenResp = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Discord token exchange failed');
      }
      const profile = await getDiscordProfile(tokenData.access_token);
      saveEncryptedToken({
        ownerUid,
        provider: 'discord',
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresInSeconds: tokenData.expires_in,
        accountLabel: profile.displayName,
        accountId: profile.id,
        scopes: tokenData.scope ? tokenData.scope.split(' ').filter(Boolean) : cfg.scopes.split(' '),
      });
    }

    res.type('html').send(renderOAuthCallbackHtml(true, provider));
  } catch (err) {
    console.error(`[Integrations][OAuth] provider=${provider} callback error`);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, provider, err instanceof Error ? err.message : 'Token exchange failed'));
  }
}
