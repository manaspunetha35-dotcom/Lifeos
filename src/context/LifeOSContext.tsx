import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampId, clampNumber, clampStr, clampTags, LIMITS } from '../lib/validation';
import { getTodayIso } from '../lib/dates';
import { pushToRecycleBin } from '../lib/recycleBin';
import {
  clearOfflineQueue,
  enqueueOfflineChange,
  getOfflineQueue,
  readOfflineSnapshot,
  saveOfflineSnapshot,
} from '../lib/offlineSync';
import type {
  AlarmItem,
  AutomationRuleItem,
  CalendarEventItem,
  CareLogItem,
  ConversationItem,
  ConversationMessageItem,
  CreditEventItem,
  FinanceEntryItem,
  GamingSessionItem,
  GoalItem,
  HabitItem,
  JournalEntryItem,
  KnowledgeDocItem,
  LearningPathItem,
  MealLogItem,
  MemoryAuditLogItem,
  MemoryCategory,
  NoteItem,
  ProfessionalItem,
  ProjectItem,
  ProposedAction,
  RoutineItem,
  StudySessionItem,
  SubjectItem,
  TaskItem,
  ThemeMode,
  TripItem,
  UserMemoryItem,
  UserPreferenceItem,
  UserProfile,
  WorkoutItem,
} from '../types/lifeos';

