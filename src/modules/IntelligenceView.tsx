import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileBarChart2,
  FileText,
  Globe,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLifeOS } from '../context/LifeOSContext';
import {
  buildPeriodReport,
  computeEcosystemStats,
  generateDeterministicRecommendations,
  reportToMarkdown,
  tryAnswerLocally,
  type ReportPeriod,
} from '../lib/intelligenceEngine';
import {
  buildContextSnapshot,
  fetchProviderStatuses,
  runDailyBrief,
  runSchedulePlan,
  streamShauryaChat,
  testProviderConnection,
  type ProposedScheduleBlock,
} from '../shaurya/client/shauryaApi';
import {
  createGitHubApprovedIssue,
  createGmailDraftMessage,
  createGoogleCalendarEvent,
  createGoogleDriveFolder,
  postDiscordApprovedMessage,
  postSlackApprovedMessage,
  sendGmailApprovedMessage,
} from '../lib/integrationsApi';
import { getTodayIso } from '../lib/dates';
import type {
  ImageAttachment,
  MemoryCategory,
  ProposedAction,
  ProviderId,
  ProviderStatusInfo,
  SearchSource,
} from '../types/lifeos';

type IntelligenceTab = 'overview' | 'planner' | 'console' | 'recommendations' | 'reports' | 'engine';

interface ConsoleEntry {
  id: string;
  role: 'user' | 'engine';
  content: string;
  sourceLabel: string;
  timestamp: string;
  sources?: SearchSource[];
  proposedAction?: ProposedAction | null;
  actionStatus?: 'pending' | 'executed' | 'dismissed' | 'failed';
  actionNote?: string;
}

const QUICK_COMMANDS = [
  'Plan my day.',
  'How many tasks are pending?',
  'Create a study routine.',
  'Show my weekly progress.',
  'Generate my monthly report.',
  'Which goals need attention?',
];

const EXTERNAL_ACTION_TYPES = new Set([
  'calendar_create_event',
  'gmail_create_draft',
  'gmail_send_email',
  'drive_create_folder',
  'github_create_issue',
  'slack_send_message',
  'discord_send_message',
]);

const MEMORY_CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'personal_preferences', label: 'Preferences' },
  { id: 'daily_routines', label: 'Daily Routines' },
  { id: 'study_preferences', label: 'Study Style' },
  { id: 'goals', label: 'Goal Context' },
  { id: 'productivity_patterns', label: 'Focus Patterns' },
  { id: 'approved_facts', label: 'Approved Facts' },
];

