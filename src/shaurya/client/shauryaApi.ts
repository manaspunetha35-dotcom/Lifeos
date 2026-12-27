import { auth } from '../../lib/firebase';
import { getGoogleWorkspaceSession } from '../../lib/googleWorkspaceAuth';
import type {
  AlarmItem,
  CalendarEventItem,
  CareLogItem,
  FinanceEntryItem,
  GamingSessionItem,
  GoalItem,
  HabitItem,
  ImageAttachment,
  KnowledgeDocItem,
  MealLogItem,
  NoteItem,
  ProjectItem,
  ProposedAction,
  ProviderId,
  ProviderStatusInfo,
  RoutineItem,
  SearchSource,
  StudySessionItem,
  SubjectItem,
  TaskItem,
  UserMemoryItem,
  UserPreferenceItem,
  UserProfile,
  WorkoutItem,
} from '../../types/lifeos';
import { getDayOfWeek, getOffsetDateIso, getTodayIso } from '../../lib/dates';

async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to use LifeOS Intelligence.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function buildRouterConfig(_prefs: UserPreferenceItem | null) {
  return {
    primaryProvider: 'none' as ProviderId,
    primaryModel: 'unavailable',
    backupProvider: 'none' as const,
    backupModel: undefined,
  };
}

export function buildContextSnapshot(args: {
  timezone: string;
  profile?: UserProfile | null;
  tasks: TaskItem[];
  routines: RoutineItem[];
  habits: HabitItem[];
  goals: GoalItem[];
  subjects: SubjectItem[];
  studySessions: StudySessionItem[];
  notes: NoteItem[];
  events: CalendarEventItem[];
  workouts?: WorkoutItem[];
  meals?: MealLogItem[];
  gamingSessions?: GamingSessionItem[];
  projects?: ProjectItem[];
  financeEntries?: FinanceEntryItem[];
  knowledgeDocs?: KnowledgeDocItem[];
  journalCount?: number;
  alarms?: AlarmItem[];
  careLogs?: CareLogItem[];
}) {
  const todayIso = getTodayIso(args.timezone);
  const todayDow = getDayOfWeek(todayIso);
  const last7 = new Set(Array.from({ length: 7 }, (_, i) => getOffsetDateIso(-i, args.timezone)));

  const currentMonth = todayIso.slice(0, 7);
  const monthFinance = (args.financeEntries ?? []).filter((f) => f.date.startsWith(currentMonth));
  const monthlyIncome = monthFinance.filter((f) => f.kind === 'income').reduce((a, b) => a + b.amount, 0);
  const monthlyExpenses = monthFinance.filter((f) => f.kind === 'expense').reduce((a, b) => a + b.amount, 0);

  return {
    todayIso,
    nowDisplay: new Date().toLocaleTimeString('en-US', { timeZone: args.timezone, hour: '2-digit', minute: '2-digit' }),
    timezone: args.timezone,
    activeMode: args.profile?.activeMode,
    primaryRole: args.profile?.primaryRole,
    additionalRoles: args.profile?.additionalRoles,
    educationLevel: args.profile?.educationLevel,
    dietaryPrefs: args.profile?.dietaryPrefs,
    allergies: args.profile?.allergies,
    tasks: args.tasks.slice(0, 60).map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      category: t.category,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      completed: t.completed,
    })),
    routines: args.routines
      .filter((r) => r.days.includes(todayDow) || r.days.length === 0)
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        title: r.title,
        startTime: r.startTime,
        endTime: r.endTime,
        days: r.days,
        completedToday: r.completedDates.includes(todayIso),
      })),
    habits: args.habits.slice(0, 25).map((h) => ({
      id: h.id,
      title: h.title,
      category: h.category,
      targetPerWeek: h.targetPerWeek,
      completedToday: h.completedDates.includes(todayIso),
      last7DaysCount: h.completedDates.filter((d) => last7.has(d)).length,
    })),
    goals: args.goals.slice(0, 20).map((g) => ({
      id: g.id,
      title: g.title,
      horizon: g.horizon,
      category: g.category,
      deadline: g.deadline,
      progress: g.progress,
      milestonesCount: g.milestones.length,
      milestonesDone: g.milestones.filter((m) => m.done).length,
    })),
    subjects: args.subjects.slice(0, 20).map((s) => ({
      id: s.id,
      name: s.name,
      targetHours: s.targetHours,
      chaptersDone: s.chapters.filter((c) => c.completed).length,
      chaptersTotal: s.chapters.length,
    })),
    studySessions: args.studySessions.slice(0, 30).map((s) => ({
      id: s.id,
      subjectName: s.subjectName,
      topic: s.topic,
      date: s.date,
      durationMinutes: s.durationMinutes,
      completed: s.completed,
    })),
    notes: args.notes.slice(0, 30).map((n) => ({
      id: n.id,
      title: n.title,
      folder: n.folder,
      tags: n.tags,
      pinned: n.pinned,
      excerpt: n.content.slice(0, 220),
    })),
    events: args.events.slice(0, 40).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      category: e.category,
    })),
    workouts: (args.workouts ?? []).slice(0, 12).map((w) => ({
      title: w.title,
      mode: w.mode,
      date: w.date,
      durationMinutes: w.durationMinutes,
    })),
    meals: (args.meals ?? []).slice(0, 12).map((m) => ({
      name: m.name,
      mealType: m.mealType,
      date: m.date,
    })),
    gamingSessions: (args.gamingSessions ?? []).slice(0, 12).map((g) => ({
      game: g.game,
      kind: g.kind,
      date: g.date,
      durationMinutes: g.durationMinutes,
    })),
    projects: (args.projects ?? []).slice(0, 15).map((p) => ({
      title: p.title,
      status: p.status,
      workspace: p.workspace,
      progress: p.progress,
    })),
    financeSummary:
      monthFinance.length > 0
        ? { monthlyIncome, monthlyExpenses, currency: monthFinance[0].currency || '₹' }
        : undefined,
    knowledgeDocs: (args.knowledgeDocs ?? []).slice(0, 8).map((d) => ({
      title: d.title,
      category: d.category,
      excerpt: d.content.slice(0, 260),
    })),
    journalCount: args.journalCount ?? 0,
    alarms: (args.alarms ?? []).slice(0, 15).map((a) => ({
      title: a.title,
      time: a.time,
      category: a.category,
      enabled: a.enabled,
    })),
    careLogs: (args.careLogs ?? []).slice(0, 7).map((c) => ({
      date: c.date,
      morningRoutineDone: c.morningRoutineDone,
      eveningRoutineDone: c.eveningRoutineDone,
      waterGlasses: c.waterGlasses,
      sleepHours: c.sleepHours,
    })),
  };
}

