export type ProviderId = 'none' | 'groq' | 'gemini' | 'openai' | 'anthropic';

export interface ProviderModelOption {
  id: string;
  label: string;
  tier: 'fast' | 'balanced' | 'reasoning';
  note?: string;
}

export interface SearchSource {
  url: string;
  title?: string;
}

export interface ImageInput {
  mimeType: string;
  data: string; // raw base64 without data: prefix
}

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  configured: boolean;
  defaultModel: string;
  models: ProviderModelOption[];
  envVarName: string;
  lastError?: string | null;
  lastErrorCode?: string | null;
  lastVerifiedAt?: string | null;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  images?: ImageInput[];
}

export interface PersonalityConfig {
  tone: 'balanced' | 'concise' | 'analytical' | 'warm';
  humor: 'subtle' | 'none' | 'playful';
  addressStyle: string;
  userName: string;
  timezone: string;
  language?: string;
  activeMode?: string;
  primaryRole?: string;
  additionalRoles?: string[];
  ageRange?: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: string;
  sensitive: boolean;
  active: boolean;
}

export interface LifeOSContextSnapshot {
  todayIso: string;
  nowDisplay: string;
  timezone: string;
  activeMode?: string;
  primaryRole?: string;
  additionalRoles?: string[];
  educationLevel?: string;
  dietaryPrefs?: string;
  allergies?: string;
  tasks: Array<{
    id: string;
    title: string;
    priority: 'low' | 'medium' | 'high';
    category: string;
    dueDate?: string;
    dueTime?: string;
    completed: boolean;
  }>;
  routines: Array<{
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    days: number[];
    completedToday: boolean;
  }>;
  habits: Array<{
    id: string;
    title: string;
    category: string;
    targetPerWeek: number;
    completedToday: boolean;
    last7DaysCount: number;
  }>;
  goals: Array<{
    id: string;
    title: string;
    horizon: 'short' | 'long';
    category: string;
    deadline?: string;
    progress: number;
    milestonesCount: number;
    milestonesDone: number;
  }>;
  subjects: Array<{
    id: string;
    name: string;
    targetHours: number;
    chaptersDone: number;
    chaptersTotal: number;
  }>;
  studySessions: Array<{
    id: string;
    subjectName: string;
    topic: string;
    date: string;
    durationMinutes: number;
    completed: boolean;
  }>;
  notes: Array<{
    id: string;
    title: string;
    folder: string;
    tags: string[];
    pinned: boolean;
    excerpt: string;
  }>;
  events: Array<{
    id: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: string;
  }>;
  workouts?: Array<{
    title: string;
    mode: string;
    date: string;
    durationMinutes: number;
  }>;
  meals?: Array<{
    name: string;
    mealType: string;
    date: string;
  }>;
  gamingSessions?: Array<{
    game: string;
    kind: string;
    date: string;
    durationMinutes: number;
  }>;
  projects?: Array<{
    title: string;
    status: string;
    workspace: string;
    progress: number;
  }>;
  financeSummary?: {
    monthlyIncome: number;
    monthlyExpenses: number;
    currency: string;
  };
  knowledgeDocs?: Array<{
    title: string;
    category: string;
    excerpt: string;
  }>;
  journalCount?: number;
  alarms?: Array<{
    title: string;
    time: string;
    category: string;
    enabled: boolean;
  }>;
  careLogs?: Array<{
    date: string;
    morningRoutineDone: boolean;
    eveningRoutineDone: boolean;
    waterGlasses: number;
    sleepHours?: number;
  }>;
}

export interface ProviderRequest {
  model: string;
  systemInstruction: string;
  messages: ChatTurn[];
  images?: ImageInput[];
  useSearchGrounding?: boolean;
  timeoutMs?: number;
  jsonSchema?: Record<string, unknown>;
}

export interface ProviderResponse {
  text: string;
  provider: ProviderId;
  model: string;
  latencyMs: number;
  sources?: SearchSource[];
}

export interface RouterConfig {
  primaryProvider: ProviderId;
  primaryModel: string;
  backupProvider: 'none' | ProviderId;
  backupModel?: string;
}

export interface RoutedResult extends ProviderResponse {
  fallbackUsed: boolean;
  fallbackReason?: string;
}

export type ProposedActionType =
  | 'create_task'
  | 'complete_task'
  | 'create_habit'
  | 'create_goal'
  | 'create_event'
  | 'create_note'
  | 'create_study_session'
  | 'save_memory'
  | 'calendar_create_event'
  | 'gmail_create_draft'
  | 'gmail_send_email'
  | 'drive_create_folder'
  | 'github_create_issue'
  | 'slack_send_message'
  | 'discord_send_message';

export interface ProposedAction {
  id: string;
  type: ProposedActionType;
  title: string;
  summary: string;
  requiresConfirmation: true;
  payload: Record<string, unknown>;
}