export const IntelligenceView: React.FC = () => {
  const {
    profile,
    preferences,
    language,
    timezone,
    tasks,
    routines,
    habits,
    goals,
    subjects,
    studySessions,
    notes,
    events,
    journalEntries,
    workouts,
    mealLogs,
    alarms,
    gamingSessions,
    careLogs,
    projects,
    professionalItems,
    financeEntries,
    knowledgeDocs,
    memories,
    auditLogs,
    addTask,
    addRoutine,
    addEvent,
    addStudySession,
    addMemory,
    updateMemory,
    deleteMemory,
    savePreferences,
    logAuditEvent,
    executeProposedAction,
    showToast,
  } = useLifeOS();

  const [tab, setTab] = useState<IntelligenceTab>('overview');
  const [providers, setProviders] = useState<ProviderStatusInfo[]>([]);
  const [tools, setTools] = useState<Array<{ name: string; description: string; requiresConfirmation: boolean }>>([]);
  const [testingProvider, setTestingProvider] = useState<ProviderId | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Overview Daily Brief state
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [brief, setBrief] = useState<{
    headline: string;
    suggestions: string[];
    conflicts?: string[];
    provider: string;
    model: string;
  } | null>(null);

  // Smart Planner state
  const [planType, setPlanType] = useState<'daily' | 'weekly' | 'routine' | 'study'>('daily');
  const [planPrompt, setPlanPrompt] = useState('Organize my pending high-priority tasks and study goals into open time blocks today with short breaks.');
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planSummary, setPlanSummary] = useState<{
    title: string;
    summary: string;
    conflictsDetected: string[];
    notes: string[];
    provider: string;
    model: string;
  } | null>(null);
  const [proposedBlocks, setProposedBlocks] = useState<ProposedScheduleBlock[]>([]);
  const [savingPlan, setSavingPlan] = useState(false);

  // Command Console state
  const [consoleInput, setConsoleInput] = useState('');
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [consoleBusy, setConsoleBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [speechActive, setSpeechActive] = useState(false);
  const [voiceReadout, setVoiceReadout] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);

  // Reports state
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('weekly');

  // Memory form
  const [memContent, setMemContent] = useState('');
  const [memCategory, setMemCategory] = useState<MemoryCategory>('personal_preferences');
  const [memSensitive, setMemSensitive] = useState(false);

  const bundle = useMemo(
    () => ({
      timezone,
      profile,
      tasks,
      routines,
      habits,
      goals,
      subjects,
      studySessions,
      notes,
      events,
      journalEntries,
      workouts,
      mealLogs,
      alarms,
      gamingSessions,
      careLogs,
      projects,
      professionalItems,
      financeEntries,
      knowledgeDocs,
    }),
    [
      timezone,
      profile,
      tasks,
      routines,
      habits,
      goals,
      subjects,
      studySessions,
      notes,
      events,
      journalEntries,
      workouts,
      mealLogs,
      alarms,
      gamingSessions,
      careLogs,
      projects,
      professionalItems,
      financeEntries,
      knowledgeDocs,
    ]
  );

  const stats = useMemo(() => computeEcosystemStats(bundle), [bundle]);
  const recommendations = useMemo(() => generateDeterministicRecommendations(bundle, stats), [bundle, stats]);
  const activeReport = useMemo(() => buildPeriodReport(bundle, reportPeriod), [bundle, reportPeriod]);

  const contextSnapshot = useMemo(
    () =>
      buildContextSnapshot({
        timezone,
        profile,
        tasks,
        routines,
        habits,
        goals,
        subjects,
        studySessions,
        notes,
        events,
        workouts,
        meals: mealLogs,
        gamingSessions,
        projects,
        financeEntries,
        knowledgeDocs,
        journalCount: journalEntries.length,
        alarms,
        careLogs,
      }),
    [
      timezone,
      profile,
      tasks,
      routines,
      habits,
      goals,
      subjects,
      studySessions,
      notes,
      events,
      workouts,
      mealLogs,
      gamingSessions,
      projects,
      financeEntries,
      knowledgeDocs,
      journalEntries.length,
      alarms,
      careLogs,
    ]
  );

  const loadProviders = async () => {
    try {
      const res = await fetchProviderStatuses();
      setProviders(res.providers);
      setTools(res.tools);
    } catch {
      // Keep UI usable with deterministic local engine even if provider fetch fails
    }
  };

  useEffect(() => {
    void loadProviders();
  }, []);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [consoleEntries, streamingText]);

  const primaryProviderId: ProviderId = 'none';
  const primaryStatus = providers.find((p) => p.id === primaryProviderId) ?? providers[0];
  const aiConfigured = false;

  const handleTestProvider = async (providerId: ProviderId) => {
    setTestingProvider(providerId);
    setTestResult(null);
    try {
      const res = await testProviderConnection(
        providerId,
        providerId === primaryProviderId ? preferences?.primaryModel : undefined
      );
      if (res.connected) {
        setTestResult({
          ok: true,
          text: `${res.provider.toUpperCase()} (${res.model}) connected · ${res.latencyMs ?? 0}ms`,
        });
      } else {
        setTestResult({
          ok: false,
          text: res.error || 'Connection test failed.',
        });
      }
      await loadProviders();
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTestingProvider(null);
    }
  };

  const handleGenerateBrief = async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const res = await runDailyBrief(profile?.displayName || 'there', contextSnapshot, preferences, language);
      setBrief({
        headline: res.data.headline,
        suggestions: res.data.suggestions,
        conflicts: res.data.conflicts,
        provider: res.provider,
        model: res.model,
      });
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Could not generate AI daily brief.');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (!planPrompt.trim()) return;
    setPlanLoading(true);
    setPlanError(null);
    try {
      const res = await runSchedulePlan({
        goalPrompt: planPrompt.trim(),
        planType,
        timezone,
        language,
        contextSnapshot,
        prefs: preferences,
      });
      setPlanSummary({
        title: res.data.title,
        summary: res.data.summary,
        conflictsDetected: res.data.conflictsDetected ?? [],
        notes: res.data.notes ?? [],
        provider: res.provider,
        model: res.model,
      });
      setProposedBlocks(
        (res.data.blocks ?? []).map((b, idx) => ({
          ...b,
          id: `blk-${Date.now()}-${idx}`,
          selected: true,
        }))
      );
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Schedule planning failed.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleApproveAndSavePlan = async () => {
    const selected = proposedBlocks.filter((b) => b.selected && b.title.trim());
    if (selected.length === 0) {
      showToast('Select at least one block to save.', 'error');
      return;
    }
    setSavingPlan(true);
    let saved = 0;
    try {
      for (const b of selected) {
        if (b.targetModule === 'task') {
          await addTask({
            title: b.title.trim(),
            priority: b.priority,
            category: b.category || 'Personal',
            dueDate: b.date || getTodayIso(timezone),
            dueTime: b.startTime || undefined,
            description: b.reason || undefined,
            completed: false,
            source: 'shaurya',
          });
        } else if (b.targetModule === 'routine') {
          await addRoutine({
            title: b.title.trim(),
            category: b.category || 'Routine',
            startTime: b.startTime || '08:00',
            endTime: b.endTime || '09:00',
            days: [0, 1, 2, 3, 4, 5, 6],
            completedDates: [],
            notes: b.reason || undefined,
          });
        } else if (b.targetModule === 'study') {
          const [sh, sm] = (b.startTime || '09:00').split(':').map(Number);
          const [eh, em] = (b.endTime || '09:45').split(':').map(Number);
          const dur = Math.max(15, Math.min(240, eh * 60 + em - (sh * 60 + sm) || 45));
          await addStudySession({
            subjectId: subjects[0]?.id || 'general',
            subjectName: b.category || subjects[0]?.name || 'General Study',
            topic: b.title.trim(),
            date: b.date || getTodayIso(timezone),
            durationMinutes: dur,
            completed: false,
            notes: b.reason || undefined,
          });
        } else {
          await addEvent({
            title: b.title.trim(),
            date: b.date || getTodayIso(timezone),
            startTime: b.startTime || '09:00',
            endTime: b.endTime || '10:00',
            category: b.category || 'Focus',
            description: b.reason || undefined,
          });
        }
        saved += 1;
      }
      await logAuditEvent({
        action: 'tool_executed',
        summary: `Approved and saved ${saved} planned schedule block(s).`,
      });
      showToast(`Saved ${saved} approved schedule block(s) to LifeOS.`, 'success');
      setProposedBlocks((prev) => prev.filter((b) => !b.selected));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed while saving plan blocks.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const executeExternalAction = async (action: ProposedAction): Promise<string> => {
    const p = action.payload;
    if (action.type === 'calendar_create_event') {
      await createGoogleCalendarEvent({
        title: String(p.title ?? 'Event'),
        startDateTime: String(p.startDateTime ?? ''),
        endDateTime: String(p.endDateTime ?? ''),
        description: p.description ? String(p.description) : undefined,
        location: p.location ? String(p.location) : undefined,
      });
      return `Created Google Calendar event "${String(p.title ?? 'Event')}".`;
    }
    if (action.type === 'gmail_create_draft') {
      await createGmailDraftMessage({
        to: String(p.to ?? ''),
        subject: String(p.subject ?? ''),
        body: String(p.body ?? ''),
      });
      return `Saved Gmail draft to ${String(p.to ?? '')}.`;
    }
    if (action.type === 'gmail_send_email') {
      await sendGmailApprovedMessage({
        to: String(p.to ?? ''),
        subject: String(p.subject ?? ''),
        body: String(p.body ?? ''),
      });
      return `Sent email via Gmail to ${String(p.to ?? '')}.`;
    }
    if (action.type === 'drive_create_folder') {
      await createGoogleDriveFolder(String(p.name ?? 'New Folder'));
      return `Created Google Drive folder "${String(p.name ?? 'New Folder')}".`;
    }
    if (action.type === 'github_create_issue') {
      await createGitHubApprovedIssue(
        String(p.repo ?? ''),
        String(p.title ?? ''),
        p.body ? String(p.body) : undefined
      );
      return `Opened GitHub issue "${String(p.title ?? '')}" in ${String(p.repo ?? '')}.`;
    }
    if (action.type === 'slack_send_message') {
      await postSlackApprovedMessage(String(p.channelId ?? ''), String(p.text ?? ''));
      return 'Posted approved message to Slack.';
    }
    if (action.type === 'discord_send_message') {
      await postDiscordApprovedMessage(String(p.channelId ?? ''), String(p.content ?? ''));
      return 'Posted approved message to Discord.';
    }
    throw new Error(`Unsupported external action: ${action.type}`);
  };

  const handleActionDecision = async (entryId: string, action: ProposedAction, approve: boolean) => {
    if (!approve) {
      await logAuditEvent({ action: 'tool_denied', summary: `Declined proposed action: ${action.title}` });
      setConsoleEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, actionStatus: 'dismissed', actionNote: 'Cancelled by user.' } : e))
      );
      return;
    }
    try {
      const note = EXTERNAL_ACTION_TYPES.has(action.type)
        ? await executeExternalAction(action)
        : await executeProposedAction(action);
      await logAuditEvent({ action: 'tool_executed', summary: `Approved & executed: ${action.title}` });
      setConsoleEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, actionStatus: 'executed', actionNote: note } : e))
      );
      showToast(note, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setConsoleEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, actionStatus: 'failed', actionNote: msg } : e))
      );
      showToast(msg, 'error');
    }
  };

  const speakText = (text: string) => {
    if (!voiceReadout || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, '').slice(0, 600));
    window.speechSynthesis.speak(utter);
  };

  const handleRunCommand = async (rawText?: string) => {
    const command = (rawText ?? consoleInput).trim();
    if (!command || consoleBusy) return;
    setTab('console');
    setConsoleInput('');

    const userEntry: ConsoleEntry = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: command,
      sourceLabel: 'Command',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setConsoleEntries((prev) => [...prev, userEntry]);

    // Check planning shortcut when external AI is unavailable
    if (/^plan my day|^create a study routine/i.test(command) && !aiConfigured && images.length === 0) {
      const replyText =
        `**AI temporarily unavailable.** Automated plan generation requires an external AI provider, which is currently disabled.\n\n` +
        `From your real Firestore data right now, you have **${stats.tasksPending} pending tasks**, **${stats.eventsToday.length} events today**, and **${stats.freeSlotsToday.length} open time windows**. You can manage tasks, routines, calendar blocks, and study sessions directly in each module.`;
      setConsoleEntries((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'engine',
          content: replyText,
          sourceLabel: 'AI Temporarily Unavailable · Local Data Shown',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    // Instant deterministic answer for exact data queries (zero fabrication, works offline/without key)
    if (images.length === 0 && !useSearchGrounding) {
      const local = tryAnswerLocally(command, bundle);
      if (local.matched) {
        setConsoleEntries((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'engine',
            content: local.text,
            sourceLabel: 'Verified Local Data Engine',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        if (local.suggestedTab === 'reports' && /monthly/i.test(command)) {
          setReportPeriod('monthly');
        }
        speakText(local.text);
        return;
      }
    }

    if (!aiConfigured) {
      setConsoleEntries((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'engine',
          content:
            `**AI temporarily unavailable.**\n\n` +
            `Local data commands (such as "How many tasks are pending?", "Check my schedule conflicts", or "Show my weekly progress") continue to work immediately from your stored Firestore records.`,
          sourceLabel: 'AI Temporarily Unavailable',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    setConsoleBusy(true);
    setStreamingText('');
    const currentImages = [...images];
    setImages([]);

    try {
      const historyTurns = [...consoleEntries, userEntry]
        .slice(-10)
        .map((e) => ({
          role: e.role === 'user' ? ('user' as const) : ('assistant' as const),
          content: e.content,
        }));

      const res = await streamShauryaChat({
        messages: historyTurns,
        images: currentImages.length > 0 ? currentImages : undefined,
        useSearchGrounding,
        prefs: preferences,
        profile,
        userName: profile?.displayName || 'there',
        timezone,
        memories,
        contextSnapshot,
        onDelta: (chunk) => setStreamingText((prev) => prev + chunk),
      });

      setConsoleEntries((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'engine',
          content: res.cleanText,
          sourceLabel: `${res.provider} · ${res.model}${res.fallbackUsed ? ' (fallback)' : ''}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          sources: res.sources,
          proposedAction: res.proposedAction,
          actionStatus: res.proposedAction ? 'pending' : undefined,
        },
      ]);
      speakText(res.cleanText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Intelligence request failed.';
      setConsoleEntries((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'engine',
          content: msg,
          sourceLabel: 'Error',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setConsoleBusy(false);
      setStreamingText('');
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      showToast('Supported image formats: JPEG, PNG, WebP, GIF.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast('Image must be under 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];
      if (!base64) return;
      setImages((prev) => [
        ...prev.slice(0, 2),
        {
          mimeType: file.type as ImageAttachment['mimeType'],
          data: base64,
          previewUrl: result,
          name: file.name,
        },
      ]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast('Voice input is not supported in this browser.', 'error');
      return;
    }
    if (speechActive) {
      setSpeechActive(false);
      return;
    }
    const rec = new SR();
    rec.lang = language === 'Hindi' ? 'hi-IN' : 'en-US';
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript;
      if (transcript) setConsoleInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setSpeechActive(false);
    rec.onend = () => setSpeechActive(false);
    setSpeechActive(true);
    rec.start();
  };

  const downloadTextFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim()) return;
    try {
      await addMemory({
        content: memContent.trim(),
        category: memCategory,
        sensitive: memSensitive,
        source: 'explicit_user',
      });
      setMemContent('');
      setMemSensitive(false);
      showToast('Saved approved preference to Intelligence Memory.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save memory.', 'error');
    }
  };

  const TABS: Array<{ id: IntelligenceTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'planner', label: 'Smart Planner', icon: CalendarIcon },
    { id: 'console', label: 'Command Console', icon: Terminal },
    { id: 'recommendations', label: `Insights (${recommendations.length})`, icon: Lightbulb },
    { id: 'reports', label: 'Reports & PDF', icon: FileBarChart2 },
    { id: 'engine', label: 'Memory & Engine', icon: Cpu },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <section className="glass-elevated no-print rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-cyan-400">
                <Cpu className="h-3.5 w-3.5" /> LIFEOS INTELLIGENCE ENGINE
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                  aiConfigured
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                {aiConfigured ? `Gemini Connected · ${primaryStatus?.defaultModel}` : 'Local Data Active · Key Needed for AI'}
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Your life. Organized. Understood. Optimized.
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Central planning, tracking, recommendations, and reporting connected across all 17 LifeOS modules ({stats.totalRecords} verified records).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTab('planner')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Plan My Day
            </button>
            <button
              onClick={() => {
                setReportPeriod('monthly');
                setTab('reports');
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
            >
              <FileBarChart2 className="h-3.5 w-3.5" /> Generate Report
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 flex gap-1.5 overflow-x-auto border-t border-white/[0.06] pt-4">
          {TABS.map((tItem) => {
            const Icon = tItem.icon;
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                onClick={() => setTab(tItem.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'border border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                    : 'border border-transparent text-[var(--text-secondary)] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tItem.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Tasks Status</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{stats.tasksPending} pending</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {stats.tasksCompleted} done · <span className={stats.tasksOverdue > 0 ? 'text-amber-300' : ''}>{stats.tasksOverdue} overdue</span>
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Habits & Routines</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {stats.habitsDoneToday}/{stats.habitsTotal}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Routine today: {stats.routinesTodayDone}/{stats.routinesTodayTotal}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Study (7 Days)</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{stats.studyHours7d}h</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Syllabus: {stats.chaptersDone}/{stats.chaptersTotal} chapters
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Goals & Projects</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{stats.goalsAvgProgress}%</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {stats.goalsNeedingAttention.length} goals need attention · {stats.projectsActive} active projects
              </p>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-elevated rounded-2xl p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold">AI Daily Briefing</h3>
                  <p className="text-xs text-[var(--text-muted)]">Synthesized strictly from your real LifeOS records</p>
                </div>
                <button
                  onClick={() => void handleGenerateBrief()}
                  disabled={briefLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 disabled:opacity-50"
                >
                  {briefLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  {brief ? 'Refresh' : 'Generate Brief'}
                </button>
              </div>
              <div className="mt-4">
                {!aiConfigured && !brief && !briefError && (
                  <div className="rounded-xl border border-slate-500/30 bg-slate-500/10 p-3.5 text-xs text-slate-200 leading-relaxed">
                    <strong>AI temporarily unavailable.</strong> All routine tracking, task management, conflict checks, dashboards, progress analytics, and Daily/Weekly/Monthly PDF reports work directly from your stored Firestore data.
                  </div>
                )}
                {briefError && (
                  <div className="rounded-xl border border-slate-500/35 bg-slate-500/10 p-3.5 text-xs leading-relaxed text-slate-200">
                    {briefError}
                  </div>
                )}
                {brief && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-cyan-100">{brief.headline}</p>
                    <ul className="space-y-1.5 border-t border-white/[0.06] pt-3">
                      {brief.suggestions.map((s, idx) => (
                        <li key={idx} className="text-xs text-[var(--text-secondary)]">
                          <span className="mr-2 font-mono text-cyan-400">0{idx + 1}.</span>
                          {s}
                        </li>
                      ))}
                    </ul>
                    {brief.conflicts && brief.conflicts.length > 0 && (
                      <p className="text-xs text-amber-200">Conflicts: {brief.conflicts.join(' · ')}</p>
                    )}
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      Generated via {brief.provider} · {brief.model}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-6 border-t border-white/[0.06] pt-4">
                <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Quick Natural-Language Commands</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      onClick={() => void handleRunCommand(cmd)}
                      className="rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-400/35 hover:bg-cyan-500/10"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6 lg:col-span-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold">Today&apos;s Availability & Conflicts</h3>
                <p className="text-xs text-[var(--text-muted)]">Computed deterministically from Calendar & Routine</p>
              </div>

              {stats.conflicts.length > 0 ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" /> {stats.conflicts.length} scheduling conflict(s)
                  </p>
                  <p className="mt-1 text-[11px]">
                    {stats.conflicts[0].date}: &quot;{stats.conflicts[0].eventA}&quot; overlaps &quot;{stats.conflicts[0].eventB}&quot; ({stats.conflicts[0].overlapMinutes} min)
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> No overlapping calendar events detected.
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Open Focus Windows Today
                </p>
                {stats.freeSlotsToday.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No 30+ minute free windows found.</p>
                ) : (
                  stats.freeSlotsToday.slice(0, 5).map((slot, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-cyan-200">
                        <Clock className="h-3 w-3 text-cyan-400" /> {slot.startTime}–{slot.endTime}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">{slot.durationMinutes} min</span>
                    </div>
                  ))
                )}
              </div>

              <button
                onClick={() => setTab('recommendations')}
                className="flex w-full items-center justify-between rounded-xl border border-cyan-400/20 px-4 py-2.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/10"
              >
                <span>View {recommendations.length} live insight(s)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* 17-Module Ecosystem Status Grid */}
          <section className="glass-panel rounded-2xl p-6">
            <h3 className="font-display text-base font-semibold">Connected Ecosystem Modules</h3>
            <p className="text-xs text-[var(--text-muted)]">Live record counts synchronized from Cloud Firestore</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {activeReport.moduleCoverage.map((mod) => (
                <div
                  key={mod.module}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                >
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{mod.module}</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-100">{mod.records}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SMART PLANNER */}
      {tab === 'planner' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-elevated rounded-2xl p-6 lg:col-span-5 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold">Intelligent Planning Engine</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Generates editable schedule proposals from your real tasks, routines, subjects, and open time slots. Nothing is saved until you approve.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'daily', label: 'Daily Plan' },
                  { id: 'weekly', label: 'Weekly Plan' },
                  { id: 'routine', label: 'Routine Builder' },
                  { id: 'study', label: 'Study Schedule' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setPlanType(opt.id);
                    if (opt.id === 'daily') setPlanPrompt('Plan my day around my pending tasks, routines, and available free blocks with breaks.');
                    if (opt.id === 'weekly') setPlanPrompt('Build a balanced weekly plan prioritizing overdue tasks, goals, study hours, and rest.');
                    if (opt.id === 'routine') setPlanPrompt('Create a realistic daily routine aligned with my wake/sleep schedule and active habits.');
                    if (opt.id === 'study') setPlanPrompt('Create a focused study schedule covering my remaining syllabus chapters with short breaks.');
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    planType === opt.id
                      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/[0.08] text-[var(--text-secondary)] hover:bg-white/[0.04]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">Planning Objective</label>
              <textarea
                rows={4}
                value={planPrompt}
                onChange={(e) => setPlanPrompt(e.target.value)}
                className="glass-input w-full rounded-xl p-3 text-xs"
                placeholder="Describe how you want to organize your time..."
              />
            </div>

            <button
              onClick={() => void handleGeneratePlan()}
              disabled={planLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {planLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {planLoading ? 'Building conflict-free proposal...' : 'Generate Proposed Schedule'}
            </button>

            {planError && (
              <div className="rounded-xl border border-slate-500/35 bg-slate-500/10 p-3 text-xs text-slate-200">
                {planError}
              </div>
            )}

            <div className="border-t border-white/[0.06] pt-4 text-xs">
              <p className="font-medium text-[var(--text-secondary)]">Live Inputs Used</p>
              <ul className="mt-2 space-y-1 text-[11px] text-[var(--text-muted)]">
                <li>• {stats.tasksPending} pending tasks ({stats.tasksOverdue} overdue)</li>
                <li>• {stats.eventsUpcoming7d.length} upcoming calendar events</li>
                <li>• {stats.freeSlotsToday.length} free focus windows today</li>
                <li>• {stats.chaptersTotal - stats.chaptersDone} remaining study chapters</li>
              </ul>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold">
                  {planSummary ? planSummary.title : 'Review & Approve Proposed Blocks'}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {planSummary
                    ? `${planSummary.summary} (${planSummary.provider} · ${planSummary.model})`
                    : 'Edit times, categories, or destination modules before saving to LifeOS.'}
                </p>
              </div>
              {proposedBlocks.length > 0 && (
                <button
                  onClick={() => void handleApproveAndSavePlan()}
                  disabled={savingPlan}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  {savingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Approve & Save ({proposedBlocks.filter((b) => b.selected).length})
                </button>
              )}
            </div>

            {planSummary?.conflictsDetected && planSummary.conflictsDetected.length > 0 && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">Conflicts Flagged</p>
                {planSummary.conflictsDetected.map((c, idx) => (
                  <p key={idx} className="mt-0.5 text-[11px]">• {c}</p>
                ))}
              </div>
            )}

            {proposedBlocks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.12] p-10 text-center text-xs text-[var(--text-muted)]">
                Generate a plan on the left to preview editable time blocks here. You can also add blocks manually below.
                <div className="mt-4">
                  <button
                    onClick={() =>
                      setProposedBlocks([
                        {
                          id: `manual-${Date.now()}`,
                          date: stats.todayIso,
                          startTime: stats.freeSlotsToday[0]?.startTime || '09:00',
                          endTime: stats.freeSlotsToday[0]?.endTime || '10:00',
                          title: tasks.find((t) => !t.completed)?.title || 'Focused work block',
                          category: 'Focus',
                          targetModule: 'calendar',
                          priority: 'high',
                          reason: 'Added manually from available time slot.',
                          selected: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Draft Block from Open Slot
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {proposedBlocks.map((blk) => (
                  <div
                    key={blk.id}
                    className={`rounded-xl border p-3.5 transition ${
                      blk.selected ? 'border-cyan-400/35 bg-cyan-500/[0.06]' : 'border-white/[0.06] opacity-60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={blk.selected}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, selected: e.target.checked } : x))
                          )
                        }
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <input
                        value={blk.title}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, title: e.target.value } : x))
                          )
                        }
                        className="glass-input min-w-[180px] flex-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                      />
                      <select
                        value={blk.targetModule}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) =>
                              x.id === blk.id
                                ? { ...x, targetModule: e.target.value as ProposedScheduleBlock['targetModule'] }
                                : x
                            )
                          )
                        }
                        className="glass-input rounded-lg px-2 py-1 text-[11px]"
                      >
                        <option value="calendar">Calendar Event</option>
                        <option value="task">Task</option>
                        <option value="routine">Routine Block</option>
                        <option value="study">Study Session</option>
                      </select>
                      <button
                        onClick={() => setProposedBlocks((prev) => prev.filter((x) => x.id !== blk.id))}
                        aria-label="Remove block"
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <input
                        type="date"
                        value={blk.date}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, date: e.target.value } : x))
                          )
                        }
                        className="glass-input rounded-lg px-2 py-1 font-mono"
                      />
                      <input
                        type="time"
                        value={blk.startTime}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, startTime: e.target.value } : x))
                          )
                        }
                        className="glass-input rounded-lg px-2 py-1 font-mono"
                      />
                      <span className="text-[var(--text-muted)]">to</span>
                      <input
                        type="time"
                        value={blk.endTime}
                        onChange={(e) =>
                          setProposedBlocks((prev) =>
                            prev.map((x) => (x.id === blk.id ? { ...x, endTime: e.target.value } : x))
                          )
                        }
                        className="glass-input rounded-lg px-2 py-1 font-mono"
                      />
                      <span className="text-[var(--text-muted)]">{blk.reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NATURAL-LANGUAGE COMMAND CONSOLE */}
      {tab === 'console' && (
        <div className="glass-elevated flex h-[640px] flex-col rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
            <div>
              <h3 className="font-display text-sm font-semibold">Natural Language Command Interface</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Ask about your LifeOS records, request plans, or trigger confirmation-gated actions across modules and connected services.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setUseSearchGrounding((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  useSearchGrounding
                    ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/[0.08] text-[var(--text-secondary)]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" /> Web Search
              </button>
              <button
                onClick={() => setVoiceReadout((v) => !v)}
                aria-label="Toggle voice readout"
                className="rounded-lg border border-white/[0.08] p-1.5 text-[var(--text-secondary)] hover:text-white"
              >
                {voiceReadout ? <Volume2 className="h-3.5 w-3.5 text-cyan-300" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              {consoleEntries.length > 0 && (
                <button
                  onClick={() => setConsoleEntries([])}
                  className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-rose-300"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {consoleEntries.length === 0 && (
              <div className="mx-auto max-w-xl py-8 text-center">
                <Terminal className="mx-auto h-7 w-7 text-cyan-400" />
                <p className="mt-3 font-display text-base font-medium">Run a command across LifeOS</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Data queries execute instantly against verified Firestore records. Planning & open-ended commands use Gemini when configured.
                </p>
                <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      onClick={() => void handleRunCommand(cmd)}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5 text-left text-xs text-slate-200 transition hover:border-cyan-400/35 hover:bg-cyan-500/10"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {consoleEntries.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-2xl border p-4 ${
                  entry.role === 'user'
                    ? 'ml-auto max-w-2xl border-cyan-400/25 bg-cyan-500/10'
                    : 'max-w-3xl border-white/[0.08] bg-white/[0.03]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                  <span>{entry.role === 'user' ? 'YOU' : entry.sourceLabel.toUpperCase()}</span>
                  <span>{entry.timestamp}</span>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-100">{entry.content}</p>

                {entry.sources && entry.sources.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
                    {entry.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-cyan-400/25 bg-cyan-500/10 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <ExternalLink className="h-2.5 w-2.5" /> {src.title || src.url}
                      </a>
                    ))}
                  </div>
                )}

                {entry.proposedAction && (
                  <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    <p className="text-xs font-semibold text-amber-100">
                      Approval Required: {entry.proposedAction.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-amber-100/80">{entry.proposedAction.summary}</p>
                    {entry.actionStatus === 'pending' ? (
                      <div className="mt-2.5 flex gap-2">
                        <button
                          onClick={() => void handleActionDecision(entry.id, entry.proposedAction!, true)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                        >
                          Approve & Execute
                        </button>
                        <button
                          onClick={() => void handleActionDecision(entry.id, entry.proposedAction!, false)}
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] font-medium text-emerald-300">{entry.actionNote}</p>
                    )}
                  </div>
                )}
              </div>
            ))}

            {consoleBusy && (
              <div className="max-w-3xl rounded-2xl border border-cyan-400/25 bg-white/[0.03] p-4">
                <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] text-cyan-300">
                  <Loader2 className="h-3 w-3 animate-spin" /> PROCESSING
                </p>
                <p className="whitespace-pre-wrap text-xs text-slate-200">
                  {streamingText || 'Querying authorized LifeOS context...'}
                </p>
              </div>
            )}
            <div ref={consoleEndRef} />
          </div>

          <div className="border-t border-white/[0.08] p-4">
            {images.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {images.map((img, i) => (
                  <div key={i} className="relative">
                    <img src={img.previewUrl} alt="Attachment" className="h-12 w-12 rounded-lg object-cover border border-white/15" />
                    <button
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-slate-900 p-0.5 text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
              <button
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach image"
                className="rounded-xl border border-white/[0.08] p-2.5 text-[var(--text-secondary)] hover:text-cyan-300"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
              <button
                onClick={toggleVoiceInput}
                aria-label="Voice input"
                className={`rounded-xl border p-2.5 ${
                  speechActive ? 'border-rose-400/50 bg-rose-500/15 text-rose-300' : 'border-white/[0.08] text-[var(--text-secondary)] hover:text-cyan-300'
                }`}
              >
                {speechActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <textarea
                rows={1}
                value={consoleInput}
                onChange={(e) => setConsoleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleRunCommand();
                  }
                }}
                placeholder='Enter a command (e.g. "How many tasks are pending?" or "Plan my day.")...'
                className="glass-input max-h-28 flex-1 resize-none rounded-xl px-3.5 py-2.5 text-xs"
              />
              <button
                onClick={() => void handleRunCommand()}
                disabled={consoleBusy || !consoleInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" /> Run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RECOMMENDATIONS */}
      {tab === 'recommendations' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-5">
            <h3 className="font-display text-base font-semibold">Live Recommendations Engine</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Fact-based insights derived strictly from your recorded schedules, tasks, goals, habits, study logs, wellness records, and finances. No misleading scores or unsupported judgments.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className={`glass-panel rounded-2xl border p-5 ${
                  rec.severity === 'warning'
                    ? 'border-amber-500/35'
                    : rec.severity === 'action'
                    ? 'border-cyan-400/35'
                    : 'border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">{rec.category}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{rec.severity}</span>
                </div>
                <h4 className="mt-2 font-display text-sm font-semibold">{rec.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{rec.detail}</p>
                {rec.suggestedAction && (
                  <p className="mt-2 text-xs text-cyan-200">Suggested step: {rec.suggestedAction}</p>
                )}
                <p className="mt-3 border-t border-white/[0.06] pt-2 text-[10px] font-mono text-[var(--text-muted)]">
                  Basis: {rec.basis}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: REPORTS & PDF */}
      {tab === 'reports' && (
        <div className="space-y-5">
          <div className="glass-panel no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="flex items-center gap-2">
              {(['daily', 'weekly', 'monthly'] as ReportPeriod[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setReportPeriod(p)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium capitalize transition ${
                    reportPeriod === p
                      ? 'border border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                      : 'border border-transparent text-[var(--text-secondary)] hover:bg-white/[0.05]'
                  }`}
                >
                  {p} Report
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110"
              >
                <Printer className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                onClick={() =>
                  downloadTextFile(
                    `lifeos-${reportPeriod}-report-${stats.todayIso}.md`,
                    reportToMarkdown(activeReport),
                    'text/markdown'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-3 py-2 text-xs text-slate-200 hover:bg-white/[0.06]"
              >
                <FileText className="h-3.5 w-3.5" /> Markdown
              </button>
              <button
                onClick={() =>
                  downloadTextFile(
                    `lifeos-${reportPeriod}-report-${stats.todayIso}.json`,
                    JSON.stringify(activeReport, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-3 py-2 text-xs text-slate-200 hover:bg-white/[0.06]"
              >
                <Download className="h-3.5 w-3.5" /> JSON
              </button>
            </div>
          </div>

          <div className="glass-elevated print-report rounded-2xl p-6 space-y-6">
            <div className="border-b border-white/[0.08] pb-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">
                LIFEOS INTELLIGENCE ENGINE · VERIFIED ANALYTICS REPORT
              </p>
              <h3 className="mt-1 font-display text-xl font-semibold">{activeReport.label}</h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Prepared for {profile?.displayName || 'LifeOS User'} · Generated {new Date(activeReport.generatedAt).toLocaleString()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/[0.08] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">Tasks Completed</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{activeReport.metrics.tasksCompleted}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{activeReport.metrics.tasksPending} pending</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">Habit Check-ins</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{activeReport.metrics.habitsLogged}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{activeReport.metrics.routinesCompleted} routines</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">Study Hours</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{activeReport.metrics.studyHours}h</p>
                <p className="text-[10px] text-[var(--text-muted)]">{activeReport.metrics.studySessionsCompleted} sessions</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)]">Fitness Logged</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{activeReport.metrics.workoutsCompleted}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{activeReport.metrics.workoutMinutes} min</p>
              </div>
            </div>

            {activeReport.dailySeries.length > 1 && (
              <div className="no-print">
                <h4 className="mb-3 font-display text-sm font-semibold">Activity Trend</h4>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeReport.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#060c1f',
                          border: '1px solid rgba(56,189,248,0.28)',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="tasks" name="Tasks Done" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="habits" name="Habits Logged" fill="#818cf8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <h4 className="font-display text-sm font-semibold">Accomplishments</h4>
                <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {activeReport.accomplishments.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-display text-sm font-semibold">Observations</h4>
                <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {activeReport.observations.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-display text-sm font-semibold">Unfinished Goals</h4>
                {activeReport.unfinishedGoals.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">No unfinished goals recorded.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {activeReport.unfinishedGoals.map((g, i) => (
                      <li key={i}>
                        • {g.title} — <span className="font-mono">{g.progress}%</span>
                        {g.deadline ? ` (due ${g.deadline})` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="font-display text-sm font-semibold">Recommended Adjustments</h4>
                {activeReport.recommendedAdjustments.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">No adjustments flagged.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {activeReport.recommendedAdjustments.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-3 text-[11px] text-[var(--text-muted)]">
              All values above are deterministically computed from your stored LifeOS records. No placeholder or invented metrics are included.
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ENGINE & MEMORY */}
      {tab === 'engine' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="glass-elevated rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold">AI Provider Status</h3>
                  <p className="text-xs text-[var(--text-muted)]">Pluggable architecture ready for adding an AI provider later.</p>
                </div>
                <span className="rounded-md border border-slate-500/30 bg-slate-500/10 px-2.5 py-1 font-mono text-[10px] text-slate-300">
                  AI temporarily unavailable
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                External AI providers are currently disabled. All core LifeOS workflows—routines, tasks, habits, goals, study logs, calendar, fitness, nutrition, finance, dashboards, conflict checks, and printable reports—run locally with Firebase Authentication and Cloud Firestore. No fabricated AI plans or reports are generated.
              </div>

              <div className="border-t border-white/[0.06] pt-3">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Preferred Response Style
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['balanced', 'concise', 'analytical', 'warm'] as const).map((tone) => (
                    <button
                      key={tone}
                      onClick={() => void savePreferences({ personalityTone: tone })}
                      className={`rounded-lg border px-3 py-1.5 text-xs capitalize ${
                        (preferences?.personalityTone ?? 'balanced') === tone
                          ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/[0.08] text-[var(--text-secondary)]'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-cyan-400" /> Confirmation-Gated Tool Registry ({tools.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Every internal and external action requires explicit user approval before modifying data or sending messages.
              </p>
              <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto">
                {tools.map((tool) => (
                  <div key={tool.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs">
                    <p className="font-mono text-[11px] text-cyan-300">{tool.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{tool.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-6">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-semibold">
                  <Database className="h-4 w-4 text-cyan-400" /> Approved Context Memory ({memories.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Transparent preferences and facts used to personalize planning. You can pause or delete any item.
                </p>
              </div>
              <form onSubmit={handleAddMemory} className="space-y-2.5">
                <textarea
                  rows={2}
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder="Add a preference (e.g. Prefer deep work blocks between 08:00 and 11:00)."
                  className="glass-input w-full rounded-xl p-2.5 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={memCategory}
                    onChange={(e) => setMemCategory(e.target.value as MemoryCategory)}
                    className="glass-input rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    {MEMORY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={memSensitive}
                      onChange={(e) => setMemSensitive(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    Sensitive
                  </label>
                  <button
                    type="submit"
                    className="ml-auto rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    Save Preference
                  </button>
                </div>
              </form>

              <div className="max-h-60 space-y-2 overflow-y-auto">
                {memories.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">No saved preferences yet.</p>
                ) : (
                  memories.map((m) => (
                    <div key={m.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className={m.active ? 'text-slate-100' : 'text-slate-500 line-through'}>{m.content}</p>
                        <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                          {m.category}{m.sensitive ? ' · sensitive' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => void updateMemory(m.id, { active: !m.active })}
                          className="rounded-md border border-white/[0.1] px-2 py-1 text-[10px] text-slate-300"
                        >
                          {m.active ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          onClick={() => void deleteMemory(m.id)}
                          aria-label="Delete memory"
                          className="rounded-md p-1 text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-semibold">Recent Intelligence Audit Log</h3>
              <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No audit events recorded yet.</p>
                ) : (
                  auditLogs.slice(0, 15).map((log) => (
                    <div key={log.id} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px]">
                      <p className="text-slate-200">{log.summary}</p>
                      <p className="font-mono text-[10px] text-[var(--text-muted)]">{log.action}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
