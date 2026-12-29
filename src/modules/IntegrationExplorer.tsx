import React, { useState } from 'react';
import {
  Calendar,
  ExternalLink,
  FolderPlus,
  Github,
  HardDrive,
  Hash,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkCalendarFreeBusy,
  createGitHubApprovedIssue,
  createGmailDraftMessage,
  createGoogleCalendarEvent,
  createGoogleDriveFolder,
  deleteGoogleCalendarEvent,
  fetchCalendarEvents,
  fetchDiscordChannels,
  fetchDiscordGuilds,
  fetchDiscordMessages,
  fetchDriveFiles,
  fetchGitHubRepoDetails,
  fetchGitHubRepos,
  fetchGmailMessages,
  fetchSlackChannels,
  fetchSlackHistory,
  postDiscordApprovedMessage,
  postSlackApprovedMessage,
  previewGoogleDriveFile,
  sendGmailApprovedMessage,
  uploadGoogleDriveTextFile,
  IntegrationApiError,
} from '../lib/integrationsApi';
import {
  connectGoogleServicePopup,
  getGoogleWorkspaceSession,
  type GoogleServiceId,
} from '../lib/googleWorkspaceAuth';
import { useLifeOS } from '../context/LifeOSContext';

export type ExplorerService =
  | 'google_calendar'
  | 'gmail'
  | 'google_drive'
  | 'github'
  | 'slack'
  | 'discord';

interface Props {
  service: ExplorerService;
  onClose: () => void;
}