export async function fetchProviderStatuses(): Promise<{
  providers: ProviderStatusInfo[];
  tools: Array<{ name: string; description: string; requiresConfirmation: boolean }>;
}> {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/providers', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to fetch AI provider status.');
  return data;
}

export async function testProviderConnection(provider: ProviderId, model?: string) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/providers/test', {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider, model }),
  });
  return (await res.json()) as {
    connected: boolean;
    provider: ProviderId;
    model?: string;
    latencyMs?: number;
    sample?: string;
    errorCode?: string;
    error?: string;
  };
}

export interface StreamDonePayload {
  cleanText: string;
  proposedAction: ProposedAction | null;
  sources: SearchSource[];
  provider: ProviderId;
  model: string;
  latencyMs: number;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  memoriesUsed: Array<{ id: string; category: string; content: string }>;
}

export async function streamShauryaChat(args: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  images?: ImageAttachment[];
  useSearchGrounding?: boolean;
  prefs: UserPreferenceItem | null;
  profile?: UserProfile | null;
  userName: string;
  timezone: string;
  memories: UserMemoryItem[];
  contextSnapshot: Record<string, unknown>;
  onDelta: (chunk: string) => void;
}): Promise<StreamDonePayload> {
  const headers = await getAuthHeader();
  const ws = getGoogleWorkspaceSession();
  if (ws.accessToken) {
    headers['X-Google-Access-Token'] = ws.accessToken;
  }
  const res = await fetch('/api/intelligence/command/stream', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: args.messages.slice(-20),
      images: args.images?.map((i) => ({ mimeType: i.mimeType, data: i.data })),
      useSearchGrounding: args.useSearchGrounding,
      routerConfig: buildRouterConfig(args.prefs),
      personality: {
        tone: args.prefs?.personalityTone ?? 'balanced',
        humor: args.prefs?.humorLevel ?? 'subtle',
        addressStyle: args.prefs?.addressStyle ?? args.userName,
        userName: args.userName,
        timezone: args.timezone,
        language: args.profile?.language ?? 'English',
        activeMode: args.profile?.activeMode ?? 'personal',
        primaryRole: args.profile?.primaryRole,
        additionalRoles: args.profile?.additionalRoles,
        ageRange: args.profile?.ageRange,
      },
      memories:
        args.prefs?.memoryEnabled === false
          ? []
          : args.memories.filter((m) => m.active).map((m) => ({
              id: m.id,
              content: m.content,
              category: m.category,
              sensitive: m.sensitive,
              active: m.active,
            })),
      contextSnapshot: args.contextSnapshot,
    }),
  });

  if (!res.ok || !res.body) {
    const errJson = await res.json().catch(() => ({ error: 'LifeOS Intelligence stream failed.' }));
    throw new Error(errJson.error || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: StreamDonePayload | null = null;
  let streamError: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';
    for (const block of chunks) {
      const eventMatch = block.match(/^event:\s*(.+)$/m);
      const dataMatch = block.match(/^data:\s*(.+)$/m);
      if (!eventMatch || !dataMatch) continue;
      const eventType = eventMatch[1].trim();
      const payload = JSON.parse(dataMatch[1]);
      if (eventType === 'delta' && payload.text) {
        args.onDelta(payload.text);
      } else if (eventType === 'done') {
        finalResult = payload as StreamDonePayload;
      } else if (eventType === 'error') {
        streamError = payload.error || 'LifeOS Intelligence encountered an error.';
      }
    }
  }

  if (streamError) throw new Error(streamError);
  if (!finalResult) throw new Error('LifeOS Intelligence stream closed unexpectedly.');
  return finalResult;
}

