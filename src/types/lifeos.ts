import type { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'dashboard'
  | 'shaurya'
  | 'tasks'
  | 'routine'
  | 'study'
  | 'habits'
  | 'goals'
  | 'notes'
  | 'knowledge'
  | 'calendar'
  | 'journal'
  | 'fitness'
  | 'nutrition'
  | 'alarms'
  | 'gaming'
  | 'care'
  | 'finance'
  | 'professional'
  | 'reports'
  | 'analytics'
  | 'focus'
  | 'recycle_bin'
  | 'about'
  | 'settings';

export type WorkspaceMode = 'personal' | 'study' | 'work' | 'business' | 'creator' | 'fitness';

export type Priority = 'low' | 'medium' | 'high';
export type ThemeMode = 'dark' | 'light' | 'system';
export type ProviderId = 'none' | 'groq' | 'gemini' | 'openai' | 'anthropic';

export type MemoryCategory =
  | 'personal_preferences'
  | 'daily_routines'
  | 'study_preferences'
  | 'goals'
  | 'approved_facts'
  | 'productivity_patterns';

export interface SearchSource {
  url: string;
  title?: string;
}

export interface ImageAttachment {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  data: string; // base64 without prefix
  previewUrl: string;
  name?: string;
}

export interface UserProfile {
  id: string;
  ownerId: string;
  displayName: string;
  email?: string;
  phoneNumber?: string;
  timezone: string;
  theme: ThemeMode;
  language?: string;
  notificationsEnabled: boolean;
  dailyFocusMinutesGoal?: number;
  onboardingCompleted: boolean;
  ageRange?: string;
  educationLevel?: string;
  primaryRole?: string;
  additionalRoles?: string[];
  activeMode?: WorkspaceMode;
  scheduleSummary?: string;
  workTimings?: string;
  studyRequirements?: string;
  interests?: string[];
  fitnessPreferences?: string[];
  equipment?: string[];
  dietaryPrefs?: string;
  allergies?: string;
  sleepTime?: string;
  wakeTime?: string;
  screenTimePattern?: string;
  distractors?: string;
  workingStyle?: string;
  toolsUsed?: string;
  challenges?: string;
  credits?: number;
  earnedBadges?: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  priority: Priority;
  category: string;
  dueDate?: string;
  dueTime?: string;
  completed: boolean;
  completedAt?: string;
  goalId?: string;
  source?: 'manual' | 'shaurya' | 'quick_capture';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RoutineItem {
  id: string;
  ownerId: string;
  title: string;
  category?: string;
  startTime: string;
  endTime: string;
  days: number[];
  completedDates: string[];
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface HabitItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  targetPerWeek: number;
  color?: string;
  completedDates: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface GoalItem {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  horizon: 'short' | 'long';
  category: string;
  deadline?: string;
  progress: number;
  milestones: GoalMilestone[];
  aiPlanSummary?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StudyChapter {
  id: string;
  title: string;
  completed: boolean;
}

export interface SubjectItem {
  id: string;
  ownerId: string;
  name: string;
  code?: string;
  color?: string;
  targetHours: number;
  chapters: StudyChapter[];
  notes?: string;
  aiRevisionTip?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StudySessionItem {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  date: string;
  durationMinutes: number;
  completed: boolean;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NoteItem {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  pinned: boolean;
  aiSummary?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CalendarEventItem {
  id: string;
  ownerId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: string;
  description?: string;
  linkedTaskId?: string;
  linkedGoalId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserMemoryItem {
  id: string;
  ownerId: string;
  content: string;
  category: MemoryCategory;
  source: 'explicit_user' | 'approved_suggestion';
  sensitive: boolean;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ConversationItem {
  id: string;
  ownerId: string;
  title: string;
  lastProvider?: string;
  lastModel?: string;
  messageCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProposedAction {
  id: string;
  type:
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
  title: string;
  summary: string;
  requiresConfirmation: true;
  payload: Record<string, unknown>;
}

export interface ConversationMessageItem {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider?: string;
  model?: string;
  fallbackUsed?: boolean;
  proposedAction?: string;
  sourcesJson?: string;
  createdAt?: Timestamp | null;
}

export interface UserPreferenceItem {
  id: string;
  ownerId: string;
  primaryProvider: ProviderId;
  primaryModel: string;
  backupProvider: 'none' | ProviderId;
  backupModel?: string;
  personalityTone: 'balanced' | 'concise' | 'analytical' | 'warm';
  humorLevel: 'subtle' | 'none' | 'playful';
  addressStyle?: string;
  memoryEnabled: boolean;
  retentionDays: number;
  updatedAt?: Timestamp | null;
}

export interface MemoryAuditLogItem {
  id: string;
  ownerId: string;
  action:
    | 'memory_created'
    | 'memory_updated'
    | 'memory_deleted'
    | 'tool_executed'
    | 'tool_denied'
    | 'provider_fallback'
    | 'provider_error';
  targetId?: string;
  summary: string;
  provider?: string;
  model?: string;
  createdAt?: Timestamp | null;
}

export interface ProviderStatusInfo {
  id: ProviderId;
  name: string;
  configured: boolean;
  defaultModel: string;
  models: Array<{ id: string; label: string; tier: 'fast' | 'balanced' | 'reasoning'; note?: string }>;
  envVarName: string;
  lastError?: string | null;
  lastErrorCode?: string | null;
  lastVerifiedAt?: string | null;
}

// --- V2 & V3 Entities ---

export interface JournalEntryItem {
  id: string;
  ownerId: string;
  date: string;
  title: string;
  reflection: string;
  activities?: string;
  achievements?: string;
  mood?: string;
  photoData?: string;
  photoPrivacy?: 'private' | 'hidden';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WorkoutExerciseLog {
  name: string;
  setsReps: string;
  restSeconds?: number;
}

export interface WorkoutItem {
  id: string;
  ownerId: string;
  title: string;
  mode: string;
  date: string;
  durationMinutes: number;
  targetAreas?: string[];
  exercises?: WorkoutExerciseLog[];
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MealLogItem {
  id: string;
  ownerId: string;
  name: string;
  mealType: string;
  date: string;
  ingredients?: string[];
  photoData?: string;
  aiAnalysisText?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AlarmItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  time: string;
  enabled: boolean;
  sound?: string;
  volume?: number;
  snoozeMinutes?: number;
  lastFiredAt?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GamingSessionItem {
  id: string;
  ownerId: string;
  game: string;
  kind: 'screen' | 'active_physical';
  date: string;
  durationMinutes: number;
  breakTaken?: boolean;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CareLogItem {
  id: string;
  ownerId: string;
  date: string;
  morningRoutineDone: boolean;
  eveningRoutineDone: boolean;
  waterGlasses: number;
  sleepHours?: number;
  sleepQuality?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FinanceEntryItem {
  id: string;
  ownerId: string;
  title: string;
  kind: 'income' | 'expense' | 'saving';
  ledger: 'personal' | 'business';
  category: string;
  amount: number;
  currency: string;
  date: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProjectItem {
  id: string;
  ownerId: string;
  title: string;
  workspace: string;
  status: 'planning' | 'active' | 'review' | 'completed';
  progress: number;
  dueDate?: string;
  description?: string;
  milestones?: GoalMilestone[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProfessionalItem {
  id: string;
  ownerId: string;
  workspace: string;
  kind: string;
  title: string;
  status: string;
  meta?: string;
  dueDate?: string;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface KnowledgeDocItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  sourceName?: string;
  content: string;
  summary?: string;
  documentFacts?: string[];
  aiSuggestions?: string[];
  tags?: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LearningPathItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  targetHours: number;
  completedHours: number;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TripItem {
  id: string;
  ownerId: string;
  title: string;
  destination: string;
  startDate: string;
  endDate?: string;
  checklist?: string[];
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AutomationRuleItem {
  id: string;
  ownerId: string;
  title: string;
  trigger: string;
  action: string;
  enabled: boolean;
  category?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CreditEventItem {
  id: string;
  ownerId: string;
  points: number;
  reason: string;
  category: string;
  date: string;
  createdAt?: Timestamp | null;
}

export const LIFEOS_ROLES = [
  'School Student',
  'College Student',
  'Exam Aspirant',
  'Teacher / Educator',
  'Developer / Engineer',
  'Business Owner',
  'Entrepreneur',
  'Freelancer',
  'Content Creator',
  'Video Editor',
  'Graphic Designer',
  'Architect',
  'Corporate Employee',
  'Manager / Lead',
  'Job Seeker',
  'Researcher',
  'Writer / Author',
  'Sales Professional',
  'Marketing Specialist',
  'Shop Owner',
  'Homemaker',
  'Other',
] as const;

export const SUPPORTED_LANGUAGES = [
  'English',
  'Hindi',
  'Hinglish',
  'Bengali',
  'Tamil',
  'Telugu',
  'Marathi',
  'Gujarati',
  'Kannada',
  'Malayalam',
  'Punjabi',
  'Spanish',
  'French',
  'German',
  'Japanese',
] as const;

export const WORKSPACE_MODES: Array<{ id: WorkspaceMode; label: string }> = [
  { id: 'personal', label: 'Personal' },
  { id: 'study', label: 'Study' },
  { id: 'work', label: 'Work' },
  { id: 'business', label: 'Business' },
  { id: 'creator', label: 'Creator' },
  { id: 'fitness', label: 'Fitness' },
];
