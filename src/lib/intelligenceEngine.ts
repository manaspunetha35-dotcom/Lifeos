import { getDayOfWeek, getOffsetDateIso, getTodayIso } from './dates';
import type {
  AlarmItem,
  CalendarEventItem,
  CareLogItem,
  FinanceEntryItem,
  GamingSessionItem,
  GoalItem,
  HabitItem,
  JournalEntryItem,
  KnowledgeDocItem,
  MealLogItem,
  NoteItem,
  ProfessionalItem,
  ProjectItem,
  RoutineItem,
  StudySessionItem,
  SubjectItem,
  TaskItem,
  UserProfile,
  WorkoutItem,
} from '../types/lifeos';

export interface IntelligenceDataBundle {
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
  journalEntries: JournalEntryItem[];
  workouts: WorkoutItem[];
  mealLogs: MealLogItem[];
  alarms: AlarmItem[];
  gamingSessions: GamingSessionItem[];
  careLogs: CareLogItem[];
  projects: ProjectItem[];
  professionalItems: ProfessionalItem[];
  financeEntries: FinanceEntryItem[];
  knowledgeDocs: KnowledgeDocItem[];
}

export interface ScheduleConflict {
  date: string;
  eventA: string;
  eventB: string;
  windowA: string;
  windowB: string;
  overlapMinutes: number;
}

export interface FreeTimeSlot {
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export interface IntelligenceRecommendation {
  id: string;
  category: 'tasks' | 'calendar' | 'goals' | 'study' | 'habits' | 'wellness' | 'balance' | 'workspaces' | 'finance';
  severity: 'info' | 'warning' | 'action';
  title: string;
  detail: string;
  basis: string;
  suggestedAction?: string;
}

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';

export interface PeriodReport {
  period: ReportPeriod;
  label: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  metrics: {
    tasksCompleted: number;
    tasksPending: number;
    tasksOverdue: number;
    routinesCompleted: number;
    habitsLogged: number;
    studyHours: number;
    studySessionsCompleted: number;
    workoutsCompleted: number;
    workoutMinutes: number;
    mealsLogged: number;
    journalEntries: number;
    careLogs: number;
    avgSleepHours: number | null;
    avgWaterGlasses: number | null;
    screenMinutes: number;
    activeGamingMinutes: number;
    projectsActive: number;
    projectsCompleted: number;
    knowledgeDocsAdded: number;
    financeIncome: number;
    financeExpenses: number;
    financeSavings: number;
    financeCurrency: string;
  };
  accomplishments: string[];
  observations: string[];
  unfinishedGoals: Array<{ title: string; progress: number; deadline?: string }>;
  conflicts: ScheduleConflict[];
  upcomingDeadlines: Array<{ kind: 'task' | 'goal' | 'project'; title: string; dueDate: string }>;
  recommendedAdjustments: string[];
  dailySeries: Array<{ label: string; iso: string; tasks: number; habits: number; studyMins: number }>;
  moduleCoverage: Array<{ module: string; records: number }>;
}

export interface EcosystemSnapshotStats {
  todayIso: string;
  totalRecords: number;
  tasksTotal: number;
  tasksPending: number;
  tasksCompleted: number;
  tasksOverdue: number;
  highPriorityPending: number;
  routinesTodayTotal: number;
  routinesTodayDone: number;
  habitsTotal: number;
  habitsDoneToday: number;
  habits7dChecks: number;
  habits7dTarget: number;
  goalsTotal: number;
  goalsAvgProgress: number;
  goalsNeedingAttention: GoalItem[];
  subjectsTotal: number;
  chaptersDone: number;
  chaptersTotal: number;
  studyHours7d: number;
  notesTotal: number;
  eventsToday: CalendarEventItem[];
  eventsUpcoming7d: CalendarEventItem[];
  conflicts: ScheduleConflict[];
  freeSlotsToday: FreeTimeSlot[];
  journalTotal: number;
  workouts7d: number;
  workoutMinutes7d: number;
  meals7d: number;
  alarmsEnabled: number;
  alarmsTotal: number;
  screenMinutes7d: number;
  activeGamingMinutes7d: number;
  careLogs7d: number;
  projectsActive: number;
  projectsTotal: number;
  professionalTotal: number;
  financeMonthIncome: number;
  financeMonthExpenses: number;
  financeCurrency: string;
  knowledgeDocsTotal: number;
}

function toMinutes(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function detectCalendarConflicts(
  events: CalendarEventItem[],
  fromDate: string
): ScheduleConflict[] {
  const byDate = new Map<string, CalendarEventItem[]>();
  for (const e of events) {
    if (e.date < fromDate) continue;
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }

  const conflicts: ScheduleConflict[] = [];
  for (const [date, list] of byDate.entries()) {
    const sorted = [...list].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const aStart = toMinutes(a.startTime);
      const aEnd = toMinutes(a.endTime);
      if (aStart < 0 || aEnd <= aStart) continue;
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        const bStart = toMinutes(b.startTime);
        const bEnd = toMinutes(b.endTime);
        if (bStart < 0 || bEnd <= bStart) continue;
        if (bStart >= aEnd) break;
        const overlap = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
        if (overlap > 0) {
          conflicts.push({
            date,
            eventA: a.title,
            eventB: b.title,
            windowA: `${a.startTime}–${a.endTime}`,
            windowB: `${b.startTime}–${b.endTime}`,
            overlapMinutes: overlap,
          });
        }
      }
    }
  }
  return conflicts.slice(0, 12);
}

