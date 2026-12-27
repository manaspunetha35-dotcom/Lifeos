import { listCalendarEvents, listDriveFiles, listGmailMessages } from './googleWorkspaceService.ts';
import { getDecryptedAccessToken } from './tokenStore.ts';
import { listGitHubRepos } from './githubService.ts';
import { listSlackChannels } from './slackService.ts';
import { listDiscordGuilds } from './discordService.ts';

/**
 * Central read-only integration context retriever for LifeOS Intelligence Engine.
 * Checks real authorization before calling any external API and never fabricates data.
 */
export async function gatherLiveIntegrationContext(args: {
  uid: string;
  userMessage: string;
  googleAccessToken?: string | null;
}): Promise<{ contextBlock: string; servicesQueried: string[] }> {
  const q = args.userMessage.toLowerCase();
  const sections: string[] = [];
  const queried: string[] = [];

  const wantsCalendar =
    q.includes('calendar') || q.includes('meeting') || q.includes('schedule') || q.includes('tomorrow') || q.includes('availability');
  const wantsGmail =
    q.includes('email') || q.includes('gmail') || q.includes('inbox') || q.includes('reply') || q.includes('mail');
  const wantsDrive =
    q.includes('drive') || q.includes('file') || q.includes('document') || q.includes('notes') || q.includes('pdf');
  const wantsGitHub =
    q.includes('github') || q.includes('repo') || q.includes('issue') || q.includes('pull request') || q.includes('commit');
  const wantsSlack = q.includes('slack') || q.includes('workspace') || q.includes('channel');
  const wantsDiscord = q.includes('discord') || q.includes('server');

  if (wantsCalendar) {
    if (!args.googleAccessToken) {
      sections.push('GOOGLE CALENDAR: Not connected in this session. Ask the user to connect Google Workspace in About & Integrations before claiming calendar events.');
    } else {
      queried.push('Google Calendar');
      try {
        const events = await listCalendarEvents(args.googleAccessToken, { maxResults: 12 });
        sections.push(
          events.length === 0
            ? 'GOOGLE CALENDAR (live): No upcoming events found.'
            : `GOOGLE CALENDAR (live upcoming events):\n${events.map((e) => `- ${e.title} | ${e.start} -> ${e.end}${e.location ? ` (${e.location})` : ''}`).join('\n')}`
        );
      } catch (err) {
        sections.push(`GOOGLE CALENDAR (error): ${err instanceof Error ? err.message : 'Unable to read events.'}`);
      }
    }
  }

  if (wantsGmail) {
    if (!args.googleAccessToken) {
      sections.push('GMAIL: Not connected in this session. Tell the user to connect Google Workspace in About & Integrations.');
    } else {
      queried.push('Gmail');
      try {
        const msgs = await listGmailMessages(args.googleAccessToken, { maxResults: 8 });
        sections.push(
          msgs.length === 0
            ? 'GMAIL (live): No matching recent emails found.'
            : `GMAIL (live recent inbox):\n${msgs.map((m) => `- From: ${m.from} | Subject: ${m.subject} | Snippet: ${m.snippet.slice(0, 140)}`).join('\n')}`
        );
      } catch (err) {
        sections.push(`GMAIL (error): ${err instanceof Error ? err.message : 'Unable to read messages.'}`);
      }
    }
  }

  if (wantsDrive) {
    if (!args.googleAccessToken) {
      sections.push('GOOGLE DRIVE: Not connected in this session. Tell the user to connect Google Workspace in About & Integrations.');
    } else {
      queried.push('Google Drive');
      try {
        const files = await listDriveFiles(args.googleAccessToken, { pageSize: 12 });
        sections.push(
          files.length === 0
            ? 'GOOGLE DRIVE (live): No files found.'
            : `GOOGLE DRIVE (live recent files):\n${files.map((f) => `- ${f.name} (${f.isFolder ? 'folder' : f.mimeType}) ${f.webViewLink}`).join('\n')}`
        );
      } catch (err) {
        sections.push(`GOOGLE DRIVE (error): ${err instanceof Error ? err.message : 'Unable to list files.'}`);
      }
    }
  }

  if (wantsGitHub) {
    const gh = getDecryptedAccessToken(args.uid, 'github');
    if (!gh.record || gh.expired || !gh.accessToken) {
      sections.push('GITHUB: Not connected or session expired. Direct the user to connect GitHub in About & Integrations.');
    } else {
      queried.push('GitHub');
      try {
        const repos = await listGitHubRepos(gh.accessToken, 8);
        sections.push(
          repos.length === 0
            ? 'GITHUB (live): No authorized repositories found.'
            : `GITHUB (live authorized repos):\n${repos.map((r) => `- ${r.fullName} (${r.isPrivate ? 'private' : 'public'}, ${r.language}, ${r.openIssues} open issues, updated ${r.updatedAt.slice(0, 10)})`).join('\n')}`
        );
      } catch (err) {
        sections.push(`GITHUB (error): ${err instanceof Error ? err.message : 'Unable to read repos.'}`);
      }
    }
  }

  if (wantsSlack) {
    const sl = getDecryptedAccessToken(args.uid, 'slack');
    if (!sl.record || sl.expired || !sl.accessToken) {
      sections.push('SLACK: Not connected or session expired. Direct the user to connect Slack in About & Integrations.');
    } else {
      queried.push('Slack');
      try {
        const channels = await listSlackChannels(sl.accessToken);
        sections.push(
          channels.length === 0
            ? 'SLACK (live): Connected, no accessible channels returned.'
            : `SLACK (live authorized channels):\n${channels.slice(0, 10).map((c) => `- #${c.name} (${c.id}, ${c.members} members)`).join('\n')}`
        );
      } catch (err) {
        sections.push(`SLACK (error): ${err instanceof Error ? err.message : 'Unable to list channels.'}`);
      }
    }
  }

  if (wantsDiscord) {
    const dc = getDecryptedAccessToken(args.uid, 'discord');
    if (!dc.record || dc.expired || !dc.accessToken) {
      sections.push('DISCORD: Not connected or session expired. Direct the user to connect Discord in About & Integrations.');
    } else {
      queried.push('Discord');
      try {
        const guilds = await listDiscordGuilds(dc.accessToken);
        sections.push(
          guilds.length === 0
            ? 'DISCORD (live): Connected, no authorized servers found.'
            : `DISCORD (live authorized servers):\n${guilds.slice(0, 10).map((g) => `- ${g.name} (${g.id})`).join('\n')}`
        );
      } catch (err) {
        sections.push(`DISCORD (error): ${err instanceof Error ? err.message : 'Unable to list servers.'}`);
      }
    }
  }

  return {
    contextBlock: sections.join('\n\n'),
    servicesQueried: queried,
  };
}
