import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Code,
  Database,
  ExternalLink,
  Github,
  Globe,
  HardDrive,
  Hash,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlink,
  User as UserIcon,
} from 'lucide-react';
import {
  DEVELOPER_PROFILE,
  DEVELOPMENT_TIMELINE,
} from '../config/developerCredits';
import { useLifeOS } from '../context/LifeOSContext';
import {
  clearGoogleWorkspaceToken,
  connectGoogleWorkspacePopup,
  getGoogleWorkspaceSession,
  subscribeWorkspaceToken,
} from '../lib/googleWorkspaceAuth';
import {
  disconnectThirdPartyProvider,
  fetchIntegrationsStatus,
  fetchThirdPartyOAuthUrl,
  verifyGoogleWorkspaceToken,
  type IntegrationStatusKind,
  type IntegrationsOverviewResponse,
  type ThirdPartyProviderId,
} from '../lib/integrationsApi';
import { IntegrationExplorer, type ExplorerService } from './IntegrationExplorer';

const STATUS_STYLES: Record<IntegrationStatusKind, string> = {
  Connected: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  Connecting: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/30',
  'Not Connected': 'bg-slate-800/80 text-[var(--text-muted)] border-white/10',
  Expired: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  Error: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
  'Permission Required': 'bg-orange-500/20 text-orange-200 border-orange-400/30',
};

function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

interface AboutIntegrationsViewProps {
  onReplayIntro?: () => void;
}