export function computeFreeTimeSlots(
  date: string,
  events: CalendarEventItem[],
  routines: RoutineItem[],
  wakeTime = '07:00',
  sleepTime = '22:00'
): FreeTimeSlot[] {
  const dow = getDayOfWeek(date);
  const startDay = toMinutes(wakeTime) >= 0 ? toMinutes(wakeTime) : 7 * 60;
  const endDay = toMinutes(sleepTime) > startDay ? toMinutes(sleepTime) : 22 * 60;

  const busy: Array<[number, number]> = [];
  for (const e of events) {
    if (e.date !== date) continue;
    const s = toMinutes(e.startTime);
    const en = toMinutes(e.endTime);
    if (s >= 0 && en > s) busy.push([Math.max(startDay, s), Math.min(endDay, en)]);
  }
  for (const r of routines) {
    if (r.days.length > 0 && !r.days.includes(dow)) continue;
    const s = toMinutes(r.startTime);
    const en = toMinutes(r.endTime);
    if (s >= 0 && en > s) busy.push([Math.max(startDay, s), Math.min(endDay, en)]);
  }

  busy.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of busy) {
    if (e <= s) continue;
    if (merged.length === 0 || s > merged[merged.length - 1][1]) {
      merged.push([s, e]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
  }

  const free: FreeTimeSlot[] = [];
  let cursor = startDay;
  for (const [s, e] of merged) {
    if (s - cursor >= 30) {
      free.push({
        date,
        startTime: fromMinutes(cursor),
        endTime: fromMinutes(s),
        durationMinutes: s - cursor,
      });
    }
    cursor = Math.max(cursor, e);
  }
  if (endDay - cursor >= 30) {
    free.push({
      date,
      startTime: fromMinutes(cursor),
      endTime: fromMinutes(endDay),
      durationMinutes: endDay - cursor,
    });
  }
  return free;
}

export function computeEcosystemStats(data: IntelligenceDataBundle): EcosystemSnapshotStats {
  const todayIso = getTodayIso(data.timezone);
  const todayDow = getDayOfWeek(todayIso);
  const weekStart = getOffsetDateIso(-6, data.timezone);
  const weekAhead = getOffsetDateIso(7, data.timezone);
  const twoWeeksAhead = getOffsetDateIso(14, data.timezone);
  const currentMonth = todayIso.slice(0, 7);

  const last7Set = new Set(Array.from({ length: 7 }, (_, i) => getOffsetDateIso(-i, data.timezone)));

  const tasksPending = data.tasks.filter((t) => !t.completed);
  const tasksCompleted = data.tasks.filter((t) => t.completed);
  const tasksOverdue = tasksPending.filter((t) => Boolean(t.dueDate && t.dueDate < todayIso));
  const highPriorityPending = tasksPending.filter((t) => t.priority === 'high').length;

  const routinesToday = data.routines.filter((r) => r.days.length === 0 || r.days.includes(todayDow));
  const routinesTodayDone = routinesToday.filter((r) => r.completedDates.includes(todayIso)).length;

  const habitsDoneToday = data.habits.filter((h) => h.completedDates.includes(todayIso)).length;
  const habits7dChecks = data.habits.reduce(
    (sum, h) => sum + h.completedDates.filter((d) => last7Set.has(d)).length,
    0
  );
  const habits7dTarget = data.habits.reduce((sum, h) => sum + h.targetPerWeek, 0);

  const goalsAvgProgress =
    data.goals.length > 0
      ? Math.round(data.goals.reduce((sum, g) => sum + g.progress, 0) / data.goals.length)
      : 0;
  const goalsNeedingAttention = data.goals.filter((g) => {
    if (g.progress >= 100) return false;
    if (g.deadline && g.deadline <= twoWeeksAhead) return true;
    return g.progress < 30;
  });

  const chaptersDone = data.subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.completed).length,
    0
  );
  const chaptersTotal = data.subjects.reduce((sum, s) => sum + s.chapters.length, 0);
  const studyMinutes7d = data.studySessions
    .filter((s) => s.completed && s.date >= weekStart && s.date <= todayIso)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const eventsToday = data.events
    .filter((e) => e.date === todayIso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const eventsUpcoming7d = data.events
    .filter((e) => e.date >= todayIso && e.date <= weekAhead)
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));

  const conflicts = detectCalendarConflicts(data.events, todayIso);
  const freeSlotsToday = computeFreeTimeSlots(
    todayIso,
    data.events,
    data.routines,
    data.profile?.wakeTime || '07:00',
    data.profile?.sleepTime || '22:00'
  );

  const workouts7dList = data.workouts.filter((w) => w.date >= weekStart && w.date <= todayIso);
  const meals7d = data.mealLogs.filter((m) => m.date >= weekStart && m.date <= todayIso).length;
  const gaming7d = data.gamingSessions.filter((g) => g.date >= weekStart && g.date <= todayIso);
  const screenMinutes7d = gaming7d
    .filter((g) => g.kind === 'screen')
    .reduce((sum, g) => sum + g.durationMinutes, 0);
  const activeGamingMinutes7d = gaming7d
    .filter((g) => g.kind === 'active_physical')
    .reduce((sum, g) => sum + g.durationMinutes, 0);

  const careLogs7d = data.careLogs.filter((c) => c.date >= weekStart && c.date <= todayIso).length;
  const projectsActive = data.projects.filter((p) => p.status === 'active' || p.status === 'review').length;

  const monthFin = data.financeEntries.filter((f) => f.date.startsWith(currentMonth));
  const financeMonthIncome = monthFin.filter((f) => f.kind === 'income').reduce((a, b) => a + b.amount, 0);
  const financeMonthExpenses = monthFin.filter((f) => f.kind === 'expense').reduce((a, b) => a + b.amount, 0);
  const financeCurrency = monthFin[0]?.currency || data.financeEntries[0]?.currency || '₹';

  const totalRecords =
    data.tasks.length +
    data.routines.length +
    data.habits.length +
    data.goals.length +
    data.subjects.length +
    data.studySessions.length +
    data.notes.length +
    data.events.length +
    data.journalEntries.length +
    data.workouts.length +
    data.mealLogs.length +
    data.alarms.length +
    data.gamingSessions.length +
    data.careLogs.length +
    data.projects.length +
    data.professionalItems.length +
    data.financeEntries.length +
    data.knowledgeDocs.length;

  return {
    todayIso,
    totalRecords,
    tasksTotal: data.tasks.length,
    tasksPending: tasksPending.length,
    tasksCompleted: tasksCompleted.length,
    tasksOverdue: tasksOverdue.length,
    highPriorityPending,
    routinesTodayTotal: routinesToday.length,
    routinesTodayDone,
    habitsTotal: data.habits.length,
    habitsDoneToday,
    habits7dChecks,
    habits7dTarget,
    goalsTotal: data.goals.length,
    goalsAvgProgress,
    goalsNeedingAttention,
    subjectsTotal: data.subjects.length,
    chaptersDone,
    chaptersTotal,
    studyHours7d: Number((studyMinutes7d / 60).toFixed(1)),
    notesTotal: data.notes.length,
    eventsToday,
    eventsUpcoming7d,
    conflicts,
    freeSlotsToday,
    journalTotal: data.journalEntries.length,
    workouts7d: workouts7dList.length,
    workoutMinutes7d: workouts7dList.reduce((sum, w) => sum + w.durationMinutes, 0),
    meals7d,
    alarmsEnabled: data.alarms.filter((a) => a.enabled).length,
    alarmsTotal: data.alarms.length,
    screenMinutes7d,
    activeGamingMinutes7d,
    careLogs7d,
    projectsActive,
    projectsTotal: data.projects.length,
    professionalTotal: data.professionalItems.length,
    financeMonthIncome,
    financeMonthExpenses,
    financeCurrency,
    knowledgeDocsTotal: data.knowledgeDocs.length,
  };
}