export const IntegrationExplorer: React.FC<Props> = ({ service, onClose }) => {
  const { timezone, showToast, logAuditEvent } = useLifeOS();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [queryText, setQueryText] = useState('');

  // Calendar state
  const [events, setEvents] = useState<Array<{ id: string; title: string; start: string; end: string; location: string; htmlLink: string }>>([]);
  const [newEvTitle, setNewEvTitle] = useState('');
  const [newEvStart, setNewEvStart] = useState('');
  const [newEvEnd, setNewEvEnd] = useState('');
  const [confirmDeleteEv, setConfirmDeleteEv] = useState<string | null>(null);
  const [confirmCreateEv, setConfirmCreateEv] = useState(false);
  const [availabilityMsg, setAvailabilityMsg] = useState<string | null>(null);

  // Gmail state
  const [messages, setMessages] = useState<Array<{ id: string; from: string; subject: string; date: string; snippet: string; unread: boolean }>>([]);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [confirmSendMail, setConfirmSendMail] = useState(false);

  // Drive state
  const [files, setFiles] = useState<Array<{ id: string; name: string; mimeType: string; isFolder: boolean; webViewLink: string }>>([]);
  const [folderName, setFolderName] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadBody, setUploadBody] = useState('');
  const [previewData, setPreviewData] = useState<{ name: string; content: string } | null>(null);

  // GitHub state
  const [repos, setRepos] = useState<Array<{ id: number; fullName: string; isPrivate: boolean; language: string; openIssues: number; url: string }>>([]);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [repoDetails, setRepoDetails] = useState<{
    issues: Array<{ number: number; title: string; url: string }>;
    pulls: Array<{ number: number; title: string; url: string }>;
    commits: Array<{ sha: string; message: string; author: string; url: string }>;
  } | null>(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueBody, setIssueBody] = useState('');
  const [confirmIssue, setConfirmIssue] = useState(false);

  // Slack state
  const [slackChannels, setSlackChannels] = useState<Array<{ id: string; name: string; members: number }>>([]);
  const [selectedSlackChannel, setSelectedSlackChannel] = useState<string | null>(null);
  const [slackMsgs, setSlackMsgs] = useState<Array<{ ts: string; user: string; text: string }>>([]);
  const [slackDraft, setSlackDraft] = useState('');
  const [confirmSlack, setConfirmSlack] = useState(false);

  // Discord state
  const [guilds, setGuilds] = useState<Array<{ id: string; name: string }>>([]);
  const [botConfigured, setBotConfigured] = useState(false);
  const [discordChannels, setDiscordChannels] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedDiscordChannel, setSelectedDiscordChannel] = useState<string | null>(null);
  const [discordMsgs, setDiscordMsgs] = useState<Array<{ id: string; author: string; content: string; timestamp: string }>>([]);
  const [discordDraft, setDiscordDraft] = useState('');
  const [confirmDiscord, setConfirmDiscord] = useState(false);

  const isGoogleService =
    service === 'google_calendar' || service === 'gmail' || service === 'google_drive';

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setNeedsGoogleAuth(false);
    setLoading(true);
    try {
      await fn();
    } catch (err) {
      if (err instanceof IntegrationApiError && (err.status === 401 || err.status === 403) && isGoogleService) {
        setNeedsGoogleAuth(true);
      }
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReconnectGoogle = async () => {
    if (!isGoogleService) return;
    setConnectingGoogle(true);
    setError(null);
    try {
      await connectGoogleServicePopup(service as GoogleServiceId);
      setNeedsGoogleAuth(false);
      showToast('Google authorization updated.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    } finally {
      setConnectingGoogle(false);
    }
  };

  const googleTokenMissing = isGoogleService && !getGoogleWorkspaceSession(service as GoogleServiceId).accessToken;

  const titleMap: Record<ExplorerService, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
    google_calendar: { label: 'Google Calendar Explorer', icon: Calendar },
    gmail: { label: 'Gmail Inbox Explorer', icon: Mail },
    google_drive: { label: 'Google Drive Explorer', icon: HardDrive },
    github: { label: 'GitHub Workspace Explorer', icon: Github },
    slack: { label: 'Slack Workspace Explorer', icon: Hash },
    discord: { label: 'Discord Server Explorer', icon: MessageSquare },
  };
  const Icon = titleMap[service].icon;

  return (
    <div className="glass-elevated rounded-2xl p-5 space-y-4 border border-cyan-400/25">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-cyan-400" />
          <h3 className="font-display text-base font-semibold">{titleMap[service].label}</h3>
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>

      {(error || googleTokenMissing || needsGoogleAuth) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
          <span>
            {error ||
              `No active access token for ${titleMap[service].label.replace(' Explorer', '')}. Connect Google to load live data.`}
          </span>
          {isGoogleService && (
            <button
              type="button"
              onClick={() => void handleReconnectGoogle()}
              disabled={connectingGoogle}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50"
            >
              {connectingGoogle && <Loader2 className="h-3 w-3 animate-spin" />}
              Connect Google
            </button>
          )}
        </div>
      )}

      {/* GOOGLE CALENDAR */}
      {service === 'google_calendar' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search events (optional)"
              className="glass-input flex-1 rounded-lg px-3 py-2"
            />
            <button
              onClick={() =>
                void run(async () => {
                  const res = await fetchCalendarEvents(queryText || undefined);
                  setEvents(res.events);
                })
              }
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Load Events
            </button>
            <button
              onClick={() =>
                void run(async () => {
                  const start = new Date();
                  const end = new Date(Date.now() + 24 * 60 * 60 * 1000);
                  const res = await checkCalendarFreeBusy(start.toISOString(), end.toISOString());
                  setAvailabilityMsg(
                    res.available
                      ? 'Next 24 hours are completely open on your primary calendar.'
                      : `${res.busySlots.length} busy block(s) found in the next 24 hours.`
                  );
                })
              }
              className="rounded-lg border border-white/15 px-3 py-2 text-slate-200"
            >
              Check Next 24h Availability
            </button>
          </div>
          {availabilityMsg && <p className="text-emerald-300">{availabilityMsg}</p>}
          <div className="max-h-52 space-y-2 overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/40 p-3">
                <div>
                  <p className="font-medium text-slate-100">{ev.title}</p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">
                    {ev.start} → {ev.end} {ev.location ? `· ${ev.location}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {ev.htmlLink && (
                    <a href={ev.htmlLink} target="_blank" rel="noopener noreferrer" className="text-cyan-300">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {confirmDeleteEv === ev.id ? (
                    <div className="flex gap-1">
                      <button
                        onClick={() =>
                          void run(async () => {
                            await deleteGoogleCalendarEvent(ev.id);
                            setEvents((p) => p.filter((x) => x.id !== ev.id));
                            setConfirmDeleteEv(null);
                            showToast('Event deleted from Google Calendar.', 'info');
                            void logAuditEvent({ action: 'tool_executed', summary: `Deleted calendar event: ${ev.title}` });
                          })
                        }
                        className="rounded bg-rose-500 px-2 py-0.5 text-[10px] text-white"
                      >
                        Delete
                      </button>
                      <button onClick={() => setConfirmDeleteEv(null)} className="rounded border border-white/20 px-2 py-0.5 text-[10px]">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmDeleteEv(ev.id)} className="text-rose-300/80 hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3 space-y-2">
            <p className="font-semibold text-cyan-200">Create Calendar Event (Confirmation Required)</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input value={newEvTitle} onChange={(e) => setNewEvTitle(e.target.value)} placeholder="Event title" className="glass-input rounded-lg px-3 py-1.5" />
              <input type="datetime-local" value={newEvStart} onChange={(e) => setNewEvStart(e.target.value)} className="glass-input rounded-lg px-3 py-1.5" />
              <input type="datetime-local" value={newEvEnd} onChange={(e) => setNewEvEnd(e.target.value)} className="glass-input rounded-lg px-3 py-1.5" />
            </div>
            {!confirmCreateEv ? (
              <button
                onClick={() => newEvTitle && newEvStart && newEvEnd && setConfirmCreateEv(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Review & Create
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-amber-200">Add &ldquo;{newEvTitle}&rdquo; to your primary Google Calendar?</span>
                <button
                  onClick={() =>
                    void run(async () => {
                      await createGoogleCalendarEvent({
                        title: newEvTitle,
                        startDateTime: new Date(newEvStart).toISOString(),
                        endDateTime: new Date(newEvEnd).toISOString(),
                        timeZone: timezone,
                      });
                      setNewEvTitle('');
                      setNewEvStart('');
                      setNewEvEnd('');
                      setConfirmCreateEv(false);
                      showToast('Google Calendar event created.', 'success');
                      const refreshed = await fetchCalendarEvents();
                      setEvents(refreshed.events);
                    })
                  }
                  className="rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950"
                >
                  Confirm Create
                </button>
                <button onClick={() => setConfirmCreateEv(false)} className="rounded border border-white/20 px-2.5 py-1">Cancel</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GMAIL */}
      {service === 'gmail' && (
        <div className="space-y-4 text-xs">
          <div className="flex gap-2">
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search Gmail (e.g. from:team subject:report)"
              className="glass-input flex-1 rounded-lg px-3 py-2"
            />
            <button
              onClick={() =>
                void run(async () => {
                  const res = await fetchGmailMessages(queryText || undefined);
                  setMessages(res.messages);
                })
              }
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
            >
              <Search className="h-3.5 w-3.5" /> Search Inbox
            </button>
          </div>
          <div className="max-h-52 space-y-2 overflow-y-auto">
            {messages.map((m) => (
              <div key={m.id} className="rounded-xl border border-white/10 bg-slate-950/40 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-100">{m.subject}</p>
                  {m.unread && <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">Unread</span>}
                </div>
                <p className="text-[11px] text-cyan-300/90">{m.from}</p>
                <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">{m.snippet}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3 space-y-2">
            <p className="font-semibold text-cyan-200">Draft or Send Email (Requires Compose Permission)</p>
            <p className="text-[11px] text-amber-200/85">
              Currently authorized for read & search only (<code className="font-mono">gmail.readonly</code>). Saving drafts or sending emails requires granting compose permission.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={mailTo} onChange={(e) => setMailTo(e.target.value)} placeholder="recipient@example.com" className="glass-input rounded-lg px-3 py-1.5" />
              <input value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} placeholder="Subject" className="glass-input rounded-lg px-3 py-1.5" />
            </div>
            <textarea rows={3} value={mailBody} onChange={(e) => setMailBody(e.target.value)} placeholder="Email body..." className="glass-input w-full rounded-lg p-2.5" />
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  void run(async () => {
                    await createGmailDraftMessage({ to: mailTo, subject: mailSubject, body: mailBody });
                    showToast('Draft saved to Gmail.', 'success');
                  })
                }
                disabled={!mailTo || !mailSubject || !mailBody || loading}
                className="rounded-lg border border-cyan-400/35 px-3 py-1.5 text-cyan-200 disabled:opacity-40"
              >
                Save as Draft
              </button>
              {!confirmSendMail ? (
                <button
                  onClick={() => mailTo && mailSubject && mailBody && setConfirmSendMail(true)}
                  disabled={!mailTo || !mailSubject || !mailBody}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/80 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" /> Send Email
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-amber-200">Send to {mailTo}?</span>
                  <button
                    onClick={() =>
                      void run(async () => {
                        await sendGmailApprovedMessage({ to: mailTo, subject: mailSubject, body: mailBody });
                        setMailTo('');
                        setMailSubject('');
                        setMailBody('');
                        setConfirmSendMail(false);
                        showToast('Email sent via Gmail.', 'success');
                        void logAuditEvent({ action: 'tool_executed', summary: `Sent Gmail message to ${mailTo}` });
                      })
                    }
                    className="rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950"
                  >
                    Confirm Send
                  </button>
                  <button onClick={() => setConfirmSendMail(false)} className="rounded border border-white/20 px-2.5 py-1">Cancel</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GOOGLE DRIVE */}
      {service === 'google_drive' && (
        <div className="space-y-4 text-xs">
          <div className="flex gap-2">
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search Drive files by name..."
              className="glass-input flex-1 rounded-lg px-3 py-2"
            />
            <button
              onClick={() =>
                void run(async () => {
                  const res = await fetchDriveFiles(queryText || undefined);
                  setFiles(res.files);
                })
              }
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
            >
              <RefreshCw className="h-3.5 w-3.5" /> List Files
            </button>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto">
            {files.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-100">{f.name}</p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">{f.isFolder ? 'Folder' : f.mimeType}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!f.isFolder && (f.mimeType.startsWith('text/') || f.mimeType === 'application/vnd.google-apps.document') && (
                    <button
                      onClick={() =>
                        void run(async () => {
                          const p = await previewGoogleDriveFile(f.id, f.mimeType);
                          setPreviewData({ name: f.name, content: p.content });
                        })
                      }
                      className="text-cyan-300 underline"
                    >
                      Preview
                    </button>
                  )}
                  {f.webViewLink && (
                    <a href={f.webViewLink} target="_blank" rel="noopener noreferrer" className="text-cyan-300">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
          {previewData && (
            <div className="rounded-xl border border-cyan-400/25 bg-slate-950/60 p-3 space-y-1">
              <div className="flex justify-between">
                <p className="font-semibold text-cyan-200">Preview: {previewData.name}</p>
                <button onClick={() => setPreviewData(null)} className="text-xs text-[var(--text-muted)]">Close</button>
              </div>
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] text-slate-200">{previewData.content}</pre>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3 space-y-2">
              <p className="font-semibold text-cyan-200">New Folder</p>
              <div className="flex gap-2">
                <input value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="Folder name" className="glass-input flex-1 rounded-lg px-2.5 py-1.5" />
                <button
                  onClick={() =>
                    void run(async () => {
                      await createGoogleDriveFolder(folderName);
                      setFolderName('');
                      showToast('Folder created in Drive.', 'success');
                      const res = await fetchDriveFiles();
                      setFiles(res.files);
                    })
                  }
                  disabled={!folderName.trim() || loading}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-40"
                >
                  <FolderPlus className="h-3.5 w-3.5" /> Create
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/35 p-3 space-y-2">
              <p className="font-semibold text-cyan-200">Upload Text File</p>
              <input value={uploadName} onChange={(e) => setUploadName(e.target.value)} placeholder="notes.txt" className="glass-input w-full rounded-lg px-2.5 py-1.5" />
              <textarea rows={2} value={uploadBody} onChange={(e) => setUploadBody(e.target.value)} placeholder="File contents..." className="glass-input w-full rounded-lg p-2" />
              <button
                onClick={() =>
                  void run(async () => {
                    await uploadGoogleDriveTextFile({ name: uploadName, content: uploadBody });
                    setUploadName('');
                    setUploadBody('');
                    showToast('File uploaded to Google Drive.', 'success');
                    const res = await fetchDriveFiles();
                    setFiles(res.files);
                  })
                }
                disabled={!uploadName.trim() || !uploadBody.trim() || loading}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-40"
              >
                Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GITHUB */}
      {service === 'github' && (
        <div className="space-y-4 text-xs">
          <button
            onClick={() =>
              void run(async () => {
                const res = await fetchGitHubRepos();
                setRepos(res.repos);
              })
            }
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Load Authorized Repositories
          </button>
          <div className="grid gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto">
            {repos.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setSelectedRepo(r.fullName);
                  void run(async () => {
                    const details = await fetchGitHubRepoDetails(r.fullName);
                    setRepoDetails(details);
                  });
                }}
                className={`rounded-xl border p-3 text-left ${selectedRepo === r.fullName ? 'border-cyan-400 bg-cyan-500/15' : 'border-white/10 bg-slate-950/40'}`}
              >
                <p className="font-semibold text-slate-100">{r.fullName}</p>
                <p className="text-[10px] font-mono text-[var(--text-muted)]">
                  {r.isPrivate ? 'Private' : 'Public'} · {r.language} · {r.openIssues} issues
                </p>
              </button>
            ))}
          </div>
          {selectedRepo && repoDetails && (
            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3 space-y-3">
              <p className="font-semibold text-cyan-200">{selectedRepo} Activity</p>
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <p className="font-mono text-[10px] text-[var(--text-muted)] mb-1">OPEN ISSUES ({repoDetails.issues.length})</p>
                  {repoDetails.issues.slice(0, 5).map((i) => (
                    <a key={i.number} href={i.url} target="_blank" rel="noopener noreferrer" className="block truncate py-0.5 text-cyan-200 hover:underline">
                      #{i.number} {i.title}
                    </a>
                  ))}
                </div>
                <div>
                  <p className="font-mono text-[10px] text-[var(--text-muted)] mb-1">PULL REQUESTS ({repoDetails.pulls.length})</p>
                  {repoDetails.pulls.slice(0, 5).map((p) => (
                    <a key={p.number} href={p.url} target="_blank" rel="noopener noreferrer" className="block truncate py-0.5 text-indigo-200 hover:underline">
                      #{p.number} {p.title}
                    </a>
                  ))}
                </div>
                <div>
                  <p className="font-mono text-[10px] text-[var(--text-muted)] mb-1">RECENT COMMITS</p>
                  {repoDetails.commits.slice(0, 5).map((c) => (
                    <a key={c.sha} href={c.url} target="_blank" rel="noopener noreferrer" className="block truncate py-0.5 text-slate-300 hover:underline">
                      <span className="font-mono text-cyan-400">{c.sha}</span> {c.message}
                    </a>
                  ))}
                </div>
              </div>
              <div className="border-t border-white/10 pt-3 space-y-2">
                <p className="font-semibold">Create Issue (Confirmation Required)</p>
                <input value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} placeholder="Issue title" className="glass-input w-full rounded-lg px-3 py-1.5" />
                <textarea rows={2} value={issueBody} onChange={(e) => setIssueBody(e.target.value)} placeholder="Details (optional)" className="glass-input w-full rounded-lg p-2" />
                {!confirmIssue ? (
                  <button onClick={() => issueTitle && setConfirmIssue(true)} className="rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950">Review & Create Issue</button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-amber-200">Open issue in {selectedRepo}?</span>
                    <button
                      onClick={() =>
                        void run(async () => {
                          await createGitHubApprovedIssue(selectedRepo, issueTitle, issueBody);
                          setIssueTitle('');
                          setIssueBody('');
                          setConfirmIssue(false);
                          showToast('GitHub issue created.', 'success');
                        })
                      }
                      className="rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950"
                    >
                      Confirm
                    </button>
                    <button onClick={() => setConfirmIssue(false)} className="rounded border border-white/20 px-2.5 py-1">Cancel</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SLACK */}
      {service === 'slack' && (
        <div className="space-y-4 text-xs">
          <button
            onClick={() =>
              void run(async () => {
                const res = await fetchSlackChannels();
                setSlackChannels(res.channels);
              })
            }
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Load Authorized Channels
          </button>
          <div className="flex flex-wrap gap-2">
            {slackChannels.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setSelectedSlackChannel(c.id);
                  void run(async () => {
                    const hist = await fetchSlackHistory(c.id);
                    setSlackMsgs(hist.messages);
                  });
                }}
                className={`rounded-lg border px-3 py-1.5 ${selectedSlackChannel === c.id ? 'border-cyan-400 bg-cyan-500/20' : 'border-white/15 bg-slate-950/40'}`}
              >
                #{c.name}
              </button>
            ))}
          </div>
          {selectedSlackChannel && (
            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3 space-y-2">
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {slackMsgs.map((m) => (
                  <p key={m.ts} className="text-[11px] text-slate-200">
                    <span className="font-mono text-cyan-400">{m.user}:</span> {m.text}
                  </p>
                ))}
              </div>
              <div className="flex gap-2 pt-2 border-t border-white/10">
                <input value={slackDraft} onChange={(e) => setSlackDraft(e.target.value)} placeholder="Draft Slack message..." className="glass-input flex-1 rounded-lg px-3 py-1.5" />
                {!confirmSlack ? (
                  <button onClick={() => slackDraft && setConfirmSlack(true)} className="rounded-lg bg-amber-500/80 px-3 py-1.5 font-semibold text-slate-950">Send</button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        void run(async () => {
                          await postSlackApprovedMessage(selectedSlackChannel, slackDraft);
                          setSlackDraft('');
                          setConfirmSlack(false);
                          showToast('Slack message sent.', 'success');
                        })
                      }
                      className="rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950"
                    >
                      Confirm
                    </button>
                    <button onClick={() => setConfirmSlack(false)} className="rounded border border-white/20 px-2 py-1">Cancel</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* DISCORD */}
      {service === 'discord' && (
        <div className="space-y-4 text-xs">
          <button
            onClick={() =>
              void run(async () => {
                const res = await fetchDiscordGuilds();
                setGuilds(res.guilds);
                setBotConfigured(res.botConfigured);
              })
            }
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/35 px-3 py-2 text-cyan-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Load Authorized Servers
          </button>
          {guilds.length > 0 && !botConfigured && (
            <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-amber-200">
              Your servers are loaded via OAuth. To read channel messages or send replies, configure <code className="font-mono">DISCORD_BOT_TOKEN</code> in server secrets and invite your bot with View Channels / Send Messages permissions.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {guilds.map((g) => (
              <button
                key={g.id}
                onClick={() =>
                  void run(async () => {
                    const res = await fetchDiscordChannels(g.id);
                    setDiscordChannels(res.channels);
                  })
                }
                className="rounded-lg border border-white/15 bg-slate-950/40 px-3 py-1.5"
              >
                {g.name}
              </button>
            ))}
          </div>
          {discordChannels.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {discordChannels.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedDiscordChannel(c.id);
                    void run(async () => {
                      const res = await fetchDiscordMessages(c.id);
                      setDiscordMsgs(res.messages);
                    });
                  }}
                  className={`rounded-lg border px-2.5 py-1 ${selectedDiscordChannel === c.id ? 'border-cyan-400 bg-cyan-500/20' : 'border-white/10'}`}
                >
                  #{c.name}
                </button>
              ))}
            </div>
          )}
          {selectedDiscordChannel && (
            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3 space-y-2">
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {discordMsgs.map((m) => (
                  <p key={m.id} className="text-[11px] text-slate-200">
                    <span className="font-mono text-indigo-300">{m.author}:</span> {m.content}
                  </p>
                ))}
              </div>
              <div className="flex gap-2 pt-2 border-t border-white/10">
                <input value={discordDraft} onChange={(e) => setDiscordDraft(e.target.value)} placeholder="Draft Discord message..." className="glass-input flex-1 rounded-lg px-3 py-1.5" />
                {!confirmDiscord ? (
                  <button onClick={() => discordDraft && setConfirmDiscord(true)} className="rounded-lg bg-amber-500/80 px-3 py-1.5 font-semibold text-slate-950">Send</button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        void run(async () => {
                          await postDiscordApprovedMessage(selectedDiscordChannel, discordDraft);
                          setDiscordDraft('');
                          setConfirmDiscord(false);
                          showToast('Discord message sent.', 'success');
                        })
                      }
                      className="rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950"
                    >
                      Confirm
                    </button>
                    <button onClick={() => setConfirmDiscord(false)} className="rounded border border-white/20 px-2 py-1">Cancel</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