export async function runQuickCapture(input: string, timezone: string, prefs: UserPreferenceItem | null) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/quick-capture', {
    method: 'POST',
    headers,
    body: JSON.stringify({ input, todayIso: getTodayIso(timezone), timezone, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Quick capture failed.');
  return data as {
    data: {
      kind: 'task' | 'event' | 'habit' | 'goal' | 'note' | 'study_session';
      title: string;
      category: string;
      date: string;
      time: string;
      priority: 'low' | 'medium' | 'high';
      durationMinutes?: number;
      notes?: string;
    };
    provider: ProviderId;
    model: string;
    fallbackUsed: boolean;
  };
}

export async function runGoalBreakdown(title: string, description: string, deadline: string, prefs: UserPreferenceItem | null) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/goal-breakdown', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, description, deadline, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Goal breakdown failed.');
  return data as { data: { summary: string; milestones: string[] }; provider: ProviderId; model: string };
}

export async function runNoteSummary(title: string, content: string, prefs: UserPreferenceItem | null) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/summarize-note', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, content, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Note summarization failed.');
  return data as { data: { summary: string; keyPoints: string[] }; provider: ProviderId; model: string };
}

export async function runDocumentSummary(
  title: string,
  content: string,
  language: string,
  prefs: UserPreferenceItem | null
) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/document-summary', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, content, language, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Document summarization failed.');
  return data as {
    data: { summary: string; documentFacts: string[]; aiSuggestions: string[] };
    provider: ProviderId;
    model: string;
  };
}

export async function runStudyPlan(
  subjectName: string,
  remainingChapters: string[],
  targetHours: number,
  prefs: UserPreferenceItem | null,
  educationLevel?: string,
  language = 'English'
) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/study-plan', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      subjectName,
      remainingChapters,
      targetHours,
      educationLevel,
      language,
      routerConfig: buildRouterConfig(prefs),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Study plan generation failed.');
  return data as {
    data: { strategy: string; recommendedSessions: Array<{ topic: string; durationMinutes: number }> };
    provider: ProviderId;
    model: string;
  };
}