export function generateDeterministicRecommendations(
  data: IntelligenceDataBundle,
  stats?: EcosystemSnapshotStats
): IntelligenceRecommendation[] {
  const s = stats ?? computeEcosystemStats(data);
  const recs: IntelligenceRecommendation[] = [];

  if (s.conflicts.length > 0) {
    const first = s.conflicts[0];
    recs.push({
      id: 'calendar-conflict',
      category: 'calendar',
      severity: 'warning',
      title: `${s.conflicts.length} overlapping calendar ${s.conflicts.length === 1 ? 'event' : 'events'} detected`,
      detail: `On ${first.date}, "${first.eventA}" (${first.windowA}) overlaps "${first.eventB}" (${first.windowB}) by ${first.overlapMinutes} min.`,
      basis: 'Calendar module time overlap scan',
      suggestedAction: 'Adjust one of the conflicting events in Calendar or ask the Smart Planner to reschedule.',
    });
  }

  if (s.tasksOverdue > 0) {
    const overdueSample = data.tasks
      .filter((t) => !t.completed && t.dueDate && t.dueDate < s.todayIso)
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 3)
      .map((t) => `"${t.title}" (${t.dueDate})`)
      .join(', ');
    recs.push({
      id: 'tasks-overdue',
      category: 'tasks',
      severity: 'action',
      title: `${s.tasksOverdue} overdue ${s.tasksOverdue === 1 ? 'task needs' : 'tasks need'} review`,
      detail: `Past-due items: ${overdueSample}. Consider completing, deferring realistically, or removing outdated tasks.`,
      basis: 'Tasks due date comparison against today',
      suggestedAction: 'Open Smart Planner to assign overdue tasks into available time blocks.',
    });
  }

  if (s.highPriorityPending >= 4) {
    recs.push({
      id: 'tasks-high-load',
      category: 'tasks',
      severity: 'info',
      title: `${s.highPriorityPending} high-priority tasks are open simultaneously`,
      detail: 'Keeping 1–3 clear priorities for today generally makes execution smoother and reduces context switching.',
      basis: 'Pending task priority distribution',
    });
  }

  const upcomingDeadlineGoals = s.goalsNeedingAttention.filter(
    (g) => g.deadline && g.deadline >= s.todayIso && g.progress < 80
  );
  if (upcomingDeadlineGoals.length > 0) {
    const g = upcomingDeadlineGoals[0];
    recs.push({
      id: 'goal-deadline',
      category: 'goals',
      severity: 'warning',
      title: `Goal approaching deadline: "${g.title}"`,
      detail: `Currently at ${g.progress}% progress with deadline ${g.deadline}. Breaking remaining work into small milestones can keep pace realistic.`,
      basis: 'Goals progress and deadline tracking',
    });
  } else if (s.goalsNeedingAttention.length > 0) {
    recs.push({
      id: 'goal-attention',
      category: 'goals',
      severity: 'info',
      title: `${s.goalsNeedingAttention.length} ${s.goalsNeedingAttention.length === 1 ? 'goal is' : 'goals are'} below 30% progress`,
      detail: `Items needing a next milestone: ${s.goalsNeedingAttention
        .slice(0, 3)
        .map((g) => `"${g.title}" (${g.progress}%)`)
        .join(', ')}.`,
      basis: 'Goals completion records',
    });
  }

  const unfinishedChapters = s.chaptersTotal - s.chaptersDone;
  if (s.subjectsTotal > 0 && unfinishedChapters > 0 && s.studyHours7d < 2) {
    recs.push({
      id: 'study-pace',
      category: 'study',
      severity: 'info',
      title: `${unfinishedChapters} study ${unfinishedChapters === 1 ? 'chapter remains' : 'chapters remain'} across ${s.subjectsTotal} subjects`,
      detail: `Only ${s.studyHours7d}h of completed study sessions were logged over the last 7 days.`,
      basis: 'Study OS subjects and completed session logs',
      suggestedAction: 'Schedule one or two focused 45-minute revision sessions with short breaks.',
    });
  }

  if (s.habitsTotal > 0 && s.habits7dTarget > 0) {
    const ratio = s.habits7dChecks / s.habits7dTarget;
    if (ratio < 0.5) {
      recs.push({
        id: 'habits-consistency',
        category: 'habits',
        severity: 'info',
        title: `Habit check-ins are at ${s.habits7dChecks}/${s.habits7dTarget} this week`,
        detail: 'If weekly targets feel crowded, trimming targets slightly to sustainable daily anchors often helps consistency.',
        basis: 'Habits 7-day log history',
      });
    }
  }

  const longScreenWithoutBreaks = data.gamingSessions.filter(
    (g) =>
      g.kind === 'screen' &&
      g.date >= getOffsetDateIso(-6, data.timezone) &&
      g.durationMinutes >= 90 &&
      !g.breakTaken
  );
  if (longScreenWithoutBreaks.length > 0) {
    recs.push({
      id: 'screen-breaks',
      category: 'balance',
      severity: 'info',
      title: `${longScreenWithoutBreaks.length} long screen ${longScreenWithoutBreaks.length === 1 ? 'session' : 'sessions'} logged without breaks`,
      detail: 'Adding a brief stretch, eye-rest, or water break during sessions over 90 minutes supports focus and comfort.',
      basis: 'Screen & Gaming duration and break logs',
    });
  }

  const recentCare = data.careLogs.filter((c) => c.date >= getOffsetDateIso(-6, data.timezone));
  const sleepEntries = recentCare.filter((c) => typeof c.sleepHours === 'number' && c.sleepHours > 0);
  if (sleepEntries.length >= 2) {
    const avgSleep = sleepEntries.reduce((a, b) => a + (b.sleepHours || 0), 0) / sleepEntries.length;
    if (avgSleep < 6.5) {
      recs.push({
        id: 'care-sleep',
        category: 'wellness',
        severity: 'info',
        title: `Average recorded sleep is ${avgSleep.toFixed(1)}h across ${sleepEntries.length} logs`,
        detail: 'Protecting an earlier wind-down window on busier days may support steadier focus and energy.',
        basis: 'Personal Care sleep logs (last 7 days)',
      });
    }
  }

  if (s.freeSlotsToday.length > 0 && s.tasksPending > 0 && s.eventsToday.length > 0) {
    const largest = [...s.freeSlotsToday].sort((a, b) => b.durationMinutes - a.durationMinutes)[0];
    if (largest.durationMinutes >= 60) {
      recs.push({
        id: 'free-block',
        category: 'calendar',
        severity: 'info',
        title: `Open focus block available today: ${largest.startTime}–${largest.endTime}`,
        detail: `You have a ${largest.durationMinutes}-minute clear window free of calendar events and routines.`,
        basis: 'Calendar and Routine availability scan',
      });
    }
  }

  if (s.financeMonthExpenses > s.financeMonthIncome && s.financeMonthIncome > 0) {
    recs.push({
      id: 'finance-ratio',
      category: 'finance',
      severity: 'warning',
      title: 'Recorded monthly expenses exceed recorded income',
      detail: `Expenses (${s.financeCurrency}${s.financeMonthExpenses.toLocaleString()}) are above income (${s.financeCurrency}${s.financeMonthIncome.toLocaleString()}) this month based strictly on logged entries.`,
      basis: 'Finance OS current-month ledger entries',
    });
  }

  if (s.totalRecords === 0) {
    recs.push({
      id: 'getting-started',
      category: 'tasks',
      severity: 'info',
      title: 'Start by adding your real tasks, routines, or goals',
      detail: 'No records are saved yet. Once you add items across LifeOS modules, real-time insights, conflict detection, and reports will populate automatically.',
      basis: 'Empty workspace state',
    });
  }

  return recs;
}