interface LifeOSContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  profile: UserProfile | null;
  preferences: UserPreferenceItem | null;
  isUnder18: boolean;
  language: string;
  tasks: TaskItem[];
  routines: RoutineItem[];
  habits: HabitItem[];
  goals: GoalItem[];
  subjects: SubjectItem[];
  studySessions: StudySessionItem[];
  notes: NoteItem[];
  events: CalendarEventItem[];
  memories: UserMemoryItem[];
  conversations: ConversationItem[];
  auditLogs: MemoryAuditLogItem[];

  // V2 & V3 collections
  journalEntries: JournalEntryItem[];
  workouts: WorkoutItem[];
  mealLogs: MealLogItem[];
  alarms: AlarmItem[];
  gamingSessions: GamingSessionItem[];
  careLogs: CareLogItem[];
  financeEntries: FinanceEntryItem[];
  projects: ProjectItem[];
  professionalItems: ProfessionalItem[];
  knowledgeDocs: KnowledgeDocItem[];
  learningPaths: LearningPathItem[];
  trips: TripItem[];
  automations: AutomationRuleItem[];
  creditEvents: CreditEventItem[];

  timezone: string;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;

  // Auth
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<void>;
  sendPhoneOtp: (phoneE164: string, containerId: string) => Promise<ConfirmationResult>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;

  // Profile & Preferences
  saveProfile: (patch: Partial<Omit<UserProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  savePreferences: (patch: Partial<Omit<UserPreferenceItem, 'id' | 'ownerId' | 'updatedAt'>>) => Promise<void>;

  // V1 CRUD
  addTask: (input: Omit<TaskItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateTask: (id: string, patch: Partial<Omit<TaskItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  addRoutine: (input: Omit<RoutineItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateRoutine: (id: string, patch: Partial<Omit<RoutineItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteRoutine: (id: string) => Promise<void>;

  addHabit: (input: Omit<HabitItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateHabit: (id: string, patch: Partial<Omit<HabitItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;

  addGoal: (input: Omit<GoalItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateGoal: (id: string, patch: Partial<Omit<GoalItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;

  addSubject: (input: Omit<SubjectItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateSubject: (id: string, patch: Partial<Omit<SubjectItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;

  addStudySession: (input: Omit<StudySessionItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateStudySession: (id: string, patch: Partial<Omit<StudySessionItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteStudySession: (id: string) => Promise<void>;

  addNote: (input: Omit<NoteItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateNote: (id: string, patch: Partial<Omit<NoteItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  addEvent: (input: Omit<CalendarEventItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateEvent: (id: string, patch: Partial<Omit<CalendarEventItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;

  // V2 & V3 CRUD
  addRecord: <T extends Record<string, unknown>>(colName: string, input: T) => Promise<string>;
  updateRecord: (colName: string, id: string, patch: Record<string, unknown>) => Promise<void>;
  deleteRecord: (colName: string, id: string) => Promise<void>;

  // Credits (strictly additive — NEVER subtracts points!)
  awardCredits: (points: number, reason: string, category: string) => Promise<void>;

  // SHAURYA Memory, Conversations & Audit
  addMemory: (input: { content: string; category: MemoryCategory; source?: 'explicit_user' | 'approved_suggestion'; sensitive?: boolean }) => Promise<string>;
  updateMemory: (id: string, patch: Partial<Pick<UserMemoryItem, 'content' | 'category' | 'sensitive' | 'active'>>) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;

  createConversation: (title: string) => Promise<string>;
  updateConversationMeta: (id: string, patch: Partial<Pick<ConversationItem, 'title' | 'lastProvider' | 'lastModel' | 'messageCount'>>) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearConversationMessages: (conversationId: string) => Promise<void>;
  addConversationMessage: (input: Omit<ConversationMessageItem, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>;
  logAuditEvent: (input: Omit<MemoryAuditLogItem, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;

  executeProposedAction: (action: ProposedAction) => Promise<string>;
  exportAllDataJson: () => string;
}

const LifeOSContext = createContext<LifeOSContextValue | null>(null);

function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'light') {
    root.classList.remove('dark');
  } else if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.toggle('dark', prefersDark);
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

export const LifeOSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferenceItem | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [studySessions, setStudySessions] = useState<StudySessionItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [memories, setMemories] = useState<UserMemoryItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<MemoryAuditLogItem[]>([]);

  const [journalEntries, setJournalEntries] = useState<JournalEntryItem[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutItem[]>([]);
  const [mealLogs, setMealLogs] = useState<MealLogItem[]>([]);
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [gamingSessions, setGamingSessions] = useState<GamingSessionItem[]>([]);
  const [careLogs, setCareLogs] = useState<CareLogItem[]>([]);
  const [financeEntries, setFinanceEntries] = useState<FinanceEntryItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [professionalItems, setProfessionalItems] = useState<ProfessionalItem[]>([]);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocItem[]>([]);
  const [learningPaths, setLearningPaths] = useState<LearningPathItem[]>([]);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [automations, setAutomations] = useState<AutomationRuleItem[]>([]);
  const [creditEvents, setCreditEvents] = useState<CreditEventItem[]>([]);

  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setPreferences(null);
        setTasks([]);
        setRoutines([]);
        setHabits([]);
        setGoals([]);
        setSubjects([]);
        setStudySessions([]);
        setNotes([]);
        setEvents([]);
        setMemories([]);
        setConversations([]);
        setAuditLogs([]);
        setJournalEntries([]);
        setWorkouts([]);
        setMealLogs([]);
        setAlarms([]);
        setGamingSessions([]);
        setCareLogs([]);
        setFinanceEntries([]);
        setProjects([]);
        setProfessionalItems([]);
        setKnowledgeDocs([]);
        setLearningPaths([]);
        setTrips([]);
        setAutomations([]);
        setCreditEvents([]);
        applyTheme('dark');
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    applyTheme(profile?.theme ?? 'dark');
  }, [profile?.theme]);

  const uid = user?.uid ?? null;

  // Save live tasks/notes snapshot for offline reading
  useEffect(() => {
    if (!uid || dataLoading) return;
    if (tasks.length === 0 && notes.length === 0 && !navigator.onLine) {
      const snap = readOfflineSnapshot(uid);
      if (snap.tasks.length > 0) setTasks(snap.tasks);
      if (snap.notes.length > 0) setNotes(snap.notes);
      return;
    }
    if (navigator.onLine) {
      saveOfflineSnapshot(uid, tasks, notes);
    }
  }, [dataLoading, notes, tasks, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);
    let profileLoaded = false;
    const unsubs: Array<() => void> = [];

    const watchCollection = <T extends { id: string }>(
      colName: string,
      maxDocs: number,
      setter: (items: T[]) => void
    ) => {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxDocs));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            setter(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
          },
          (err) => {
            console.error(`Listener error (${colName}):`, err);
          }
        )
      );
    };

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            setProfile({ id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) });
          } else {
            setProfile(null);
          }
          if (!profileLoaded) {
            profileLoaded = true;
            setDataLoading(false);
          }
        },
        (err) => {
          setDataLoading(false);
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'userPreferences', uid),
        (snap) => {
          if (snap.exists()) {
            setPreferences({ id: snap.id, ...(snap.data() as Omit<UserPreferenceItem, 'id'>) });
          } else {
            setPreferences(null);
          }
        },
        (err) => console.error('Preferences listener:', err)
      )
    );

    watchCollection<TaskItem>('tasks', 150, setTasks);
    watchCollection<RoutineItem>('routines', 60, setRoutines);
    watchCollection<HabitItem>('habits', 60, setHabits);
    watchCollection<GoalItem>('goals', 50, setGoals);
    watchCollection<SubjectItem>('subjects', 40, setSubjects);
    watchCollection<StudySessionItem>('studySessions', 120, setStudySessions);
    watchCollection<NoteItem>('notes', 100, setNotes);
    watchCollection<CalendarEventItem>('events', 150, setEvents);
    watchCollection<UserMemoryItem>('userMemories', 100, setMemories);
    watchCollection<ConversationItem>('conversations', 40, setConversations);
    watchCollection<MemoryAuditLogItem>('memoryAuditLogs', 80, setAuditLogs);

    watchCollection<JournalEntryItem>('journalEntries', 80, setJournalEntries);
    watchCollection<WorkoutItem>('workouts', 80, setWorkouts);
    watchCollection<MealLogItem>('mealLogs', 80, setMealLogs);
    watchCollection<AlarmItem>('alarms', 50, setAlarms);
    watchCollection<GamingSessionItem>('gamingSessions', 80, setGamingSessions);
    watchCollection<CareLogItem>('careLogs', 60, setCareLogs);
    watchCollection<FinanceEntryItem>('financeEntries', 150, setFinanceEntries);
    watchCollection<ProjectItem>('projects', 60, setProjects);
    watchCollection<ProfessionalItem>('professionalItems', 120, setProfessionalItems);
    watchCollection<KnowledgeDocItem>('knowledgeDocs', 60, setKnowledgeDocs);
    watchCollection<LearningPathItem>('learningPaths', 50, setLearningPaths);
    watchCollection<TripItem>('trips', 40, setTrips);
    watchCollection<AutomationRuleItem>('automations', 50, setAutomations);
    watchCollection<CreditEventItem>('creditEvents', 150, setCreditEvents);

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [authReady, uid]);

  const requireUid = useCallback(() => {
    const current = auth.currentUser?.uid;
    if (!current) throw new Error('Please sign in first.');
    return current;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, name: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim().slice(0, LIMITS.DISPLAY_NAME) });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Non-blocking verification dispatch
    }
  }, []);

  const sendPhoneOtp = useCallback(async (phoneE164: string, containerId: string) => {
    const win = window as unknown as { __lifeosRecaptcha?: RecaptchaVerifier };
    if (win.__lifeosRecaptcha) {
      try {
        win.__lifeosRecaptcha.clear();
      } catch {
        // Ignore clear error
      }
    }
    const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
    win.__lifeosRecaptcha = verifier;
    return signInWithPhoneNumber(auth, phoneE164.trim(), verifier);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification email sent. Check your inbox.', 'success');
  }, [showToast]);

  const timezone = profile?.timezone || 'Asia/Kolkata';
  const language = profile?.language || 'English';
  const isUnder18 =
    profile?.ageRange === 'under_18' ||
    profile?.ageRange === '13_15' ||
    profile?.ageRange === '16_17';

  const saveProfile = useCallback<LifeOSContextValue['saveProfile']>(
    async (patch) => {
      const ownerId = requireUid();
      const ref = doc(db, 'users', ownerId);
      try {
        if (!profile) {
          await setDoc(
            ref,
            stripUndefined({
              ownerId,
              displayName: clampStr(patch.displayName || auth.currentUser?.displayName || 'User', LIMITS.DISPLAY_NAME),
              email: auth.currentUser?.email ? clampStr(auth.currentUser.email, LIMITS.EMAIL) : undefined,
              phoneNumber: auth.currentUser?.phoneNumber ? clampStr(auth.currentUser.phoneNumber, 32) : undefined,
              timezone: clampStr(patch.timezone || 'Asia/Kolkata', LIMITS.TIMEZONE),
              theme: patch.theme ?? 'dark',
              language: patch.language ?? 'English',
              notificationsEnabled: patch.notificationsEnabled ?? true,
              dailyFocusMinutesGoal: clampNumber(patch.dailyFocusMinutesGoal ?? 120, 0, 1440),
              onboardingCompleted: patch.onboardingCompleted ?? false,
              ageRange: patch.ageRange,
              educationLevel: patch.educationLevel,
              primaryRole: patch.primaryRole,
              additionalRoles: patch.additionalRoles?.slice(0, 20),
              activeMode: patch.activeMode ?? 'personal',
              scheduleSummary: patch.scheduleSummary ? clampStr(patch.scheduleSummary, 500) : undefined,
              workTimings: patch.workTimings ? clampStr(patch.workTimings, 200) : undefined,
              studyRequirements: patch.studyRequirements ? clampStr(patch.studyRequirements, 500) : undefined,
              interests: patch.interests?.slice(0, 20),
              fitnessPreferences: patch.fitnessPreferences?.slice(0, 20),
              equipment: patch.equipment?.slice(0, 20),
              dietaryPrefs: patch.dietaryPrefs ? clampStr(patch.dietaryPrefs, 160) : undefined,
              allergies: patch.allergies ? clampStr(patch.allergies, 300) : undefined,
              sleepTime: patch.sleepTime,
              wakeTime: patch.wakeTime,
              screenTimePattern: patch.screenTimePattern ? clampStr(patch.screenTimePattern, 160) : undefined,
              distractors: patch.distractors ? clampStr(patch.distractors, 300) : undefined,
              workingStyle: patch.workingStyle ? clampStr(patch.workingStyle, 160) : undefined,
              toolsUsed: patch.toolsUsed ? clampStr(patch.toolsUsed, 300) : undefined,
              challenges: patch.challenges ? clampStr(patch.challenges, 400) : undefined,
              credits: patch.credits ?? 0,
              earnedBadges: patch.earnedBadges ?? [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          const clean = stripUndefined({
            ...patch,
            displayName: patch.displayName !== undefined ? clampStr(patch.displayName, LIMITS.DISPLAY_NAME) : undefined,
            timezone: patch.timezone !== undefined ? clampStr(patch.timezone, LIMITS.TIMEZONE) : undefined,
            dailyFocusMinutesGoal:
              patch.dailyFocusMinutesGoal !== undefined
                ? clampNumber(patch.dailyFocusMinutesGoal, 0, 1440)
                : undefined,
            additionalRoles: patch.additionalRoles?.slice(0, 20),
            interests: patch.interests?.slice(0, 20),
            fitnessPreferences: patch.fitnessPreferences?.slice(0, 20),
            equipment: patch.equipment?.slice(0, 20),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(ref, clean);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${ownerId}`);
      }
    },
    [profile, requireUid]
  );

  const savePreferences = useCallback<LifeOSContextValue['savePreferences']>(
    async (patch) => {
      const ownerId = requireUid();
      const ref = doc(db, 'userPreferences', ownerId);
      try {
        if (!preferences) {
          await setDoc(ref, {
            ownerId,
            primaryProvider: patch.primaryProvider ?? 'gemini',
            primaryModel: clampStr(patch.primaryModel || 'local-planner', 100),
            backupProvider: patch.backupProvider ?? 'none',
            backupModel: clampStr(patch.backupModel || '', 100),
            personalityTone: patch.personalityTone ?? 'balanced',
            humorLevel: patch.humorLevel ?? 'subtle',
            addressStyle: clampStr(patch.addressStyle || profile?.displayName || '', 64),
            memoryEnabled: patch.memoryEnabled ?? true,
            retentionDays: clampNumber(patch.retentionDays ?? 180, 1, 3650),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(
            ref,
            stripUndefined({
              primaryProvider: patch.primaryProvider,
              primaryModel: patch.primaryModel !== undefined ? clampStr(patch.primaryModel, 100) : undefined,
              backupProvider: patch.backupProvider,
              backupModel: patch.backupModel !== undefined ? clampStr(patch.backupModel, 100) : undefined,
              personalityTone: patch.personalityTone,
              humorLevel: patch.humorLevel,
              addressStyle: patch.addressStyle !== undefined ? clampStr(patch.addressStyle, 64) : undefined,
              memoryEnabled: patch.memoryEnabled,
              retentionDays:
                patch.retentionDays !== undefined ? clampNumber(patch.retentionDays, 1, 3650) : undefined,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `userPreferences/${ownerId}`);
      }
    },
    [preferences, profile?.displayName, requireUid]
  );

  // Additive-only credit system: NEVER subtracts points
  const awardCredits = useCallback(
    async (points: number, reason: string, category: string) => {
      const ownerId = auth.currentUser?.uid;
      if (!ownerId || points <= 0) return;
      const safePoints = Math.min(Math.max(Math.round(points), 1), 1000);
      try {
        await addDoc(collection(db, 'creditEvents'), {
          ownerId,
          points: safePoints,
          reason: clampStr(reason, 180),
          category: clampStr(category, 40),
          date: getTodayIso(timezone),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    },
    [timezone]
  );

  const logAuditEvent = useCallback<LifeOSContextValue['logAuditEvent']>(
    async (input) => {
      const ownerId = auth.currentUser?.uid;
      if (!ownerId) return;
      try {
        await addDoc(
          collection(db, 'memoryAuditLogs'),
          stripUndefined({
            ownerId,
            action: input.action,
            targetId: input.targetId ? clampId(input.targetId) : undefined,
            summary: clampStr(input.summary, 500),
            provider: input.provider ? clampStr(input.provider, 64) : undefined,
            model: input.model ? clampStr(input.model, 100) : undefined,
            createdAt: serverTimestamp(),
          })
        );
      } catch {
        // Non-blocking
      }
    },
    []
  );

  // Generic V2/V3 CRUD helpers
  const addRecord = useCallback(async <T extends Record<string, unknown>>(colName: string, input: T) => {
    const ownerId = requireUid();
    try {
      const payload: Record<string, unknown> = stripUndefined({
        ...input,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const ref = await addDoc(collection(db, colName), payload);
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, colName);
    }
  }, [requireUid]);

  const updateRecord = useCallback(async (colName: string, id: string, patch: Record<string, unknown>) => {
    try {
      await updateDoc(
        doc(db, colName, id),
        stripUndefined({
          ...patch,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${colName}/${id}`);
    }
  }, []);

  const deleteRecord = useCallback(async (colName: string, id: string) => {
    try {
      if (colName === 'journalEntries' && auth.currentUser?.uid) {
        const target = journalEntries.find((j) => j.id === id);
        if (target) {
          pushToRecycleBin(auth.currentUser.uid, {
            originalId: target.id,
            kind: 'journal',
            title: target.title || 'Journal entry',
            payload: {
              date: target.date,
              title: target.title,
              reflection: target.reflection,
              activities: target.activities,
              achievements: target.achievements,
              mood: target.mood,
            },
          });
        }
      }
      await deleteDoc(doc(db, colName, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    }
  }, [journalEntries]);

  // V1 typed CRUD (kept for seamless backward compatibility + credit awards)
  const addTask = useCallback<LifeOSContextValue['addTask']>(
    async (input) => {
      const ownerId = requireUid();
      const normalized = {
        ownerId,
        title: clampStr(input.title, LIMITS.TASK_TITLE),
        description: clampStr(input.description, LIMITS.TASK_DESC),
        priority: input.priority,
        category: clampStr(input.category || 'Personal', LIMITS.CATEGORY),
        dueDate: clampStr(input.dueDate, 32),
        dueTime: clampStr(input.dueTime, 16),
        completed: Boolean(input.completed),
        completedAt: input.completedAt ? clampStr(input.completedAt, 40) : '',
        goalId: clampId(input.goalId),
        source: input.source ?? 'manual',
      };
      if (!navigator.onLine) {
        const tempId = `offline_task_${Date.now()}`;
        enqueueOfflineChange(ownerId, { entity: 'task', action: 'create', payload: normalized });
        setTasks((prev) => {
          const next = [{ id: tempId, ...normalized, createdAt: null, updatedAt: null }, ...prev];
          saveOfflineSnapshot(ownerId, next, notes);
          return next;
        });
        return tempId;
      }
      const ref = await addDoc(
        collection(db, 'tasks'),
        stripUndefined({
          ...normalized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      return ref.id;
    },
    [notes, requireUid]
  );

  const updateTask = useCallback<LifeOSContextValue['updateTask']>(async (id, patch) => {
    const cleanPatch = stripUndefined({
      title: patch.title !== undefined ? clampStr(patch.title, LIMITS.TASK_TITLE) : undefined,
      description: patch.description !== undefined ? clampStr(patch.description, LIMITS.TASK_DESC) : undefined,
      priority: patch.priority,
      category: patch.category !== undefined ? clampStr(patch.category, LIMITS.CATEGORY) : undefined,
      dueDate: patch.dueDate !== undefined ? clampStr(patch.dueDate, 32) : undefined,
      dueTime: patch.dueTime !== undefined ? clampStr(patch.dueTime, 16) : undefined,
      completed: patch.completed,
      completedAt: patch.completedAt !== undefined ? clampStr(patch.completedAt, 40) : undefined,
      goalId: patch.goalId !== undefined ? clampId(patch.goalId) : undefined,
      source: patch.source,
    });
    if (!navigator.onLine && auth.currentUser?.uid) {
      enqueueOfflineChange(auth.currentUser.uid, {
        entity: 'task',
        action: 'update',
        targetId: id,
        payload: cleanPatch as Record<string, unknown>,
      });
      setTasks((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, ...cleanPatch } : t));
        saveOfflineSnapshot(auth.currentUser?.uid, next, notes);
        return next;
      });
      return;
    }
    await updateDoc(
      doc(db, 'tasks', id),
      stripUndefined({
        ...cleanPatch,
        updatedAt: serverTimestamp(),
      })
    );
    if (patch.completed === true) {
      void awardCredits(10, 'Completed a task', 'tasks');
    }
  }, [awardCredits, notes]);

  const deleteTask = useCallback(async (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (target && auth.currentUser?.uid) {
      pushToRecycleBin(auth.currentUser.uid, {
        originalId: target.id,
        kind: 'task',
        title: target.title,
        payload: {
          title: target.title,
          description: target.description,
          priority: target.priority,
          category: target.category,
          dueDate: target.dueDate,
          dueTime: target.dueTime,
          completed: target.completed,
          completedAt: target.completedAt,
          goalId: target.goalId,
        },
      });
    }
    await deleteDoc(doc(db, 'tasks', id));
  }, [tasks]);

  const addRoutine = useCallback<LifeOSContextValue['addRoutine']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'routines'), {
        ownerId,
        title: clampStr(input.title, LIMITS.ROUTINE_TITLE),
        category: clampStr(input.category || 'Routine', LIMITS.CATEGORY),
        startTime: clampStr(input.startTime || '07:00', 16),
        endTime: clampStr(input.endTime || '07:30', 16),
        days: input.days.slice(0, 7),
        completedDates: input.completedDates.slice(-LIMITS.DATES_LIST),
        notes: clampStr(input.notes, LIMITS.ROUTINE_NOTES),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid]
  );

  const updateRoutine = useCallback<LifeOSContextValue['updateRoutine']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'routines', id),
      stripUndefined({
        title: patch.title !== undefined ? clampStr(patch.title, LIMITS.ROUTINE_TITLE) : undefined,
        category: patch.category !== undefined ? clampStr(patch.category, LIMITS.CATEGORY) : undefined,
        startTime: patch.startTime !== undefined ? clampStr(patch.startTime, 16) : undefined,
        endTime: patch.endTime !== undefined ? clampStr(patch.endTime, 16) : undefined,
        days: patch.days ? patch.days.slice(0, 7) : undefined,
        completedDates: patch.completedDates ? patch.completedDates.slice(-LIMITS.DATES_LIST) : undefined,
        notes: patch.notes !== undefined ? clampStr(patch.notes, LIMITS.ROUTINE_NOTES) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  }, []);

  const deleteRoutine = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'routines', id));
  }, []);

  const addHabit = useCallback<LifeOSContextValue['addHabit']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'habits'), {
        ownerId,
        title: clampStr(input.title, LIMITS.HABIT_TITLE),
        category: clampStr(input.category || 'Health', LIMITS.CATEGORY),
        targetPerWeek: clampNumber(input.targetPerWeek, 1, 7),
        color: clampStr(input.color || '#38bdf8', 32),
        completedDates: input.completedDates.slice(-LIMITS.DATES_LIST),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid]
  );

  const updateHabit = useCallback<LifeOSContextValue['updateHabit']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'habits', id),
      stripUndefined({
        title: patch.title !== undefined ? clampStr(patch.title, LIMITS.HABIT_TITLE) : undefined,
        category: patch.category !== undefined ? clampStr(patch.category, LIMITS.CATEGORY) : undefined,
        targetPerWeek: patch.targetPerWeek !== undefined ? clampNumber(patch.targetPerWeek, 1, 7) : undefined,
        color: patch.color !== undefined ? clampStr(patch.color, 32) : undefined,
        completedDates: patch.completedDates ? patch.completedDates.slice(-LIMITS.DATES_LIST) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  }, []);

  const deleteHabit = useCallback(async (id: string) => {
    const target = habits.find((h) => h.id === id);
    if (target && auth.currentUser?.uid) {
      pushToRecycleBin(auth.currentUser.uid, {
        originalId: target.id,
        kind: 'habit',
        title: target.title,
        payload: {
          title: target.title,
          category: target.category,
          targetPerWeek: target.targetPerWeek,
          color: target.color,
          completedDates: target.completedDates,
        },
      });
    }
    await deleteDoc(doc(db, 'habits', id));
  }, [habits]);

  const addGoal = useCallback<LifeOSContextValue['addGoal']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'goals'), {
        ownerId,
        title: clampStr(input.title, LIMITS.GOAL_TITLE),
        description: clampStr(input.description, LIMITS.GOAL_DESC),
        horizon: input.horizon,
        category: clampStr(input.category || 'Personal', LIMITS.CATEGORY),
        deadline: clampStr(input.deadline, 32),
        progress: clampNumber(input.progress, 0, 100),
        milestones: input.milestones.slice(0, LIMITS.GOAL_MILESTONES),
        aiPlanSummary: clampStr(input.aiPlanSummary, LIMITS.SUMMARY),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid]
  );

  const updateGoal = useCallback<LifeOSContextValue['updateGoal']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'goals', id),
      stripUndefined({
        title: patch.title !== undefined ? clampStr(patch.title, LIMITS.GOAL_TITLE) : undefined,
        description: patch.description !== undefined ? clampStr(patch.description, LIMITS.GOAL_DESC) : undefined,
        horizon: patch.horizon,
        category: patch.category !== undefined ? clampStr(patch.category, LIMITS.CATEGORY) : undefined,
        deadline: patch.deadline !== undefined ? clampStr(patch.deadline, 32) : undefined,
        progress: patch.progress !== undefined ? clampNumber(patch.progress, 0, 100) : undefined,
        milestones: patch.milestones ? patch.milestones.slice(0, LIMITS.GOAL_MILESTONES) : undefined,
        aiPlanSummary: patch.aiPlanSummary !== undefined ? clampStr(patch.aiPlanSummary, LIMITS.SUMMARY) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
    if (patch.progress === 100) {
      void awardCredits(50, 'Completed a goal', 'goals');
    }
  }, [awardCredits]);

  const deleteGoal = useCallback(async (id: string) => {
    const target = goals.find((g) => g.id === id);
    if (target && auth.currentUser?.uid) {
      pushToRecycleBin(auth.currentUser.uid, {
        originalId: target.id,
        kind: 'goal',
        title: target.title,
        payload: {
          title: target.title,
          description: target.description,
          horizon: target.horizon,
          category: target.category,
          deadline: target.deadline,
          progress: target.progress,
          milestones: target.milestones,
          aiPlanSummary: target.aiPlanSummary,
        },
      });
    }
    await deleteDoc(doc(db, 'goals', id));
  }, [goals]);

  const addSubject = useCallback<LifeOSContextValue['addSubject']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'subjects'), {
        ownerId,
        name: clampStr(input.name, LIMITS.SUBJECT_NAME),
        code: clampStr(input.code, 32),
        color: clampStr(input.color || '#38bdf8', 32),
        targetHours: clampNumber(input.targetHours, 0, 5000),
        chapters: input.chapters.slice(0, LIMITS.SUBJECT_CHAPTERS),
        notes: clampStr(input.notes, LIMITS.SUMMARY),
        aiRevisionTip: clampStr(input.aiRevisionTip, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid]
  );

  const updateSubject = useCallback<LifeOSContextValue['updateSubject']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'subjects', id),
      stripUndefined({
        name: patch.name !== undefined ? clampStr(patch.name, LIMITS.SUBJECT_NAME) : undefined,
        code: patch.code !== undefined ? clampStr(patch.code, 32) : undefined,
        color: patch.color !== undefined ? clampStr(patch.color, 32) : undefined,
        targetHours: patch.targetHours !== undefined ? clampNumber(patch.targetHours, 0, 5000) : undefined,
        chapters: patch.chapters ? patch.chapters.slice(0, LIMITS.SUBJECT_CHAPTERS) : undefined,
        notes: patch.notes !== undefined ? clampStr(patch.notes, LIMITS.SUMMARY) : undefined,
        aiRevisionTip: patch.aiRevisionTip !== undefined ? clampStr(patch.aiRevisionTip, 2000) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  }, []);

  const deleteSubject = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'subjects', id));
  }, []);

  const addStudySession = useCallback<LifeOSContextValue['addStudySession']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'studySessions'), {
        ownerId,
        subjectId: clampStr(input.subjectId || 'general', 128),
        subjectName: clampStr(input.subjectName || 'General', LIMITS.SUBJECT_NAME),
        topic: clampStr(input.topic, LIMITS.TASK_TITLE),
        date: clampStr(input.date, 32),
        durationMinutes: clampNumber(input.durationMinutes, 1, 1440),
        completed: Boolean(input.completed),
        notes: clampStr(input.notes, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (input.completed) {
        void awardCredits(15, `Completed study session: ${input.topic}`, 'study');
      }
      return ref.id;
    },
    [awardCredits, requireUid]
  );

  const updateStudySession = useCallback<LifeOSContextValue['updateStudySession']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'studySessions', id),
      stripUndefined({
        subjectId: patch.subjectId !== undefined ? clampStr(patch.subjectId, 128) : undefined,
        subjectName: patch.subjectName !== undefined ? clampStr(patch.subjectName, LIMITS.SUBJECT_NAME) : undefined,
        topic: patch.topic !== undefined ? clampStr(patch.topic, LIMITS.TASK_TITLE) : undefined,
        date: patch.date !== undefined ? clampStr(patch.date, 32) : undefined,
        durationMinutes: patch.durationMinutes !== undefined ? clampNumber(patch.durationMinutes, 1, 1440) : undefined,
        completed: patch.completed,
        notes: patch.notes !== undefined ? clampStr(patch.notes, 1000) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
    if (patch.completed === true) {
      void awardCredits(15, 'Completed a study session', 'study');
    }
  }, [awardCredits]);

  const deleteStudySession = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'studySessions', id));
  }, []);

  const addNote = useCallback<LifeOSContextValue['addNote']>(
    async (input) => {
      const ownerId = requireUid();
      const normalized = {
        ownerId,
        title: clampStr(input.title, LIMITS.NOTE_TITLE),
        content: clampStr(input.content, LIMITS.NOTE_CONTENT),
        folder: clampStr(input.folder || 'General', LIMITS.NOTE_FOLDER),
        tags: clampTags(input.tags),
        pinned: Boolean(input.pinned),
        aiSummary: clampStr(input.aiSummary, LIMITS.SUMMARY),
      };
      if (!navigator.onLine) {
        const tempId = `offline_note_${Date.now()}`;
        enqueueOfflineChange(ownerId, { entity: 'note', action: 'create', payload: normalized });
        setNotes((prev) => {
          const next = [{ id: tempId, ...normalized, createdAt: null, updatedAt: null }, ...prev];
          saveOfflineSnapshot(ownerId, tasks, next);
          return next;
        });
        return tempId;
      }
      const ref = await addDoc(collection(db, 'notes'), {
        ...normalized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid, tasks]
  );

  const updateNote = useCallback<LifeOSContextValue['updateNote']>(async (id, patch) => {
    const cleanPatch = stripUndefined({
      title: patch.title !== undefined ? clampStr(patch.title, LIMITS.NOTE_TITLE) : undefined,
      content: patch.content !== undefined ? clampStr(patch.content, LIMITS.NOTE_CONTENT) : undefined,
      folder: patch.folder !== undefined ? clampStr(patch.folder, LIMITS.NOTE_FOLDER) : undefined,
      tags: patch.tags ? clampTags(patch.tags) : undefined,
      pinned: patch.pinned,
      aiSummary: patch.aiSummary !== undefined ? clampStr(patch.aiSummary, LIMITS.SUMMARY) : undefined,
    });
    if (!navigator.onLine && auth.currentUser?.uid) {
      enqueueOfflineChange(auth.currentUser.uid, {
        entity: 'note',
        action: 'update',
        targetId: id,
        payload: cleanPatch as Record<string, unknown>,
      });
      setNotes((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, ...cleanPatch } : n));
        saveOfflineSnapshot(auth.currentUser?.uid, tasks, next);
        return next;
      });
      return;
    }
    await updateDoc(
      doc(db, 'notes', id),
      stripUndefined({
        ...cleanPatch,
        updatedAt: serverTimestamp(),
      })
    );
  }, [tasks]);

  const deleteNote = useCallback(async (id: string) => {
    const target = notes.find((n) => n.id === id);
    if (target && auth.currentUser?.uid) {
      pushToRecycleBin(auth.currentUser.uid, {
        originalId: target.id,
        kind: 'note',
        title: target.title,
        payload: {
          title: target.title,
          content: target.content,
          folder: target.folder,
          tags: target.tags,
          pinned: target.pinned,
          aiSummary: target.aiSummary,
        },
      });
    }
    await deleteDoc(doc(db, 'notes', id));
  }, [notes]);

  const addEvent = useCallback<LifeOSContextValue['addEvent']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'events'), {
        ownerId,
        title: clampStr(input.title, LIMITS.EVENT_TITLE),
        date: clampStr(input.date, 32),
        startTime: clampStr(input.startTime || '09:00', 16),
        endTime: clampStr(input.endTime || '10:00', 16),
        category: clampStr(input.category || 'Personal', LIMITS.CATEGORY),
        description: clampStr(input.description, LIMITS.EVENT_DESC),
        linkedTaskId: clampId(input.linkedTaskId),
        linkedGoalId: clampId(input.linkedGoalId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [requireUid]
  );

  const updateEvent = useCallback<LifeOSContextValue['updateEvent']>(async (id, patch) => {
    await updateDoc(
      doc(db, 'events', id),
      stripUndefined({
        title: patch.title !== undefined ? clampStr(patch.title, LIMITS.EVENT_TITLE) : undefined,
        date: patch.date !== undefined ? clampStr(patch.date, 32) : undefined,
        startTime: patch.startTime !== undefined ? clampStr(patch.startTime, 16) : undefined,
        endTime: patch.endTime !== undefined ? clampStr(patch.endTime, 16) : undefined,
        category: patch.category !== undefined ? clampStr(patch.category, LIMITS.CATEGORY) : undefined,
        description: patch.description !== undefined ? clampStr(patch.description, LIMITS.EVENT_DESC) : undefined,
        linkedTaskId: patch.linkedTaskId !== undefined ? clampId(patch.linkedTaskId) : undefined,
        linkedGoalId: patch.linkedGoalId !== undefined ? clampId(patch.linkedGoalId) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  }, []);

  const deleteEvent = useCallback(async (id: string) => {
    const target = events.find((e) => e.id === id);
    if (target && auth.currentUser?.uid) {
      pushToRecycleBin(auth.currentUser.uid, {
        originalId: target.id,
        kind: 'event',
        title: target.title,
        payload: {
          title: target.title,
          date: target.date,
          startTime: target.startTime,
          endTime: target.endTime,
          category: target.category,
          description: target.description,
          linkedTaskId: target.linkedTaskId,
          linkedGoalId: target.linkedGoalId,
        },
      });
    }
    await deleteDoc(doc(db, 'events', id));
  }, [events]);

  // Flush queued offline task/note changes when connection returns
  useEffect(() => {
    if (!uid) return;
    const syncQueue = async () => {
      if (!navigator.onLine) return;
      const queue = getOfflineQueue(uid);
      if (queue.length === 0) return;
      let synced = 0;
      for (const item of queue) {
        try {
          if (item.entity === 'task' && item.action === 'create') {
            await addDoc(
              collection(db, 'tasks'),
              stripUndefined({ ...item.payload, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
            );
            synced++;
          } else if (item.entity === 'task' && item.action === 'update' && item.targetId && !item.targetId.startsWith('offline_')) {
            await updateDoc(doc(db, 'tasks', item.targetId), stripUndefined({ ...item.payload, updatedAt: serverTimestamp() }));
            synced++;
          } else if (item.entity === 'note' && item.action === 'create') {
            await addDoc(
              collection(db, 'notes'),
              stripUndefined({ ...item.payload, ownerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
            );
            synced++;
          } else if (item.entity === 'note' && item.action === 'update' && item.targetId && !item.targetId.startsWith('offline_')) {
            await updateDoc(doc(db, 'notes', item.targetId), stripUndefined({ ...item.payload, updatedAt: serverTimestamp() }));
            synced++;
          }
        } catch {
          // Keep continuing best-effort
        }
      }
      clearOfflineQueue(uid);
      if (synced > 0) {
        showToast(`Synced ${synced} offline change${synced === 1 ? '' : 's'} to LifeOS.`, 'success');
      }
    };
    window.addEventListener('online', syncQueue);
    void syncQueue();
    return () => window.removeEventListener('online', syncQueue);
  }, [showToast, uid]);

  const addMemory = useCallback<LifeOSContextValue['addMemory']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'userMemories'), {
        ownerId,
        content: clampStr(input.content, LIMITS.MEMORY_CONTENT),
        category: input.category,
        source: input.source ?? 'explicit_user',
        sensitive: Boolean(input.sensitive),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void logAuditEvent({ action: 'memory_created', targetId: ref.id, summary: `Saved ${input.category} memory` });
      return ref.id;
    },
    [logAuditEvent, requireUid]
  );

  const updateMemory = useCallback<LifeOSContextValue['updateMemory']>(
    async (id, patch) => {
      await updateDoc(
        doc(db, 'userMemories', id),
        stripUndefined({
          content: patch.content !== undefined ? clampStr(patch.content, LIMITS.MEMORY_CONTENT) : undefined,
          category: patch.category,
          sensitive: patch.sensitive,
          active: patch.active,
          updatedAt: serverTimestamp(),
        })
      );
      void logAuditEvent({ action: 'memory_updated', targetId: id, summary: 'Updated memory entry' });
    },
    [logAuditEvent]
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      await deleteDoc(doc(db, 'userMemories', id));
      void logAuditEvent({ action: 'memory_deleted', targetId: id, summary: 'Deleted memory entry' });
    },
    [logAuditEvent]
  );

  const createConversation = useCallback(
    async (title: string) => {
      const ownerId = requireUid();
      const ref = await addDoc(collection(db, 'conversations'), {
        ownerId,
        title: clampStr(title || 'New conversation', 160),
        lastProvider: 'none',
        lastModel: 'rule-based',
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },
    [preferences?.primaryModel, preferences?.primaryProvider, requireUid]
  );

  const updateConversationMeta = useCallback<LifeOSContextValue['updateConversationMeta']>(
    async (id, patch) => {
      await updateDoc(
        doc(db, 'conversations', id),
        stripUndefined({
          title: patch.title !== undefined ? clampStr(patch.title, 160) : undefined,
          lastProvider: patch.lastProvider,
          lastModel: patch.lastModel,
          messageCount: patch.messageCount,
          updatedAt: serverTimestamp(),
        })
      );
    },
    []
  );

  const clearConversationMessages = useCallback(async (conversationId: string) => {
    const ownerId = requireUid();
    const q = query(
      collection(db, 'conversationMessages'),
      where('ownerId', '==', ownerId),
      where('conversationId', '==', conversationId),
      limit(400)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await updateDoc(doc(db, 'conversations', conversationId), {
      messageCount: 0,
      updatedAt: serverTimestamp(),
    });
  }, [requireUid]);

  const deleteConversation = useCallback(async (id: string) => {
    try {
      await clearConversationMessages(id);
    } catch {
      // Proceed deleting parent thread
    }
    await deleteDoc(doc(db, 'conversations', id));
  }, [clearConversationMessages]);

  const addConversationMessage = useCallback<LifeOSContextValue['addConversationMessage']>(
    async (input) => {
      const ownerId = requireUid();
      const ref = await addDoc(
        collection(db, 'conversationMessages'),
        stripUndefined({
          ownerId,
          conversationId: clampId(input.conversationId),
          role: input.role,
          content: input.content.slice(0, 24000),
          provider: input.provider ? clampStr(input.provider, 64) : undefined,
          model: input.model ? clampStr(input.model, 100) : undefined,
          fallbackUsed: input.fallbackUsed,
          proposedAction: input.proposedAction ? input.proposedAction.slice(0, 8000) : undefined,
          sourcesJson: input.sourcesJson ? input.sourcesJson.slice(0, 6000) : undefined,
          createdAt: serverTimestamp(),
        })
      );
      return ref.id;
    },
    [requireUid]
  );

  const executeProposedAction = useCallback<LifeOSContextValue['executeProposedAction']>(
    async (action) => {
      const p = action.payload;
      const todayIso = getTodayIso(timezone);
      let resultMsg = '';

      switch (action.type) {
        case 'create_task':
          await addTask({
            title: String(p.title || action.title),
            description: String(p.description || ''),
            priority: (p.priority as TaskItem['priority']) || 'medium',
            category: String(p.category || 'Personal'),
            dueDate: String(p.dueDate || todayIso),
            dueTime: String(p.dueTime || ''),
            completed: false,
            source: 'shaurya',
          });
          resultMsg = `Task "${String(p.title)}" saved.`;
          break;
        case 'complete_task': {
          const taskId = String(p.taskId || '');
          if (!taskId || !tasks.some((t) => t.id === taskId)) throw new Error('Task not found.');
          await updateTask(taskId, { completed: true, completedAt: new Date().toISOString() });
          resultMsg = `Completed "${String(p.taskTitle || 'task')}".`;
          break;
        }
        case 'create_habit':
          await addHabit({
            title: String(p.title || action.title),
            category: String(p.category || 'Personal'),
            targetPerWeek: Number(p.targetPerWeek || 5),
            color: '#38bdf8',
            completedDates: [],
          });
          resultMsg = `Habit "${String(p.title)}" created.`;
          break;
        case 'create_goal': {
          const rawMs = Array.isArray(p.milestones) ? p.milestones : [];
          await addGoal({
            title: String(p.title || action.title),
            description: String(p.description || ''),
            horizon: p.horizon === 'long' ? 'long' : 'short',
            category: String(p.category || 'Personal'),
            deadline: String(p.deadline || ''),
            progress: 0,
            milestones: rawMs.map((m, i) => ({ id: `m-${Date.now()}-${i}`, title: String(m).slice(0, 140), done: false })),
          });
          resultMsg = `Goal "${String(p.title)}" created.`;
          break;
        }
        case 'create_event':
          await addEvent({
            title: String(p.title || action.title),
            date: String(p.date || todayIso),
            startTime: String(p.startTime || '09:00'),
            endTime: String(p.endTime || '10:00'),
            category: String(p.category || 'Personal'),
            description: String(p.description || ''),
          });
          resultMsg = `Event "${String(p.title)}" scheduled.`;
          break;
        case 'create_note':
          await addNote({
            title: String(p.title || action.title),
            content: String(p.content || ''),
            folder: String(p.folder || 'General'),
            tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
            pinned: false,
          });
          resultMsg = `Note "${String(p.title)}" saved.`;
          break;
        case 'create_study_session':
          await addStudySession({
            subjectId: 'general',
            subjectName: String(p.subjectName || 'General'),
            topic: String(p.topic || action.title),
            date: String(p.date || todayIso),
            durationMinutes: Number(p.durationMinutes || 45),
            completed: false,
          });
          resultMsg = `Study session "${String(p.topic)}" scheduled.`;
          break;
        case 'save_memory':
          await addMemory({
            content: String(p.content || ''),
            category: (p.category as MemoryCategory) || 'personal_preferences',
            source: 'approved_suggestion',
            sensitive: Boolean(p.sensitive),
          });
          resultMsg = 'Memory saved with your approval.';
          break;
        default:
          throw new Error(`Unsupported tool action: ${action.type}`);
      }

      void logAuditEvent({ action: 'tool_executed', summary: `Approved ${action.type}: ${resultMsg}` });
      showToast(resultMsg, 'success');
      return resultMsg;
    },
    [addEvent, addGoal, addHabit, addMemory, addNote, addStudySession, addTask, logAuditEvent, showToast, tasks, timezone, updateTask]
  );

  const exportAllDataJson = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        appVersion: '3.1.0',
        developer: 'Manas Punetha',
        profile,
        preferences,
        tasks,
        routines,
        habits,
        goals,
        subjects,
        studySessions,
        notes,
        events,
        memories,
        conversations,
        journalEntries,
        workouts,
        mealLogs,
        alarms,
        gamingSessions,
        careLogs,
        financeEntries,
        projects,
        professionalItems,
        knowledgeDocs,
        learningPaths,
        trips,
        automations,
        creditEvents,
      },
      null,
      2
    );
  }, [
    alarms,
    automations,
    careLogs,
    conversations,
    creditEvents,
    events,
    financeEntries,
    gamingSessions,
    goals,
    habits,
    journalEntries,
    knowledgeDocs,
    learningPaths,
    mealLogs,
    memories,
    notes,
    preferences,
    professionalItems,
    profile,
    projects,
    routines,
    studySessions,
    subjects,
    tasks,
    trips,
    workouts,
  ]);

  const value = useMemo<LifeOSContextValue>(
    () => ({
      user,
      authReady,
      dataLoading,
      profile,
      preferences,
      isUnder18,
      language,
      tasks,
      routines,
      habits,
      goals,
      subjects,
      studySessions,
      notes,
      events,
      memories,
      conversations,
      auditLogs,
      journalEntries,
      workouts,
      mealLogs,
      alarms,
      gamingSessions,
      careLogs,
      financeEntries,
      projects,
      professionalItems,
      knowledgeDocs,
      learningPaths,
      trips,
      automations,
      creditEvents,
      timezone,
      toast,
      showToast,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPhoneOtp,
      resetPassword,
      logout,
      resendVerificationEmail,
      saveProfile,
      savePreferences,
      addTask,
      updateTask,
      deleteTask,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      addHabit,
      updateHabit,
      deleteHabit,
      addGoal,
      updateGoal,
      deleteGoal,
      addSubject,
      updateSubject,
      deleteSubject,
      addStudySession,
      updateStudySession,
      deleteStudySession,
      addNote,
      updateNote,
      deleteNote,
      addEvent,
      updateEvent,
      deleteEvent,
      addRecord,
      updateRecord,
      deleteRecord,
      awardCredits,
      addMemory,
      updateMemory,
      deleteMemory,
      createConversation,
      updateConversationMeta,
      deleteConversation,
      clearConversationMessages,
      addConversationMessage,
      logAuditEvent,
      executeProposedAction,
      exportAllDataJson,
    }),
    [
      addConversationMessage,
      addEvent,
      addGoal,
      addHabit,
      addMemory,
      addNote,
      addRecord,
      addRoutine,
      addStudySession,
      addSubject,
      addTask,
      alarms,
      auditLogs,
      authReady,
      automations,
      awardCredits,
      careLogs,
      clearConversationMessages,
      conversations,
      createConversation,
      creditEvents,
      dataLoading,
      deleteConversation,
      deleteEvent,
      deleteGoal,
      deleteHabit,
      deleteMemory,
      deleteNote,
      deleteRecord,
      deleteRoutine,
      deleteStudySession,
      deleteSubject,
      deleteTask,
      events,
      executeProposedAction,
      exportAllDataJson,
      financeEntries,
      gamingSessions,
      goals,
      habits,
      isUnder18,
      journalEntries,
      knowledgeDocs,
      language,
      learningPaths,
      logAuditEvent,
      logout,
      mealLogs,
      memories,
      notes,
      preferences,
      professionalItems,
      profile,
      projects,
      resendVerificationEmail,
      resetPassword,
      routines,
      savePreferences,
      saveProfile,
      sendPhoneOtp,
      showToast,
      signInWithEmail,
      signInWithGoogle,
      signUpWithEmail,
      studySessions,
      subjects,
      tasks,
      timezone,
      toast,
      trips,
      updateConversationMeta,
      updateEvent,
      updateGoal,
      updateHabit,
      updateMemory,
      updateNote,
      updateRecord,
      updateRoutine,
      updateStudySession,
      updateSubject,
      updateTask,
      user,
      workouts,
    ]
  );

  return <LifeOSContext.Provider value={value}>{children}</LifeOSContext.Provider>;
};

export function useLifeOS() {
  const ctx = useContext(LifeOSContext);
  if (!ctx) throw new Error('useLifeOS must be used within LifeOSProvider.');
  return ctx;
}