export async function runDailyBrief(
  userName: string,
  contextSnapshot: Record<string, unknown>,
  prefs: UserPreferenceItem | null,
  language = 'English'
) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/daily-brief', {
    method: 'POST',
    headers,
    body: JSON.stringify({ userName, language, contextSnapshot, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Daily brief generation failed.');
  return data as {
    data: { headline: string; suggestions: string[]; conflicts?: string[] };
    provider: ProviderId;
    model: string;
    fallbackUsed: boolean;
  };
}

export async function runMealAnalyze(args: {
  foodText: string;
  mealType: string;
  dietaryPrefs?: string;
  allergies?: string;
  ageRange?: string;
  language?: string;
  images?: ImageAttachment[];
  prefs: UserPreferenceItem | null;
}) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/meal-analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      foodText: args.foodText,
      mealType: args.mealType,
      dietaryPrefs: args.dietaryPrefs,
      allergies: args.allergies,
      ageRange: args.ageRange,
      language: args.language ?? 'English',
      images: args.images?.map((i) => ({ mimeType: i.mimeType, data: i.data })),
      routerConfig: buildRouterConfig(args.prefs),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Meal analysis failed.');
  return data as {
    data: {
      identifiedMeal: string;
      confidenceNote: string;
      likelyIngredients: string[];
      nutrientHighlights: string[];
      allergyWarnings: string[];
      balancedTips: string[];
      alternatives: { vegetarian: string; nonVegetarian: string };
      estimatedRangeNote?: string;
    };
    provider: ProviderId;
    model: string;
  };
}

export async function runFitnessPlan(args: {
  mode: string;
  targetAreas: string[];
  equipment: string[];
  experience: string;
  durationMinutes: number;
  ageRange?: string;
  language?: string;
  prefs: UserPreferenceItem | null;
}) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/fitness-plan', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: args.mode,
      targetAreas: args.targetAreas,
      equipment: args.equipment,
      experience: args.experience,
      durationMinutes: args.durationMinutes,
      ageRange: args.ageRange,
      language: args.language ?? 'English',
      routerConfig: buildRouterConfig(args.prefs),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Fitness plan generation failed.');
  return data as {
    data: {
      title: string;
      safetyNote: string;
      warmup: string[];
      exercises: Array<{
        name: string;
        setsReps: string;
        restSeconds: number;
        formCue: string;
        alternative: string;
        videoSearchQuery: string;
      }>;
      cooldown: string[];
      recoveryTip: string;
    };
    provider: ProviderId;
    model: string;
  };
}

export async function runWeeklyReport(
  userName: string,
  contextSnapshot: Record<string, unknown>,
  language: string,
  prefs: UserPreferenceItem | null
) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/weekly-report', {
    method: 'POST',
    headers,
    body: JSON.stringify({ userName, language, contextSnapshot, routerConfig: buildRouterConfig(prefs) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Weekly report generation failed.');
  return data as {
    data: {
      headline: string;
      wins: string[];
      gentleObservations: string[];
      nextWeekFocus: string[];
    };
    provider: ProviderId;
    model: string;
  };
}

export interface ProposedScheduleBlock {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  category: string;
  targetModule: 'calendar' | 'task' | 'routine' | 'study';
  priority: 'low' | 'medium' | 'high';
  reason: string;
  selected: boolean;
}

export async function runSchedulePlan(args: {
  goalPrompt: string;
  planType: 'daily' | 'weekly' | 'routine' | 'study';
  timezone: string;
  language: string;
  contextSnapshot: Record<string, unknown>;
  prefs: UserPreferenceItem | null;
}) {
  const headers = await getAuthHeader();
  const res = await fetch('/api/intelligence/plan', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      goalPrompt: args.goalPrompt,
      planType: args.planType,
      todayIso: getTodayIso(args.timezone),
      timezone: args.timezone,
      language: args.language,
      contextSnapshot: args.contextSnapshot,
      routerConfig: buildRouterConfig(args.prefs),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Schedule planning failed.');
  return data as {
    data: {
      title: string;
      summary: string;
      conflictsDetected: string[];
      notes: string[];
      blocks: Array<Omit<ProposedScheduleBlock, 'id' | 'selected'>>;
    };
    provider: ProviderId;
    model: string;
    fallbackUsed: boolean;
  };
}