export function buildPeriodReport(
  data: IntelligenceDataBundle,
  period: ReportPeriod
): PeriodReport {
  const todayIso = getTodayIso(data.timezone);
  const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
  const startDate = getOffsetDateIso(-(days - 1), data.timezone);
  const endDate = todayIso;
  const label =
    period === 'daily'
      ? `Daily Report (${todayIso})`
      : period === 'weekly'
      ? `Weekly Report (${startDate} to ${endDate})`
      : `Monthly Report (${startDate} to ${endDate})`;

  const inRange = (iso?: string) => Boolean(iso && iso >= startDate && iso <= endDate);

  const tasksCompleted = data.tasks.filter((t) => {
    if (!t.completed) return false;
    const d = t.completedAt?.slice(0, 10) || t.dueDate;
    return inRange(d);
  }).length;
  const tasksPending = data.tasks.filter((t) => !t.completed).length;
  const tasksOverdue = data.tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayIso).length;

  const routinesCompleted = data.routines.reduce(
    (sum, r) => sum + r.completedDates.filter((d) => inRange(d)).length,
    0
  );
  const habitsLogged = data.habits.reduce(
    (sum, h) => sum + h.completedDates.filter((d) => inRange(d)).length,
    0
  );

  const studyInPeriod = data.studySessions.filter((s) => s.completed && inRange(s.date));
  const studyMinutes = studyInPeriod.reduce((sum, s) => sum + s.durationMinutes, 0);

  const workoutsInPeriod = data.workouts.filter((w) => inRange(w.date));
  const workoutMinutes = workoutsInPeriod.reduce((sum, w) => sum + w.durationMinutes, 0);

  const mealsLogged = data.mealLogs.filter((m) => inRange(m.date)).length;
  const journalCount = data.journalEntries.filter((j) => inRange(j.date)).length;

  const careInPeriod = data.careLogs.filter((c) => inRange(c.date));
  const sleepEntries = careInPeriod.filter((c) => typeof c.sleepHours === 'number' && c.sleepHours > 0);
  const avgSleepHours =
    sleepEntries.length > 0
      ? Number((sleepEntries.reduce((a, b) => a + (b.sleepHours || 0), 0) / sleepEntries.length).toFixed(1))
      : null;
  const avgWaterGlasses =
    careInPeriod.length > 0
      ? Number((careInPeriod.reduce((a, b) => a + b.waterGlasses, 0) / careInPeriod.length).toFixed(1))
      : null;

  const gamingInPeriod = data.gamingSessions.filter((g) => inRange(g.date));
  const screenMinutes = gamingInPeriod
    .filter((g) => g.kind === 'screen')
    .reduce((sum, g) => sum + g.durationMinutes, 0);
  const activeGamingMinutes = gamingInPeriod
    .filter((g) => g.kind === 'active_physical')
    .reduce((sum, g) => sum + g.durationMinutes, 0);

  const projectsActive = data.projects.filter((p) => p.status === 'active' || p.status === 'review').length;
  const projectsCompleted = data.projects.filter((p) => p.status === 'completed').length;

  const finInPeriod = data.financeEntries.filter((f) => inRange(f.date));
  const financeIncome = finInPeriod.filter((f) => f.kind === 'income').reduce((a, b) => a + b.amount, 0);
  const financeExpenses = finInPeriod.filter((f) => f.kind === 'expense').reduce((a, b) => a + b.amount, 0);
  const financeSavings = finInPeriod.filter((f) => f.kind === 'saving').reduce((a, b) => a + b.amount, 0);
  const financeCurrency = finInPeriod[0]?.currency || data.financeEntries[0]?.currency || '₹';

  const accomplishments: string[] = [];
  if (tasksCompleted > 0) accomplishments.push(`Completed ${tasksCompleted} ${tasksCompleted === 1 ? 'task' : 'tasks'}.`);
  if (habitsLogged > 0) accomplishments.push(`Logged ${habitsLogged} habit check-ins.`);
  if (routinesCompleted > 0) accomplishments.push(`Completed ${routinesCompleted} scheduled routine blocks.`);
  if (studyMinutes > 0) accomplishments.push(`Finished ${(studyMinutes / 60).toFixed(1)} hours of study across ${studyInPeriod.length} sessions.`);
  if (workoutsInPeriod.length > 0) accomplishments.push(`Recorded ${workoutsInPeriod.length} workouts (${workoutMinutes} min total).`);
  if (journalCount > 0) accomplishments.push(`Wrote ${journalCount} daily journal ${journalCount === 1 ? 'entry' : 'entries'}.`);
  if (projectsCompleted > 0) accomplishments.push(`${projectsCompleted} project(s) marked completed.`);
  if (accomplishments.length === 0) {
    accomplishments.push('No completed activities were logged during this period.');
  }

  const observations: string[] = [];
  if (tasksOverdue > 0) observations.push(`${tasksOverdue} pending task(s) are currently past their due date.`);
  if (avgSleepHours !== null) observations.push(`Average logged sleep: ${avgSleepHours} hours across ${sleepEntries.length} records.`);
  if (avgWaterGlasses !== null) observations.push(`Average logged water intake: ${avgWaterGlasses} glasses/day.`);
  if (screenMinutes > 0 || activeGamingMinutes > 0) {
    observations.push(`Screen sessions: ${screenMinutes} min · Active physical gaming: ${activeGamingMinutes} min.`);
  }
  if (finInPeriod.length > 0) {
    observations.push(
      `Recorded net cash flow: ${financeCurrency}${(financeIncome - financeExpenses).toLocaleString()} (Income ${financeCurrency}${financeIncome.toLocaleString()}, Expenses ${financeCurrency}${financeExpenses.toLocaleString()}).`
    );
  }
  if (observations.length === 0) {
    observations.push('Log more daily activities across modules to unlock period trend observations.');
  }

  const unfinishedGoals = data.goals
    .filter((g) => g.progress < 100)
    .sort((a, b) => a.progress - b.progress)
    .slice(0, 8)
    .map((g) => ({ title: g.title, progress: g.progress, deadline: g.deadline }));

  const conflicts = detectCalendarConflicts(data.events, todayIso);

  const upcomingWindow = getOffsetDateIso(14, data.timezone);
  const upcomingDeadlines: PeriodReport['upcomingDeadlines'] = [
    ...data.tasks
      .filter((t) => !t.completed && t.dueDate && t.dueDate >= todayIso && t.dueDate <= upcomingWindow)
      .map((t) => ({ kind: 'task' as const, title: t.title, dueDate: t.dueDate! })),
    ...data.goals
      .filter((g) => g.progress < 100 && g.deadline && g.deadline >= todayIso && g.deadline <= upcomingWindow)
      .map((g) => ({ kind: 'goal' as const, title: g.title, dueDate: g.deadline! })),
    ...data.projects
      .filter((p) => p.status !== 'completed' && p.dueDate && p.dueDate >= todayIso && p.dueDate <= upcomingWindow)
      .map((p) => ({ kind: 'project' as const, title: p.title, dueDate: p.dueDate! })),
  ]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 12);

  const recommendedAdjustments = generateDeterministicRecommendations(data)
    .slice(0, 5)
    .map((r) => `${r.title} — ${r.suggestedAction || r.detail}`);

  const chartDays = period === 'daily' ? 1 : period === 'weekly' ? 7 : 14;
  const dailySeries = Array.from({ length: chartDays }, (_, idx) => {
    const iso = getOffsetDateIso(idx - (chartDays - 1), data.timezone);
    const shortLabel =
      chartDays === 1
        ? 'Today'
        : new Intl.DateTimeFormat('en-US', {
            month: chartDays > 7 ? 'numeric' : undefined,
            day: chartDays > 7 ? 'numeric' : undefined,
            weekday: chartDays <= 7 ? 'short' : undefined,
            timeZone: 'UTC',
          }).format(new Date(`${iso}T12:00:00Z`));
    return {
      label: shortLabel,
      iso,
      tasks: data.tasks.filter(
        (t) => t.completed && (t.completedAt?.slice(0, 10) === iso || (!t.completedAt && t.dueDate === iso))
      ).length,
      habits: data.habits.filter((h) => h.completedDates.includes(iso)).length,
      studyMins: data.studySessions
        .filter((s) => s.completed && s.date === iso)
        .reduce((a, b) => a + b.durationMinutes, 0),
    };
  });

  const moduleCoverage = [
    { module: 'Tasks', records: data.tasks.length },
    { module: 'Routine', records: data.routines.length },
    { module: 'Study OS', records: data.subjects.length + data.studySessions.length },
    { module: 'Habits', records: data.habits.length },
    { module: 'Goals', records: data.goals.length },
    { module: 'Notes', records: data.notes.length },
    { module: 'Calendar', records: data.events.length },
    { module: 'Daily Journal', records: data.journalEntries.length },
    { module: 'Fitness OS', records: data.workouts.length },
    { module: 'Nutrition', records: data.mealLogs.length },
    { module: 'Alarms', records: data.alarms.length },
    { module: 'Screen & Gaming', records: data.gamingSessions.length },
    { module: 'Personal Care', records: data.careLogs.length },
    { module: 'Workspaces', records: data.projects.length + data.professionalItems.length },
    { module: 'Finance OS', records: data.financeEntries.length },
    { module: 'Knowledge OS', records: data.knowledgeDocs.length },
  ];

  return {
    period,
    label,
    startDate,
    endDate,
    generatedAt: new Date().toISOString(),
    metrics: {
      tasksCompleted,
      tasksPending,
      tasksOverdue,
      routinesCompleted,
      habitsLogged,
      studyHours: Number((studyMinutes / 60).toFixed(1)),
      studySessionsCompleted: studyInPeriod.length,
      workoutsCompleted: workoutsInPeriod.length,
      workoutMinutes,
      mealsLogged,
      journalEntries: journalCount,
      careLogs: careInPeriod.length,
      avgSleepHours,
      avgWaterGlasses,
      screenMinutes,
      activeGamingMinutes,
      projectsActive,
      projectsCompleted,
      knowledgeDocsAdded: data.knowledgeDocs.length,
      financeIncome,
      financeExpenses,
      financeSavings,
      financeCurrency,
    },
    accomplishments,
    observations,
    unfinishedGoals,
    conflicts,
    upcomingDeadlines,
    recommendedAdjustments,
    dailySeries,
    moduleCoverage,
  };
}