export const AboutIntegrationsView: React.FC<AboutIntegrationsViewProps> = ({ onReplayIntro }) => {
  const { user, showToast, logAuditEvent } = useLifeOS();
  const [overview, setOverview] = useState<IntegrationsOverviewResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Google Workspace live verified state (in-memory only!)
  const [wsEmail, setWsEmail] = useState<string | null>(null);
  const [wsLastSync, setWsLastSync] = useState<string | null>(null);
  const [wsScopes, setWsScopes] = useState<string[]>([]);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsConnecting, setWsConnecting] = useState(false);
  const [wsStatuses, setWsStatuses] = useState<{
    google_calendar: IntegrationStatusKind;
    gmail: IntegrationStatusKind;
    google_drive: IntegrationStatusKind;
  }>({
    google_calendar: 'Not Connected',
    gmail: 'Not Connected',
    google_drive: 'Not Connected',
  });

  const [connecting3p, setConnecting3p] = useState<ThirdPartyProviderId | null>(null);
  const [error3p, setError3p] = useState<Partial<Record<ThirdPartyProviderId, string>>>({});
  const [activeExplorer, setActiveExplorer] = useState<ExplorerService | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const refreshOverview = useCallback(async () => {
    if (!user) return;
    setLoadingStatus(true);
    try {
      const data = await fetchIntegrationsStatus();
      setOverview(data);
    } catch {
      // Keep honest state
    } finally {
      setLoadingStatus(false);
    }
  }, [user]);

  const verifyGoogleLive = useCallback(async () => {
    const sess = getGoogleWorkspaceSession();
    if (!sess.accessToken) {
      setWsStatuses({
        google_calendar: sess.expired ? 'Expired' : 'Not Connected',
        gmail: sess.expired ? 'Expired' : 'Not Connected',
        google_drive: sess.expired ? 'Expired' : 'Not Connected',
      });
      setWsEmail(null);
      setWsScopes([]);
      return;
    }
    try {
      const res = await verifyGoogleWorkspaceToken();
      if (res.valid) {
        setWsStatuses(res.services);
        setWsEmail(res.email || sess.email);
        setWsScopes(res.scopes);
        setWsLastSync(res.lastSyncedAt);
        setWsError(null);
      } else {
        setWsStatuses({
          google_calendar: 'Expired',
          gmail: 'Expired',
          google_drive: 'Expired',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setWsError(msg);
      setWsStatuses({
        google_calendar: 'Error',
        gmail: 'Error',
        google_drive: 'Error',
      });
    }
  }, []);

  useEffect(() => {
    void refreshOverview();
    void verifyGoogleLive();
    const unsub = subscribeWorkspaceToken(() => {
      void verifyGoogleLive();
    });
    return () => {
      unsub();
      stopPolling();
    };
  }, [refreshOverview, verifyGoogleLive]);

  // Listen for same-origin postMessage from 3P OAuth popup
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      const data = event.data as { type?: string; provider?: ThirdPartyProviderId; error?: string };
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting3p(null);
        if (data.provider) {
          setError3p((p) => ({ ...p, [data.provider!]: undefined }));
          void logAuditEvent({ action: 'tool_executed', summary: `Connected ${data.provider} via OAuth` });
        }
        showToast(`${data.provider ?? 'Integration'} connected successfully.`, 'success');
        void refreshOverview();
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting3p(null);
        if (data.provider) {
          setError3p((p) => ({ ...p, [data.provider!]: data.error || 'Authorization failed.' }));
        }
        showToast(data.error || 'OAuth authorization failed.', 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [logAuditEvent, refreshOverview, showToast]);

  const handleConnectGoogle = async () => {
    setWsConnecting(true);
    setWsError(null);
    try {
      await connectGoogleWorkspacePopup();
      await verifyGoogleLive();
      showToast('Google Workspace connected & verified.', 'success');
      void logAuditEvent({ action: 'tool_executed', summary: 'Connected Google Calendar, Gmail, and Google Drive' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Workspace sign-in cancelled.';
      setWsError(msg);
      showToast(msg, 'error');
    } finally {
      setWsConnecting(false);
    }
  };

  const handleDisconnectGoogle = () => {
    clearGoogleWorkspaceToken();
    setWsStatuses({
      google_calendar: 'Not Connected',
      gmail: 'Not Connected',
      google_drive: 'Not Connected',
    });
    setWsEmail(null);
    setWsScopes([]);
    setWsLastSync(null);
    if (activeExplorer === 'google_calendar' || activeExplorer === 'gmail' || activeExplorer === 'google_drive') {
      setActiveExplorer(null);
    }
    showToast('Google Workspace disconnected from this session.', 'info');
  };

  const handleConnect3P = async (provider: ThirdPartyProviderId) => {
    setConnecting3p(provider);
    setError3p((p) => ({ ...p, [provider]: undefined }));
    try {
      const { url } = await fetchThirdPartyOAuthUrl(provider);
      const popup = window.open(url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setConnecting3p(null);
        const msg = 'Popup blocked by browser. Allow popups to connect your account.';
        setError3p((p) => ({ ...p, [provider]: msg }));
        showToast(msg, 'error');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting3p(null);
        void refreshOverview();
      }, 500);
    } catch (err) {
      setConnecting3p(null);
      const msg = err instanceof Error ? err.message : 'Unable to start OAuth flow.';
      setError3p((p) => ({ ...p, [provider]: msg }));
      showToast(msg, 'error');
    }
  };

  const handleDisconnect3P = async (provider: ThirdPartyProviderId) => {
    try {
      await disconnectThirdPartyProvider(provider);
      if (activeExplorer === provider) setActiveExplorer(null);
      showToast(`${provider} disconnected.`, 'info');
      await refreshOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Disconnect failed.', 'error');
    }
  };

  const callbackDisplay = `${window.location.origin}/auth/callback`;

  const googleCards: Array<{
    id: 'google_calendar' | 'gmail' | 'google_drive';
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    perms: string;
  }> = [
    { id: 'google_calendar', name: 'Google Calendar', icon: Calendar, perms: 'Events CRUD & availability check' },
    { id: 'gmail', name: 'Gmail', icon: Mail, perms: 'Read, search, drafts & approved send' },
    { id: 'google_drive', name: 'Google Drive', icon: HardDrive, perms: 'List, search, folders, upload & preview' },
  ];

  const thirdPartyCards: Array<{
    id: ThirdPartyProviderId;
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    perms: string;
  }> = [
    { id: 'github', name: 'GitHub', icon: Github, perms: 'Repos, issues, PRs & commits' },
    { id: 'slack', name: 'Slack', icon: Hash, perms: 'Workspaces, channels, history & post' },
    { id: 'discord', name: 'Discord', icon: MessageSquare, perms: 'Servers + optional bot channel access' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero */}
      <div className="glass-elevated flex flex-col items-center gap-6 rounded-3xl p-8 text-center sm:flex-row sm:text-left">
        <img src="/icon.svg" alt="LifeOS" className="h-20 w-20 shrink-0 rounded-2xl border border-cyan-400/30 shadow-lg" />
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-[0.24em] text-cyan-400">VERSION 3.1.0</p>
          <h1 className="font-display text-3xl font-bold">LIFEOS</h1>
          <p className="text-base text-[var(--text-primary)]">
            Your Personal AI-Powered Life Operating System
          </p>
          <p className="font-mono text-sm text-cyan-300">Developed by Manas Punetha</p>
          <p className="max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
            Your life. Organized. Understood. Optimized. LifeOS unifies personal productivity,
            adaptive learning, safe fitness, balanced nutrition, private journaling, finance, and
            connected external tools around the LifeOS Intelligence Engine.
          </p>
        </div>
      </div>

      {/* Info Pillars */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <Sparkles className="h-5 w-5 text-cyan-400" />
          <h2 className="font-display text-base font-semibold">Intelligence Engine</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Centralized planning, tracking, recommendations, and reporting powered server-side by
            Google Gemini and deterministic analytics. Connected services always require explicit
            user approval before modifying or sending data.
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="font-display text-base font-semibold">Privacy & Youth Safety</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Every record is owner-isolated in Cloud Firestore. Google Workspace tokens stay strictly in
            memory (never localStorage), and third-party OAuth tokens are encrypted server-side.
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <Smartphone className="h-5 w-5 text-indigo-300" />
          <h2 className="font-display text-base font-semibold">PWA &amp; Android Roadmap</h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            LifeOS runs today as an installable Progressive Web App. A native Android APK is planned
            for future release and is not yet published.
          </p>
        </div>
      </div>

      {/* ABOUT THE DEVELOPER */}
      <section aria-labelledby="about-developer-heading" className="space-y-5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-cyan-400">
              Creator Profile
            </p>
            <h2
              id="about-developer-heading"
              className="mt-1 font-display text-2xl font-semibold tracking-tight text-white"
            >
              ABOUT THE DEVELOPER
            </h2>
          </div>
          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
            >
              <Play className="h-3.5 w-3.5" />
              Replay Startup Intro
            </button>
          )}
        </div>

        {/* Animated Cyan-Outlined Profile Card */}
        <div className="dev-card-glow shadow-[0_0_40px_rgba(34,211,238,0.08)]">
          <div className="rounded-[calc(1.5rem-1px)] bg-[#060d20]/95 p-6 backdrop-blur-2xl sm:p-8">
            <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
              {/* Circular Profile Photo Placeholder */}
              <div className="relative shrink-0">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-cyan-400/45 bg-gradient-to-br from-sky-500/20 via-[#08122b] to-indigo-500/20 shadow-[0_0_28px_rgba(34,211,238,0.18)] sm:h-32 sm:w-32">
                  {DEVELOPER_PROFILE.photoUrl ? (
                    <img
                      src={DEVELOPER_PROFILE.photoUrl}
                      alt={DEVELOPER_PROFILE.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-cyan-200">
                      <span className="font-display text-3xl font-semibold tracking-wider">
                        {DEVELOPER_PROFILE.initials}
                      </span>
                      <span className="mt-1 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">
                        <UserIcon className="h-2.5 w-2.5" /> Photo Slot
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bio & Vision */}
              <div className="min-w-0 flex-1 space-y-4 text-center md:text-left">
                <div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {DEVELOPER_PROFILE.name}
                  </h3>
                  <p className="mt-1 font-mono text-xs uppercase tracking-[0.2em] text-cyan-300">
                    {DEVELOPER_PROFILE.role}
                  </p>
                </div>

                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {DEVELOPER_PROFILE.biography}
                </p>

                <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.05] p-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-400">
                    Vision
                  </p>
                  <p className="mt-1.5 text-sm font-medium leading-relaxed text-cyan-100">
                    &ldquo;{DEVELOPER_PROFILE.vision}&rdquo;
                  </p>
                </div>

                {/* Optional Social Links (only real configured URLs render as active links) */}
                {(() => {
                  const activeLinks = DEVELOPER_PROFILE.socialLinks.filter((l) => l.url.trim().length > 0);
                  if (activeLinks.length === 0) {
                    return (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Social profile links can be added anytime in the developer configuration file. No placeholder links are shown.
                      </p>
                    );
                  }
                  return (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1 md:justify-start">
                      {activeLinks.map((link) => (
                        <a
                          key={link.id}
                          href={link.url.startsWith('http') || link.url.startsWith('mailto:') ? link.url : `https://${link.url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {link.label}
                        </a>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Inspiration & Development Timeline */}
            <div className="mt-7 grid gap-6 border-t border-white/[0.08] pt-6 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-5">
                <h4 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                  <Lightbulb className="h-4 w-4 text-cyan-400" />
                  What inspired LifeOS?
                </h4>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {DEVELOPER_PROFILE.inspiration}
                </p>
              </div>

              <div className="space-y-3 lg:col-span-7">
                <h4 className="font-display text-base font-semibold text-white">
                  Development Journey
                </h4>
                <ol className="relative space-y-4 border-l border-cyan-400/25 pl-5">
                  {DEVELOPMENT_TIMELINE.map((milestone) => (
                    <li key={milestone.version} className="relative">
                      <span
                        className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border border-cyan-300 bg-[#060d20] shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-[11px] font-semibold text-cyan-400">
                          {milestone.version}
                        </span>
                        <span className="text-sm font-medium text-slate-100">
                          {milestone.title}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {milestone.description}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* External Integrations Management Dashboard */}
      <div className="glass-panel rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-lg font-semibold">Connected Integrations Dashboard</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Live verified statuses only — a service displays Connected only after real authorization succeeds.
            </p>
          </div>
          <button
            onClick={() => {
              void refreshOverview();
              void verifyGoogleLive();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:bg-white/5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Refresh & Verify
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {/* Google Workspace Cards */}
          {googleCards.map((card) => {
            const status: IntegrationStatusKind = wsConnecting ? 'Connecting' : wsStatuses[card.id];
            const Icon = card.icon;
            return (
              <div key={card.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-slate-950/40 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-cyan-300" />
                      <p className="text-sm font-semibold">{card.name}</p>
                    </div>
                    <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_STYLES[status]}`}>
                      {status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">{card.perms}</p>
                  {wsEmail && status === 'Connected' && (
                    <p className="text-[11px] text-emerald-300 truncate">Account: {wsEmail}</p>
                  )}
                  {wsLastSync && status === 'Connected' && (
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      Last verified: {new Date(wsLastSync).toLocaleTimeString()}
                    </p>
                  )}
                  {wsScopes.length > 0 && status === 'Connected' && (
                    <p className="font-mono text-[10px] text-cyan-300/80">
                      {wsScopes.filter((s) => s.includes(card.id === 'google_calendar' ? 'calendar' : card.id === 'gmail' ? 'gmail' : 'drive')).length} active permission scope(s)
                    </p>
                  )}
                  {wsError && status !== 'Connected' && (
                    <p className="text-[11px] text-rose-300">{wsError}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5 text-xs">
                  {status === 'Connected' ? (
                    <>
                      <button
                        onClick={() => setActiveExplorer(card.id)}
                        className="rounded-lg bg-cyan-500/20 border border-cyan-400/30 px-2.5 py-1 text-cyan-200 hover:bg-cyan-500/30"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => void handleConnectGoogle()}
                        className="rounded-lg border border-white/15 px-2.5 py-1 text-slate-200"
                      >
                        Reconnect
                      </button>
                      <button
                        onClick={handleDisconnectGoogle}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 px-2.5 py-1 text-rose-300"
                      >
                        <Unlink className="h-3 w-3" /> Disconnect
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => void handleConnectGoogle()}
                      disabled={wsConnecting}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-50"
                    >
                      {wsConnecting && <Loader2 className="h-3 w-3 animate-spin" />}
                      {status === 'Expired' ? 'Reconnect Google' : 'Connect Google'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Third-Party OAuth Cards */}
          {thirdPartyCards.map((card) => {
            const info = overview?.thirdParty[card.id];
            const status: IntegrationStatusKind =
              connecting3p === card.id ? 'Connecting' : info?.status ?? 'Not Connected';
            const localErr = error3p[card.id] || info?.lastError;
            const Icon = card.icon;
            return (
              <div key={card.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-slate-950/40 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-indigo-300" />
                      <p className="text-sm font-semibold">{card.name}</p>
                    </div>
                    <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_STYLES[status]}`}>
                      {status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">{card.perms}</p>
                  {info?.accountLabel && (
                    <p className="text-[11px] text-emerald-300 truncate">Account: {info.accountLabel}</p>
                  )}
                  {info?.lastSyncedAt && status === 'Connected' && (
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      Last synced: {new Date(info.lastSyncedAt).toLocaleTimeString()}
                    </p>
                  )}
                  {info && info.scopes.length > 0 && (
                    <p className="font-mono text-[10px] text-indigo-300/80">
                      Permissions: {info.scopes.slice(0, 3).join(', ')}
                    </p>
                  )}
                  {localErr && status !== 'Connected' && (
                    <p className="text-[11px] text-amber-200/90">{localErr}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5 text-xs">
                  {status === 'Connected' ? (
                    <>
                      <button
                        onClick={() => setActiveExplorer(card.id)}
                        className="rounded-lg bg-indigo-500/20 border border-indigo-400/30 px-2.5 py-1 text-indigo-200"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => void handleConnect3P(card.id)}
                        className="rounded-lg border border-white/15 px-2.5 py-1 text-slate-200"
                      >
                        Reconnect
                      </button>
                      <button
                        onClick={() => void handleDisconnect3P(card.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 px-2.5 py-1 text-rose-300"
                      >
                        <Unlink className="h-3 w-3" /> Disconnect
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => void handleConnect3P(card.id)}
                      disabled={connecting3p === card.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                    >
                      {connecting3p === card.id && <Loader2 className="h-3 w-3 animate-spin" />}
                      {status === 'Expired' ? `Reconnect ${card.name}` : `Connect ${card.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Cloud Firestore & Authentication */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4 md:col-span-2 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-400" />
                <p className="text-sm font-semibold">Cloud Firestore & Firebase Authentication</p>
                <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_STYLES.Connected}`}>
                  Connected
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Owner-isolated rules active
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Signed in as <span className="font-mono text-emerald-200">{overview?.firebase.accountLabel || user?.email || 'Authenticated user'}</span>. All personal data, conversations, and audit logs are strictly isolated per user account.
            </p>
          </div>
        </div>

        {/* Active Interactive Explorer */}
        {activeExplorer && (
          <IntegrationExplorer service={activeExplorer} onClose={() => setActiveExplorer(null)} />
        )}
      </div>

      {/* Deployment & OAuth Setup Reference (no secret inputs!) */}
      <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2">
          <ExternalLink className="h-4 w-4 text-cyan-400" />
          <h2 className="font-display text-base font-semibold">Deployment & OAuth Configuration</h2>
        </div>
        <p className="text-[var(--text-secondary)]">
          Third-party OAuth (GitHub, Slack, Discord) uses a shared server-side callback route. Register this URL in each provider dashboard:
        </p>
        <p className="rounded-lg border border-cyan-400/20 bg-slate-950/60 px-3 py-2 font-mono text-[11px] text-cyan-300 select-all">
          {callbackDisplay}
        </p>
        <p className="text-[var(--text-muted)]">
          For Netlify deployments of optional third-party OAuth integrations, deploy the Express backend as a Node service (or serverless adapter) and configure
          <code className="mx-1 font-mono text-slate-300">GITHUB_CLIENT_ID</code>,
          <code className="mx-1 font-mono text-slate-300">GITHUB_CLIENT_SECRET</code>,
          <code className="mx-1 font-mono text-slate-300">SLACK_CLIENT_ID</code>,
          <code className="mx-1 font-mono text-slate-300">SLACK_CLIENT_SECRET</code>,
          <code className="mx-1 font-mono text-slate-300">DISCORD_CLIENT_ID</code>,
          <code className="mx-1 font-mono text-slate-300">DISCORD_CLIENT_SECRET</code>, and optional
          <code className="mx-1 font-mono text-slate-300">DISCORD_BOT_TOKEN</code> on your backend host.
        </p>
      </div>

      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-2">
          <Code className="h-4 w-4 text-cyan-400" />
          <span>Contact & feedback: configure your support email in deployment settings.</span>
        </div>
        <span className="font-mono text-cyan-300">LIFEOS v3.0 · Manas Punetha</span>
      </div>
    </div>
  );
};