export function reportToMarkdown(report: PeriodReport): string {
  const m = report.metrics;
  const lines = [
    `# LifeOS Intelligence Engine — ${report.label}`,
    `Generated: ${new Date(report.generatedAt).toLocaleString()}`,
    `Range: ${report.startDate} to ${report.endDate}`,
    '',
    '## Key Verified Metrics',
    `- Tasks completed: ${m.tasksCompleted} (${m.tasksPending} pending, ${m.tasksOverdue} overdue)`,
    `- Routine blocks completed: ${m.routinesCompleted}`,
    `- Habit check-ins logged: ${m.habitsLogged}`,
    `- Study time: ${m.studyHours}h (${m.studySessionsCompleted} sessions)`,
    `- Workouts: ${m.workoutsCompleted} (${m.workoutMinutes} min)`,
    `- Meals logged: ${m.mealsLogged}`,
    `- Journal entries: ${m.journalEntries}`,
    `- Personal care logs: ${m.careLogs}${m.avgSleepHours !== null ? ` (avg sleep ${m.avgSleepHours}h)` : ''}`,
    `- Screen & Gaming: ${m.screenMinutes} min screen / ${m.activeGamingMinutes} min active`,
    `- Active projects: ${m.projectsActive} (${m.projectsCompleted} completed)`,
    `- Finance (${m.financeCurrency}): Income ${m.financeIncome}, Expenses ${m.financeExpenses}, Savings ${m.financeSavings}`,
    '',
    '## Accomplishments',
    ...report.accomplishments.map((a) => `- ${a}`),
    '',
    '## Observations',
    ...report.observations.map((o) => `- ${o}`),
    '',
    '## Unfinished Goals',
    ...(report.unfinishedGoals.length > 0
      ? report.unfinishedGoals.map((g) => `- ${g.title}: ${g.progress}%${g.deadline ? ` (due ${g.deadline})` : ''}`)
      : ['- None']),
    '',
    '## Upcoming Deadlines (Next 14 Days)',
    ...(report.upcomingDeadlines.length > 0
      ? report.upcomingDeadlines.map((d) => `- [${d.kind}] ${d.title} — ${d.dueDate}`)
      : ['- None']),
    '',
    '## Scheduling Conflicts',
    ...(report.conflicts.length > 0
      ? report.conflicts.map(
          (c) => `- ${c.date}: ${c.eventA} (${c.windowA}) overlaps ${c.eventB} (${c.windowB}) by ${c.overlapMinutes} min`
        )
      : ['- None detected']),
    '',
    '## Recommended Adjustments',
    ...(report.recommendedAdjustments.length > 0
      ? report.recommendedAdjustments.map((r) => `- ${r}`)
      : ['- Keep current balanced pace.']),
    '',
    '---',
    'All metrics are calculated strictly from recorded LifeOS data. No fabricated values are included.',
  ];
  return lines.join('\n');
}

export function tryAnswerLocally(
  query: string,
  data: IntelligenceDataBundle
): { matched: boolean; text: string; suggestedTab?: 'overview' | 'planner' | 'recommendations' | 'reports' } {
  const q = query.trim().toLowerCase();
  const stats = computeEcosystemStats(data);

  if (/how many tasks.*pending|pending tasks|overdue tasks/.test(q)) {
    const overdue = data.tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < stats.todayIso);
    const pending = data.tasks.filter((t) => !t.completed);
    const top = pending
      .slice(0, 6)
      .map((t) => `- ${t.title} (${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ''})`)
      .join('\n');
    return {
      matched: true,
      text:
        pending.length === 0
          ? 'You currently have 0 pending tasks in LifeOS.'
          : `You have **${pending.length} pending task${pending.length === 1 ? '' : 's'}** (${overdue.length} overdue, ${stats.highPriorityPending} high priority).\n\n${top}${pending.length > 6 ? `\n- ...and ${pending.length - 6} more in Tasks` : ''}`,
    };
  }

  if (/which goals need attention|goals need attention|stalled goals|goal progress/.test(q)) {
    const needs = stats.goalsNeedingAttention;
    if (data.goals.length === 0) {
      return { matched: true, text: 'No goals are currently recorded in LifeOS. Add one in Goals to start tracking milestones.' };
    }
    if (needs.length === 0) {
      return {
        matched: true,
        text: `All ${data.goals.length} active goals are progressing smoothly (average progress: ${stats.goalsAvgProgress}%).`,
      };
    }
    return {
      matched: true,
      text: `**${needs.length} goal${needs.length === 1 ? '' : 's'} need attention** (average across all goals: ${stats.goalsAvgProgress}%):\n\n${needs
        .slice(0, 6)
        .map((g) => `- ${g.title}: ${g.progress}%${g.deadline ? ` (deadline ${g.deadline})` : ''}`)
        .join('\n')}`,
    };
  }

  if (/show my weekly progress|weekly progress|weekly summary/.test(q)) {
    const rep = buildPeriodReport(data, 'weekly');
    return {
      matched: true,
      suggestedTab: 'reports',
      text: [
        `**${rep.label}**`,
        `- Tasks completed: ${rep.metrics.tasksCompleted} (${rep.metrics.tasksPending} pending, ${rep.metrics.tasksOverdue} overdue)`,
        `- Habits logged: ${rep.metrics.habitsLogged}`,
        `- Routine blocks completed: ${rep.metrics.routinesCompleted}`,
        `- Study time: ${rep.metrics.studyHours}h (${rep.metrics.studySessionsCompleted} sessions)`,
        `- Workouts logged: ${rep.metrics.workoutsCompleted} (${rep.metrics.workoutMinutes} min)`,
        `- Journal entries: ${rep.metrics.journalEntries}`,
        '',
        'Open the **Reports** tab to view charts or export as PDF.',
      ].join('\n'),
    };
  }

  if (/generate my monthly report|monthly report/.test(q)) {
    const rep = buildPeriodReport(data, 'monthly');
    return {
      matched: true,
      suggestedTab: 'reports',
      text: [
        `**${rep.label}** is ready from your verified records.`,
        `- Tasks completed: ${rep.metrics.tasksCompleted}`,
        `- Study time: ${rep.metrics.studyHours}h`,
        `- Workouts: ${rep.metrics.workoutsCompleted} (${rep.metrics.workoutMinutes} min)`,
        `- Habit check-ins: ${rep.metrics.habitsLogged}`,
        '',
        'Switched to the **Reports** view so you can review or export a printable PDF.',
      ].join('\n'),
    };
  }

  if (/conflict|overlap|free time|available time/.test(q)) {
    const conflictText =
      stats.conflicts.length > 0
        ? stats.conflicts
            .slice(0, 4)
            .map((c) => `- ${c.date}: "${c.eventA}" (${c.windowA}) overlaps "${c.eventB}" (${c.windowB})`)
            .join('\n')
        : '- No overlapping calendar events detected.';
    const freeText =
      stats.freeSlotsToday.length > 0
        ? stats.freeSlotsToday
            .slice(0, 5)
            .map((f) => `- ${f.startTime}–${f.endTime} (${f.durationMinutes} min)`)
            .join('\n')
        : '- No open 30+ minute windows detected today.';
    return {
      matched: true,
      suggestedTab: 'planner',
      text: `**Calendar Conflicts**\n${conflictText}\n\n**Available Time Today (${stats.todayIso})**\n${freeText}`,
    };
  }

  return { matched: false, text: '' };
}
