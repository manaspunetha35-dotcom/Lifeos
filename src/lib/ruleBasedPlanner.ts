import type {
  CalendarEventItem as EventItem,
  GoalItem,
  HabitItem,
  RoutineItem,
  StudySessionItem as StudySession,
  SubjectItem,
  TaskItem,
} from '../types/lifeos';

export type PlanType = 'daily' | 'weekly' | 'routine' | 'study';

export type PlanBlockTarget = 'event' | 'task' | 'routine' | 'study_session';

export interface PlanBlock {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes: number;
  category: string;
  target: PlanBlockTarget;
  priority: 'low' | 'medium' | 'high';
  kind: 'task' | 'study' | 'goal' | 'habit' | 'break' | 'buffer' | 'routine' | 'workout' | 'review';
  notes: string;
  selected: boolean;
  sourceId?: string;
  subjectId?: string;
  subjectName?: string;
  days?: number[];
}

export interface GeneratedSchedulePlan {
  title: string;
  summary: string;
  planType: PlanType;
  generatedAt: string;
  blocks: PlanBlock[];
  conflictsDetected: string[];
  notes: string[];
  stats: {
    workMinutes: number;
    breakMinutes: number;
    freeMinutes: number;
    tasksScheduled: number;
    studyBlocks: number;
  };
}

interface TimeInterval {
  start: number;
  end: number;
  label: string;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function timeToMinutes(hhmm: string | undefined, fallback = 540): number {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return fallback;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function minutesToTime(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? `${isoDate}T12:00:00Z` : new Date().toISOString();
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeekFromIso(isoDate: string): number {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? `${isoDate}T12:00:00Z` : new Date().toISOString();
  return new Date(base).getUTCDay();
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T12:00:00Z`);
  const b = Date.parse(`${toIso}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function detectOverlaps(intervals: TimeInterval[], dateLabel?: string): string[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const warnings: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].start >= sorted[i].end) break;
      const prefix = dateLabel ? `${dateLabel}: ` : '';
      warnings.push(
        `${prefix}"${sorted[i].label}" (${minutesToTime(sorted[i].start)}–${minutesToTime(sorted[i].end)}) overlaps with "${sorted[j].label}" (${minutesToTime(sorted[j].start)}–${minutesToTime(sorted[j].end)}).`
      );
    }
  }
  return warnings;
}

function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: TimeInterval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
      last.label = `${last.label}, ${cur.label}`;
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function computeFreeWindows(busy: TimeInterval[], windowStart: number, windowEnd: number): Array<{ start: number; end: number }> {
  if (windowEnd <= windowStart) return [];
  const merged = mergeIntervals(
    busy
      .filter((b) => b.end > windowStart && b.start < windowEnd)
      .map((b) => ({ ...b, start: Math.max(windowStart, b.start), end: Math.min(windowEnd, b.end) }))
  );
  const windows: Array<{ start: number; end: number }> = [];
  let cursor = windowStart;
  for (const b of merged) {
    if (b.start - cursor >= 15) {
      windows.push({ start: cursor, end: b.start });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (windowEnd - cursor >= 15) {
    windows.push({ start: cursor, end: windowEnd });
  }
  return windows;
}

function collectBusyForDate(events: EventItem[], routines: RoutineItem[], dateIso: string): TimeInterval[] {
  const dow = dayOfWeekFromIso(dateIso);
  const busy: TimeInterval[] = [];
  for (const ev of events) {
    if (ev.date !== dateIso) continue;
    const s = timeToMinutes(ev.startTime, -1);
    const e = timeToMinutes(ev.endTime, s + 60);
    if (s >= 0 && e > s) busy.push({ start: s, end: e, label: ev.title });
  }
  for (const r of routines) {
    const runsToday = !Array.isArray(r.days) || r.days.length === 0 || r.days.includes(dow);
    if (!runsToday) continue;
    const s = timeToMinutes(r.startTime, -1);
    const e = timeToMinutes(r.endTime, s + 30);
    if (s >= 0 && e > s) busy.push({ start: s, end: e, label: `Routine: ${r.title}` });
  }
  return busy;
}

function scoreTask(task: TaskItem, refDateIso: string, keywords: string[]): number {
  let score = task.priority === 'high' ? 40 : task.priority === 'medium' ? 22 : 8;
  if (task.dueDate) {
    const delta = diffDaysIso(refDateIso, task.dueDate);
    if (delta < 0) score += 100 + Math.min(40, Math.abs(delta) * 4); // Overdue first
    else if (delta === 0) score += 80; // Due today
    else if (delta <= 2) score += 55;
    else if (delta <= 7) score += 35;
    else score += 10;
  } else {
    score += 12;
  }
  if (task.goalId) score += 15;
  if (keywords.length > 0) {
    const hay = `${task.title} ${task.category} ${task.description || ''}`.toLowerCase();
    if (keywords.some((k) => hay.includes(k))) score += 22;
  }
  return score;
}

function extractKeywords(text?: string): string[] {
  if (!text) return [];
  const stop = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'plan', 'day', 'week', 'my', 'today', 'tomorrow', 'need', 'want', 'make', 'build', 'from', 'into', 'about', 'focus']);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w))
    .slice(0, 8);
}

function estimateTaskDuration(task: TaskItem, focusMinutes: number): number {
  if (task.priority === 'high') return focusMinutes;
  if (task.priority === 'medium') return Math.max(25, Math.min(focusMinutes, 45));
  return Math.max(20, Math.min(focusMinutes, 30));
}

function makeBlockId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------------------
// 1. DAILY PLAN GENERATOR
// ---------------------------------------------------------------------------
export function generateDailyPlan(input: {
  targetDateIso: string;
  dayStart: string; // e.g. "08:00"
  dayEnd: string; // e.g. "21:00"
  focusMinutes: number;
  breakMinutes: number;
  goalPrompt?: string;
  tasks: TaskItem[];
  events: EventItem[];
  routines: RoutineItem[];
  goals: GoalItem[];
  habits?: HabitItem[];
}): GeneratedSchedulePlan {
  const {
    targetDateIso,
    tasks,
    events,
    routines,
    goals,
    habits = [],
    goalPrompt = '',
  } = input;

  const focusMin = Math.max(20, Math.min(120, Math.round(input.focusMinutes || 50)));
  const breakMin = Math.max(5, Math.min(30, Math.round(input.breakMinutes || 10)));
  const startMin = timeToMinutes(input.dayStart, 8 * 60);
  const endMin = Math.max(startMin + 60, timeToMinutes(input.dayEnd, 21 * 60));
  const keywords = extractKeywords(goalPrompt);

  const busy = collectBusyForDate(events, routines, targetDateIso);
  const conflictsDetected = detectOverlaps(busy, targetDateIso);

  // Reserve a healthy lunch window if completely clear and day spans lunch
  const lunchStart = 12 * 60 + 30;
  const lunchEnd = 13 * 60 + 15;
  const lunchFree = startMin <= lunchStart && endMin >= lunchEnd && !busy.some((b) => overlaps(b.start, b.end, lunchStart, lunchEnd));
  const workingBusy = lunchFree
    ? [...busy, { start: lunchStart, end: lunchEnd, label: 'Lunch & Recharge' }]
    : busy;

  const windows = computeFreeWindows(workingBusy, startMin, endMin);

  // Build prioritized queue of tasks & active goal next-steps
  interface QueueItem {
    title: string;
    duration: number;
    category: string;
    priority: 'low' | 'medium' | 'high';
    kind: PlanBlock['kind'];
    target: PlanBlockTarget;
    notes: string;
    sourceId?: string;
    score: number;
  }

  const queue: QueueItem[] = tasks
    .filter((t) => !t.completed)
    .map((t) => ({
      title: t.title,
      duration: estimateTaskDuration(t, focusMin),
      category: t.category || 'Tasks',
      priority: t.priority,
      kind: 'task' as const,
      target: 'event' as const,
      notes: t.dueDate
        ? t.dueDate < targetDateIso
          ? `Overdue task (was due ${t.dueDate}) · Priority: ${t.priority}`
          : `Due ${t.dueDate} · Priority: ${t.priority}`
        : `Prioritized by ${t.priority} urgency`,
      sourceId: t.id,
      score: scoreTask(t, targetDateIso, keywords),
    }))
    .sort((a, b) => b.score - a.score);

  // If user typed a custom daily goal not covered by existing tasks, prioritize it near the top
  if (goalPrompt.trim().length >= 4) {
    const promptLower = goalPrompt.trim().toLowerCase();
    const alreadyCovered = queue.some((q) => q.title.toLowerCase().includes(promptLower.slice(0, 12)));
    if (!alreadyCovered) {
      queue.unshift({
        title: `Focus: ${goalPrompt.trim().slice(0, 90)}`,
        duration: focusMin,
        category: 'Priority Focus',
        priority: 'high',
        kind: 'goal',
        target: 'event',
        notes: 'Scheduled from your custom daily focus goal.',
        score: 200,
      });
    }
  }

  // Pull up to 2 unfinished goal milestones if queue is light
  if (queue.length < 4) {
    for (const g of goals.filter((x) => x.progress < 100)) {
      const nextMs = g.milestones.find((m) => !m.done);
      if (!nextMs) continue;
      queue.push({
        title: `${g.title}: ${nextMs.title}`,
        duration: Math.max(30, Math.min(focusMin, 45)),
        category: g.category || 'Goals',
        priority: 'medium',
        kind: 'goal',
        target: 'event',
        notes: `Next milestone toward goal (${g.progress}% complete).`,
        sourceId: g.id,
        score: 30,
      });
    }
  }

  // Pull pending habits if today
  const pendingHabits = habits.filter((h) => !h.completedDates.includes(targetDateIso)).slice(0, 2);

  const blocks: PlanBlock[] = [];
  let idx = 0;
  let workMinutes = 0;
  let breakMinutes = 0;
  let tasksScheduled = 0;

  // Insert lunch block visually if reserved
  if (lunchFree) {
    blocks.push({
      id: makeBlockId('daily-lunch', idx++),
      title: 'Lunch & Recharge Break',
      date: targetDateIso,
      startTime: minutesToTime(lunchStart),
      endTime: minutesToTime(lunchEnd),
      durationMinutes: lunchEnd - lunchStart,
      category: 'Wellness',
      target: 'event',
      priority: 'low',
      kind: 'break',
      notes: 'Protected midday meal and screen-free reset.',
      selected: false,
    });
    breakMinutes += lunchEnd - lunchStart;
  }

  // Reserve last 30 min before dayEnd for wrap-up & tomorrow prep if window permits
  let queueCursor = 0;
  let consecutiveWorkBlocks = 0;

  for (const w of windows) {
    let cursor = w.start;
    while (cursor + 20 <= w.end && queueCursor < queue.length) {
      const item = queue[queueCursor];
      const remaining = w.end - cursor;

      // Fit task cleanly (shrink slightly only if remaining >= 25 and task <= 60)
      let blockDur = item.duration;
      if (blockDur > remaining) {
        if (remaining >= 25) {
          blockDur = remaining;
        } else {
          break;
        }
      }

      blocks.push({
        id: makeBlockId('daily', idx++),
        title: item.title,
        date: targetDateIso,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + blockDur),
        durationMinutes: blockDur,
        category: item.category,
        target: item.target,
        priority: item.priority,
        kind: item.kind,
        notes: item.notes,
        selected: true,
        sourceId: item.sourceId,
      });

      cursor += blockDur;
      workMinutes += blockDur;
      if (item.kind === 'task') tasksScheduled++;
      queueCursor++;
      consecutiveWorkBlocks++;

      // Insert break after each focus block (longer 20m break after 2 consecutive blocks)
      const desiredBreak = consecutiveWorkBlocks >= 2 ? Math.max(breakMin, 15) : breakMin;
      if (cursor + desiredBreak <= w.end && queueCursor < queue.length) {
        blocks.push({
          id: makeBlockId('daily-break', idx++),
          title: consecutiveWorkBlocks >= 2 ? 'Long Reset Break' : 'Short Break & Stretch',
          date: targetDateIso,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(cursor + desiredBreak),
          durationMinutes: desiredBreak,
          category: 'Break',
          target: 'event',
          priority: 'low',
          kind: 'break',
          notes: 'Step away from screens, hydrate, and reset posture.',
          selected: false,
        });
        cursor += desiredBreak;
        breakMinutes += desiredBreak;
        if (consecutiveWorkBlocks >= 2) consecutiveWorkBlocks = 0;
      }
    }

    // Add a short habit block if space left in the last window
    if (pendingHabits.length > 0 && w.end - cursor >= 20) {
      const h = pendingHabits.shift()!;
      const dur = Math.min(20, w.end - cursor);
      blocks.push({
        id: makeBlockId('daily-habit', idx++),
        title: `Habit: ${h.title}`,
        date: targetDateIso,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + dur),
        durationMinutes: dur,
        category: h.category || 'Habits',
        target: 'event',
        priority: 'medium',
        kind: 'habit',
        notes: 'Scheduled inside open time to protect your daily consistency.',
        selected: true,
        sourceId: h.id,
      });
      cursor += dur;
      workMinutes += dur;
    }

    // Add a free buffer block if there is meaningful unscheduled time left
    if (w.end - cursor >= 30 && blocks.length > 0) {
      const bufDur = Math.min(45, w.end - cursor);
      blocks.push({
        id: makeBlockId('daily-buf', idx++),
        title: 'Free Time / Buffer Slot',
        date: targetDateIso,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + bufDur),
        durationMinutes: bufDur,
        category: 'Free Time',
        target: 'event',
        priority: 'low',
        kind: 'buffer',
        notes: 'Unstructured space for overflow tasks, rest, or unexpected work.',
        selected: false,
      });
    }
  }

  blocks.sort((a, b) => a.startTime.localeCompare(b.startTime));

  const totalWindowMin = windows.reduce((sum, w) => sum + (w.end - w.start), 0) + (lunchFree ? lunchEnd - lunchStart : 0);
  const freeMinutes = Math.max(0, totalWindowMin - workMinutes - breakMinutes);
  const overflowCount = Math.max(0, queue.length - queueCursor);

  const notes: string[] = [];
  if (overflowCount > 0) {
    notes.push(`${overflowCount} lower-priority item(s) deferred to protect breaks and prevent overbooking.`);
  }
  if (busy.length > 0) {
    notes.push(`Worked around ${busy.length} existing calendar event(s)/routine(s) on ${targetDateIso}.`);
  }
  if (blocks.filter((b) => b.kind !== 'break' && b.kind !== 'buffer').length === 0) {
    notes.push('Add open tasks or enter a custom daily focus goal above, then click Regenerate.');
  }

  return {
    title: `Daily Plan · ${targetDateIso}`,
    summary: `Scheduled ${tasksScheduled} prioritized task(s) across ${(workMinutes / 60).toFixed(1)}h of focus time, with ${breakMinutes} min of breaks and ${(freeMinutes / 60).toFixed(1)}h of open buffer.`,
    planType: 'daily',
    generatedAt: new Date().toISOString(),
    blocks,
    conflictsDetected,
    notes,
    stats: {
      workMinutes,
      breakMinutes,
      freeMinutes,
      tasksScheduled,
      studyBlocks: 0,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. WEEKLY PLAN GENERATOR
// ---------------------------------------------------------------------------
export function generateWeeklyPlan(input: {
  startDateIso: string;
  dailyFocusHours: number;
  focusMinutes: number;
  breakMinutes: number;
  goalPrompt?: string;
  tasks: TaskItem[];
  subjects: SubjectItem[];
  goals: GoalItem[];
  habits: HabitItem[];
  events: EventItem[];
  routines: RoutineItem[];
}): GeneratedSchedulePlan {
  const {
    startDateIso,
    tasks,
    subjects,
    goals,
    events,
    routines,
    goalPrompt = '',
  } = input;

  const dailyCapMin = Math.max(60, Math.min(8 * 60, Math.round((input.dailyFocusHours || 3.5) * 60)));
  const focusMin = Math.max(25, Math.min(90, Math.round(input.focusMinutes || 50)));
  const breakMin = Math.max(5, Math.min(20, Math.round(input.breakMinutes || 10)));
  const keywords = extractKeywords(goalPrompt);

  // Pool of tasks sorted by deadline & priority
  const pendingTasks = [...tasks]
    .filter((t) => !t.completed)
    .sort((a, b) => scoreTask(b, startDateIso, keywords) - scoreTask(a, startDateIso, keywords));

  // Unfinished chapters
  const chapterPool: Array<{ subjectId: string; subjectName: string; title: string }> = [];
  for (const s of subjects) {
    for (const c of s.chapters) {
      if (!c.completed) {
        chapterPool.push({ subjectId: s.id, subjectName: s.name, title: c.title });
      }
    }
  }

  // Unfinished goal milestones
  const milestonePool: Array<{ goalId: string; goalTitle: string; title: string; category: string }> = [];
  for (const g of goals.filter((x) => x.progress < 100)) {
    const next = g.milestones.find((m) => !m.done);
    if (next) milestonePool.push({ goalId: g.id, goalTitle: g.title, title: next.title, category: g.category || 'Goals' });
  }

  const blocks: PlanBlock[] = [];
  const conflictsDetected: string[] = [];
  let idx = 0;
  let totalWork = 0;
  let totalBreak = 0;
  let tasksScheduled = 0;
  let studyBlocks = 0;

  let taskIdx = 0;
  let chIdx = 0;
  let msIdx = 0;
  const remainingTasks = [...pendingTasks];

  for (let d = 0; d < 7; d++) {
    const dateIso = addDaysIso(startDateIso, d);
    const dow = dayOfWeekFromIso(dateIso);
    const isWeekend = dow === 0 || dow === 6;
    const dayCap = isWeekend ? Math.round(dailyCapMin * 0.7) : dailyCapMin;

    const busy = collectBusyForDate(events, routines, dateIso);
    conflictsDetected.push(...detectOverlaps(busy, `${DAY_NAMES[dow]} ${dateIso}`));

    const windows = computeFreeWindows(busy, 9 * 60, 20 * 60);
    let dayWork = 0;

    // 1. Place tasks specifically due on/before this date first, otherwise next highest-priority
    const dayCandidates: Array<{
      title: string;
      duration: number;
      category: string;
      priority: 'low' | 'medium' | 'high';
      kind: PlanBlock['kind'];
      target: PlanBlockTarget;
      notes: string;
      sourceId?: string;
      subjectId?: string;
      subjectName?: string;
    }> = [];

    for (let i = 0; i < remainingTasks.length && dayCandidates.length < 2; ) {
      const t = remainingTasks[i];
      if (t.dueDate && t.dueDate <= dateIso) {
        dayCandidates.push({
          title: t.title,
          duration: estimateTaskDuration(t, focusMin),
          category: t.category || 'Tasks',
          priority: t.priority,
          kind: 'task',
          target: 'event',
          notes: t.dueDate < dateIso ? `Overdue task · Priority: ${t.priority}` : `Due ${t.dueDate}`,
          sourceId: t.id,
        });
        remainingTasks.splice(i, 1);
      } else {
        i++;
      }
    }

    // Balance with general priority tasks
    if (dayCandidates.length < 2 && remainingTasks.length > 0 && taskIdx < 21) {
      const t = remainingTasks.shift()!;
      dayCandidates.push({
        title: t.title,
        duration: estimateTaskDuration(t, focusMin),
        category: t.category || 'Tasks',
        priority: t.priority,
        kind: 'task',
        target: 'event',
        notes: `Balanced weekly task · Priority: ${t.priority}`,
        sourceId: t.id,
      });
      taskIdx++;
    }

    // Add 1 study chapter block per day (lighter on Sundays)
    if (chIdx < chapterPool.length && dow !== 0) {
      const ch = chapterPool[chIdx++];
      dayCandidates.push({
        title: `${ch.subjectName}: ${ch.title}`,
        duration: focusMin,
        category: 'Study',
        priority: 'medium',
        kind: 'study',
        target: 'study_session',
        notes: `Syllabus progress block for ${ch.subjectName}`,
        subjectId: ch.subjectId,
        subjectName: ch.subjectName,
      });
    }

    // Add 1 goal milestone block on Tue/Thu/Sat
    if (msIdx < milestonePool.length && (dow === 2 || dow === 4 || dow === 6)) {
      const ms = milestonePool[msIdx++];
      dayCandidates.push({
        title: `${ms.goalTitle}: ${ms.title}`,
        duration: Math.max(30, Math.min(focusMin, 45)),
        category: ms.category,
        priority: 'medium',
        kind: 'goal',
        target: 'event',
        notes: 'Goal milestone scheduled for steady weekly momentum.',
        sourceId: ms.goalId,
      });
    }

    // Sunday weekly review block
    if (dow === 0) {
      dayCandidates.push({
        title: 'Weekly Review & Next Week Planning',
        duration: 30,
        category: 'Planning',
        priority: 'low',
        kind: 'review',
        target: 'event',
        notes: 'Review completed tasks, carry over priorities, and protect free time.',
      });
    }

    // Place candidates inside free windows for this day
    let cIdx = 0;
    for (const w of windows) {
      let cursor = w.start;
      while (cIdx < dayCandidates.length && dayWork < dayCap && cursor + 25 <= w.end) {
        const c = dayCandidates[cIdx++];
        const dur = Math.min(c.duration, w.end - cursor, dayCap - dayWork);
        if (dur < 20) break;

        blocks.push({
          id: makeBlockId('wk', idx++),
          title: c.title,
          date: dateIso,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(cursor + dur),
          durationMinutes: dur,
          category: c.category,
          target: c.target,
          priority: c.priority,
          kind: c.kind,
          notes: c.notes,
          selected: true,
          sourceId: c.sourceId,
          subjectId: c.subjectId,
          subjectName: c.subjectName,
        });
        cursor += dur;
        dayWork += dur;
        totalWork += dur;
        if (c.kind === 'task') tasksScheduled++;
        if (c.kind === 'study') studyBlocks++;

        // Add break between blocks
        if (cIdx < dayCandidates.length && cursor + breakMin <= w.end) {
          cursor += breakMin;
          totalBreak += breakMin;
        }
      }
    }
  }

  const notes: string[] = [];
  if (remainingTasks.length > 0) {
    notes.push(`${remainingTasks.length} lower-priority task(s) remain in backlog to avoid overloading the week.`);
  }
  if (chapterPool.length > chIdx) {
    notes.push(`${chapterPool.length - chIdx} syllabus chapter(s) queued for the following week.`);
  }
  notes.push('Weekends automatically use a lighter 70% cap to preserve rest and recovery time.');

  const freeMinutes = Math.max(0, 7 * 11 * 60 - totalWork - totalBreak);

  return {
    title: `Weekly Plan · ${startDateIso}`,
    summary: `Balanced ${tasksScheduled} task(s), ${studyBlocks} study block(s), and milestone work across 7 days (${(totalWork / 60).toFixed(1)}h total focus).`,
    planType: 'weekly',
    generatedAt: new Date().toISOString(),
    blocks,
    conflictsDetected: conflictsDetected.slice(0, 8),
    notes,
    stats: {
      workMinutes: totalWork,
      breakMinutes: totalBreak,
      freeMinutes,
      tasksScheduled,
      studyBlocks,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. ROUTINE BUILDER GENERATOR
// ---------------------------------------------------------------------------
export function generateRoutinePlan(input: {
  wakeTime: string;
  sleepTime: string;
  focusMinutes: number;
  breakMinutes: number;
  includeWorkout: boolean;
  activeMode?: string;
  primaryRole?: string;
  todayIso: string;
  days?: number[];
}): GeneratedSchedulePlan {
  const wakeMin = timeToMinutes(input.wakeTime, 7 * 60);
  let sleepMin = timeToMinutes(input.sleepTime, 23 * 60);
  if (sleepMin <= wakeMin + 360) sleepMin = wakeMin + 15 * 60; // fallback 15h awake day

  const focusMin = Math.max(30, Math.min(120, Math.round(input.focusMinutes || 60)));
  const breakMin = Math.max(10, Math.min(30, Math.round(input.breakMinutes || 15)));
  const days = input.days && input.days.length > 0 ? input.days : [1, 2, 3, 4, 5];
  const mode = (input.activeMode || 'personal').toLowerCase();
  const isStudent = mode.includes('study') || (input.primaryRole || '').toLowerCase().includes('student');

  const blocks: PlanBlock[] = [];
  let cursor = wakeMin;
  let idx = 0;

  const push = (
    title: string,
    dur: number,
    category: string,
    kind: PlanBlock['kind'],
    priority: PlanBlock['priority'],
    notes: string,
    selected = true
  ) => {
    if (cursor + Math.min(dur, 15) > sleepMin) return;
    const actual = Math.min(dur, sleepMin - cursor);
    blocks.push({
      id: makeBlockId('rt', idx++),
      title,
      date: input.todayIso,
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(cursor + actual),
      durationMinutes: actual,
      category,
      target: 'routine',
      priority,
      kind,
      notes,
      selected,
      days,
    });
    cursor += actual;
  };

  push('Morning Hydration & Sunlight Reset', 30, 'Morning', 'routine', 'medium', 'Hydrate, stretch gently, and plan top 3 priorities before checking feeds.');
  push(isStudent ? 'Morning Study Block (Hardest Topic)' : 'Deep Focus Work Block 1', focusMin, isStudent ? 'Study' : 'Focus', isStudent ? 'study' : 'task', 'high', 'Single-task with notifications silenced.');
  push('Break & Light Snack', breakMin, 'Break', 'break', 'low', 'Rest your eyes, move around, and drink water.', false);
  push(isStudent ? 'Practice & Problem Solving' : 'Core Execution Block 2', focusMin, isStudent ? 'Study' : 'Work', isStudent ? 'study' : 'task', 'high', 'Active output and hands-on progress.');

  // Jump toward midday if there's lots of room
  const lunchTarget = Math.max(cursor, 12 * 60 + 30);
  if (lunchTarget - cursor >= 30 && lunchTarget < sleepMin - 180) {
    cursor = lunchTarget;
  }
  push('Lunch & Midday Reset', 45, 'Wellness', 'break', 'medium', 'Balanced meal and short screen-free walk.');

  if (cursor < sleepMin - 240) {
    push(isStudent ? 'Revision & Notes Review' : 'Meetings, Admin & Messages', focusMin, 'Core', 'routine', 'medium', 'Batch communication and secondary tasks into one block.');
  }

  if (input.includeWorkout && cursor < sleepMin - 150) {
    const workoutTarget = Math.max(cursor, Math.min(sleepMin - 180, 17 * 60 + 30));
    if (workoutTarget > cursor + 20) cursor = workoutTarget;
    push('Workout / Mobility / Evening Walk', 45, 'Fitness', 'workout', 'high', 'Consistent daily movement tailored to your energy level.');
  }

  const windDownStart = Math.max(cursor, sleepMin - 60);
  if (windDownStart > cursor + 20) {
    push('Dinner & Unstructured Free Time', Math.min(60, windDownStart - cursor), 'Free Time', 'buffer', 'low', 'Family time, hobbies, or offline relaxation.', false);
    cursor = windDownStart;
  }
  push('Tomorrow Prep & Digital Wind-Down', 30, 'Evening', 'review', 'medium', 'Set tomorrow’s top 3 tasks and dim screens before sleep.');
  push('Sleep Prep & Reading', Math.max(20, sleepMin - cursor), 'Rest', 'routine', 'low', 'Quiet wind-down routine for restful sleep.');

  const workMinutes = blocks.filter((b) => ['task', 'study', 'routine', 'workout', 'review'].includes(b.kind)).reduce((s, b) => s + b.durationMinutes, 0);
  const breakMinutes = blocks.filter((b) => b.kind === 'break').reduce((s, b) => s + b.durationMinutes, 0);
  const freeMinutes = Math.max(0, sleepMin - wakeMin - workMinutes - breakMinutes);

  return {
    title: `Routine Template (${input.wakeTime}–${input.sleepTime})`,
    summary: `Built ${blocks.length} balanced routine blocks for ${days.map((d) => DAY_NAMES[d]).join(', ')} with ${input.includeWorkout ? 'daily movement,' : ''} breaks, and evening wind-down.`,
    planType: 'routine',
    generatedAt: new Date().toISOString(),
    blocks,
    conflictsDetected: [],
    notes: [
      `Days applied: ${days.map((d) => DAY_NAMES[d]).join(', ')}.`,
      'Edit any block time or title below before saving to your Firestore Routines.',
    ],
    stats: {
      workMinutes,
      breakMinutes,
      freeMinutes,
      tasksScheduled: blocks.length,
      studyBlocks: blocks.filter((b) => b.kind === 'study').length,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. STUDY SCHEDULE GENERATOR
// ---------------------------------------------------------------------------
export function generateStudySchedulePlan(input: {
  startDateIso: string;
  dailyStudyHours: number;
  sessionMinutes: number;
  breakMinutes: number;
  goalPrompt?: string;
  subjects: SubjectItem[];
  studySessions: StudySession[];
  events: EventItem[];
  routines: RoutineItem[];
}): GeneratedSchedulePlan {
  const { startDateIso, subjects, studySessions, events, routines, goalPrompt = '' } = input;
  const dailyBudgetMin = Math.max(30, Math.min(8 * 60, Math.round((input.dailyStudyHours || 2) * 60)));
  const sessionMin = Math.max(20, Math.min(90, Math.round(input.sessionMinutes || 45)));
  const breakMin = Math.max(5, Math.min(25, Math.round(input.breakMinutes || 10)));
  const keywords = extractKeywords(goalPrompt);

  // Build prioritized topic list from subjects with fewest completed chapters first
  interface StudyTopic {
    subjectId: string;
    subjectName: string;
    topic: string;
    priority: 'high' | 'medium' | 'low';
    isReview: boolean;
    weight: number;
  }

  const topics: StudyTopic[] = [];
  for (const s of subjects) {
    const total = s.chapters.length;
    const done = s.chapters.filter((c) => c.completed).length;
    const pct = total > 0 ? done / total : 0;
    const boost = keywords.some((k) => s.name.toLowerCase().includes(k)) ? 40 : 0;
    const loggedMin = studySessions
      .filter((ss) => ss.completed && ss.subjectId === s.id)
      .reduce((sum, ss) => sum + ss.durationMinutes, 0);
    const remainingTargetHrs = Math.max(0, (s.targetHours || 0) - loggedMin / 60);

    const incomplete = s.chapters.filter((c) => !c.completed);
    if (incomplete.length > 0) {
      incomplete.forEach((ch, i) => {
        topics.push({
          subjectId: s.id,
          subjectName: s.name,
          topic: ch.title,
          priority: pct < 0.4 || boost > 0 ? 'high' : 'medium',
          isReview: false,
          weight: (1 - pct) * 50 + boost + Math.min(20, remainingTargetHrs) - i * 2,
        });
      });
    } else {
      topics.push({
        subjectId: s.id,
        subjectName: s.name,
        topic: `${s.name} Active Recall Review`,
        priority: 'medium',
        isReview: true,
        weight: 25 + boost + Math.min(20, remainingTargetHrs),
      });
    }
  }

  // Interleave subjects so consecutive blocks switch subjects when possible
  topics.sort((a, b) => b.weight - a.weight);
  const interleaved: StudyTopic[] = [];
  const remaining = [...topics];
  let lastSub = '';
  while (remaining.length > 0) {
    const nextIdx = remaining.findIndex((t) => t.subjectId !== lastSub);
    const chosen = remaining.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0];
    interleaved.push(chosen);
    lastSub = chosen.subjectId;
  }

  const blocks: PlanBlock[] = [];
  const conflictsDetected: string[] = [];
  let idx = 0;
  let topicCursor = 0;
  let totalWork = 0;
  let totalBreak = 0;

  for (let d = 0; d < 7; d++) {
    const dateIso = addDaysIso(startDateIso, d);
    const dow = dayOfWeekFromIso(dateIso);
    const busy = collectBusyForDate(events, routines, dateIso);
    conflictsDetected.push(...detectOverlaps(busy, `${DAY_NAMES[dow]} ${dateIso}`));
    // Prefer late afternoon/morning free study windows
    const windows = computeFreeWindows(busy, 8 * 60, 21 * 60 + 30);

    let dayStudy = 0;
    let placedToday = 0;

    for (const w of windows) {
      let cursor = w.start;
      while (dayStudy + sessionMin <= dailyBudgetMin && cursor + sessionMin <= w.end) {
        let item: StudyTopic | null = null;
        if (topicCursor < interleaved.length) {
          item = interleaved[topicCursor++];
        } else if (interleaved.length > 0 && placedToday < 1) {
          // Schedule spaced-repetition recall review if all chapters assigned
          const ref = interleaved[d % interleaved.length];
          item = {
            subjectId: ref.subjectId,
            subjectName: ref.subjectName,
            topic: `Spaced Review: ${ref.topic}`,
            priority: 'low',
            isReview: true,
            weight: 10,
          };
        } else if (subjects.length === 0 && placedToday < 1 && goalPrompt.trim().length > 0) {
          item = {
            subjectId: 'general',
            subjectName: 'Study Focus',
            topic: goalPrompt.trim().slice(0, 80),
            priority: 'high',
            isReview: false,
            weight: 50,
          };
        } else {
          break;
        }

        blocks.push({
          id: makeBlockId('st', idx++),
          title: item.isReview ? item.topic : `${item.subjectName} — ${item.topic}`,
          date: dateIso,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(cursor + sessionMin),
          durationMinutes: sessionMin,
          category: item.subjectName,
          target: 'study_session',
          priority: item.priority,
          kind: item.isReview ? 'review' : 'study',
          notes: item.isReview
            ? 'Active recall & quick practice quiz (no passive rereading).'
            : `Focused study session (${sessionMin}m work + ${breakMin}m break).`,
          selected: true,
          subjectId: item.subjectId,
          subjectName: item.subjectName,
        });
        cursor += sessionMin + breakMin;
        dayStudy += sessionMin;
        totalWork += sessionMin;
        totalBreak += breakMin;
        placedToday++;
      }
      if (dayStudy + sessionMin > dailyBudgetMin) break;
    }
  }

  const notes: string[] = [];
  if (subjects.length === 0) {
    notes.push('No subjects found in Study OS yet — add subjects and chapters to unlock automatic syllabus interleaving.');
  } else {
    notes.push(`Interleaved ${subjects.length} subject(s) so consecutive sessions switch topics for stronger retention.`);
  }
  if (interleaved.length > topicCursor) {
    notes.push(`${interleaved.length - topicCursor} remaining chapter(s) will roll into next week's plan.`);
  }

  return {
    title: `Study Schedule · ${startDateIso}`,
    summary: `Generated ${blocks.length} spaced study block(s) totaling ${(totalWork / 60).toFixed(1)}h across 7 days with ${breakMin}m breaks between sessions.`,
    planType: 'study',
    generatedAt: new Date().toISOString(),
    blocks,
    conflictsDetected: conflictsDetected.slice(0, 8),
    notes,
    stats: {
      workMinutes: totalWork,
      breakMinutes: totalBreak,
      freeMinutes: Math.max(0, 7 * dailyBudgetMin - totalWork),
      tasksScheduled: 0,
      studyBlocks: blocks.length,
    },
  };
}

// ---------------------------------------------------------------------------
// 5. LOCAL RULE-BASED UTILITIES (replacing AI endpoints cleanly)
// ---------------------------------------------------------------------------
export interface ParsedQuickCapture {
  kind: 'task' | 'event' | 'habit' | 'goal' | 'note' | 'study_session';
  title: string;
  category: string;
  date: string;
  time: string;
  priority: 'low' | 'medium' | 'high';
  durationMinutes?: number;
  notes?: string;
}

export function parseQuickCaptureLocal(rawInput: string, todayIso: string): ParsedQuickCapture {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  let kind: ParsedQuickCapture['kind'] = 'task';
  if (/\b(habit|daily habit|streak)\b/.test(lower)) kind = 'habit';
  else if (/\b(goal|milestone|target)\b/.test(lower)) kind = 'goal';
  else if (/\b(study|revise|revision|chapter|exam prep|practice)\b/.test(lower)) kind = 'study_session';
  else if (/\b(meeting|call|appointment|event|class|lecture|session)\b/.test(lower)) kind = 'event';
  else if (/\b(note:|memo:|idea:|remember that)\b/.test(lower)) kind = 'note';

  let priority: ParsedQuickCapture['priority'] = 'medium';
  if (/\b(high priority|urgent|asap|critical|important|p1)\b/.test(lower)) priority = 'high';
  else if (/\b(low priority|later|someday|optional|p3)\b/.test(lower)) priority = 'low';

  let date = todayIso;
  const isoMatch = input.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    date = isoMatch[1];
  } else if (/\btomorrow\b/.test(lower)) {
    date = addDaysIso(todayIso, 1);
  } else if (/\bnext week\b/.test(lower)) {
    date = addDaysIso(todayIso, 7);
  } else {
    const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const curDow = dayOfWeekFromIso(todayIso);
    for (let i = 0; i < weekdays.length; i++) {
      if (new RegExp(`\\b${weekdays[i]}\\b`).test(lower)) {
        let delta = i - curDow;
        if (delta <= 0) delta += 7;
        date = addDaysIso(todayIso, delta);
        break;
      }
    }
  }

  let time = '';
  const time12 = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  const time24 = !time12 ? lower.match(/\bat\s+(\d{1,2}):(\d{2})\b/) : null;
  if (time12) {
    let h = Number(time12[1]);
    const m = Number(time12[2] || '0');
    const ap = time12[3];
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  } else if (time24) {
    time = `${String(Number(time24[1])).padStart(2, '0')}:${String(Number(time24[2])).padStart(2, '0')}`;
  }

  let durationMinutes: number | undefined;
  const durMinMatch = lower.match(/\b(\d+)\s*(?:min|mins|minutes)\b/);
  const durHrMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  if (durMinMatch) durationMinutes = Math.max(10, Math.min(480, Number(durMinMatch[1])));
  else if (durHrMatch) durationMinutes = Math.max(15, Math.min(480, Math.round(Number(durHrMatch[1]) * 60)));

  let category = 'Personal';
  if (/\b(physics|math|chemistry|bio|study|exam|chapter|lecture|college|school)\b/.test(lower)) category = 'Study';
  else if (/\b(bill|pay|rent|bank|finance|expense|salary|budget)\b/.test(lower)) category = 'Finance';
  else if (/\b(gym|run|jog|walk|workout|yoga|stretch|health)\b/.test(lower)) category = 'Health';
  else if (/\b(meeting|client|project|deploy|code|bug|work|report|email)\b/.test(lower)) category = 'Work';

  // Clean stripped tokens to produce crisp title
  const cleanedTitle = input
    .replace(/\b(\d{4}-\d{2}-\d{2})\b/g, '')
    .replace(/\b(today|tomorrow|next week|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi, '')
    .replace(/\b(at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/\bat\s+\d{1,2}:\d{2}\b/gi, '')
    .replace(/\b(high|low|medium)\s+priority\b/gi, '')
    .replace(/\b(urgent|asap|note:|memo:|idea:)\b/gi, '')
    .replace(/\bfor\s+\d+(?:\.\d+)?\s*(?:min|mins|minutes|h|hr|hrs|hour|hours)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    kind,
    title: (cleanedTitle || input).slice(0, 120),
    category,
    date,
    time,
    priority,
    durationMinutes,
    notes: cleanedTitle && cleanedTitle !== input ? input : '',
  };
}

export function buildGoalBreakdownLocal(
  title: string,
  description: string,
  horizon: 'short' | 'long',
  deadline?: string
): { summary: string; milestones: string[] } {
  const cleanTitle = title.trim();
  const timeframeNote = deadline ? ` by ${deadline}` : horizon === 'short' ? ' over the next 2–4 weeks' : ' over the next quarter';
  const isStudy = /exam|study|course|learn|certif|physics|math|language|code|degree/i.test(`${cleanTitle} ${description}`);
  const isFitness = /run|gym|fit|walk|workout|strength|mobility|marathon|health/i.test(`${cleanTitle} ${description}`);
  const isBuild = /build|launch|app|site|project|portfolio|write|book|channel/i.test(`${cleanTitle} ${description}`);

  let milestones: string[];
  if (isStudy) {
    milestones = [
      `List all core topics and weak areas for "${cleanTitle}"`,
      'Complete first focused foundation block (notes + key concepts)',
      'Solve practice problems or build a mini summary sheet',
      'Schedule a spaced active-recall review checkpoint',
      'Complete a timed mock check and close remaining gaps',
    ];
  } else if (isFitness) {
    milestones = [
      `Define safe weekly baseline schedule for "${cleanTitle}"`,
      'Complete 3 consistent technique-focused sessions in week 1',
      'Track recovery, hydration, and rest days alongside workouts',
      'Progress volume gradually by 5–10% only when form feels steady',
      'Complete milestone check-in and adjust next month’s routine',
    ];
  } else if (isBuild) {
    milestones = [
      `Write concise scope and success checklist for "${cleanTitle}"`,
      'Finish core prototype or first working draft',
      'Review rough edges, polish details, and gather feedback',
      'Test end-to-end and resolve highest-priority issues',
      'Publish/ship final version and log lessons learned',
    ];
  } else {
    milestones = [
      `Define clear completion criteria for "${cleanTitle}"`,
      'Break first week into 2–3 small concrete tasks',
      'Reach 50% checkpoint and remove biggest blocker',
      'Complete final execution sprint and review quality',
      'Verify outcome and celebrate completion',
    ];
  }

  return {
    summary: `Structured ${milestones.length}-step milestone plan to complete "${cleanTitle}"${timeframeNote}. Adjust steps freely to match your schedule.`,
    milestones,
  };
}

export function summarizeNoteLocal(title: string, content: string): { summary: string; keyPoints: string[] } {
  const clean = content.replace(/\s+/g, ' ').trim();
  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  if (sentences.length === 0) {
    return {
      summary: `"${title}" contains ${clean.split(/\s+/).filter(Boolean).length} words.`,
      keyPoints: [clean.slice(0, 140)],
    };
  }

  // Score sentences by action/heading keywords and position
  const scored = sentences.map((s, idx) => {
    let score = idx === 0 ? 5 : idx === sentences.length - 1 ? 2 : 1;
    if (/\b(important|key|must|todo|deadline|action|goal|summary|result|because|therefore|note)\b/i.test(s)) score += 4;
    if (/\d/.test(s)) score += 2;
    if (s.length >= 40 && s.length <= 160) score += 2;
    return { s, score, idx };
  });

  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.s.slice(0, 180));

  const words = clean.split(/\s+/).length;
  return {
    summary: `${sentences[0].slice(0, 220)} (${words} words extracted locally from "${title}").`,
    keyPoints: top,
  };
}

export function summarizeDocumentLocal(
  title: string,
  content: string
): { summary: string; documentFacts: string[]; aiSuggestions: string[] } {
  const lines = content
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 15);

  const sentences =
    lines.length >= 3
      ? lines
      : content
          .replace(/\s+/g, ' ')
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 15);

  const documentFacts = sentences
    .filter((s) => /\d|is |are |was |were |must |requires |contains |includes |defined/i.test(s) || s.length <= 180)
    .slice(0, 5)
    .map((s) => s.slice(0, 200));

  const wordCount = content.split(/\s+/).filter(Boolean).length;
  const readingMin = Math.max(1, Math.ceil(wordCount / 220));

  const checklist = [
    `Estimated reading time: ~${readingMin} min (${wordCount} words).`,
    documentFacts.length > 0
      ? 'Cross-check extracted numbers, dates, and requirements against the original source.'
      : 'Break this document into short titled sections for faster recall.',
    'Convert any action items into dated Tasks or Calendar blocks.',
  ];

  return {
    summary: sentences[0]?.slice(0, 220) || `Indexed "${title}" (${wordCount} words).`,
    documentFacts: documentFacts.length > 0 ? documentFacts : sentences.slice(0, 3),
    aiSuggestions: checklist,
  };
}

export function buildStudyRevisionTipLocal(
  subjectName: string,
  remainingChapters: string[],
  targetHours: number,
  educationLevel?: string
): { strategy: string; recommendedSessions: Array<{ topic: string; durationMinutes: number; method: string }> } {
  const topics =
    remainingChapters.length > 0
      ? remainingChapters.slice(0, 5)
      : [`${subjectName} core concepts`, `${subjectName} practice set`, `${subjectName} quick review`];
  const perSession = targetHours > 0 ? Math.max(30, Math.min(60, Math.round((targetHours * 60) / Math.max(topics.length, 4)))) : 45;
  const methods = ['Active recall notes', 'Practice problems', 'Teach-back summary', 'Timed self-quiz', 'Spaced repetition review'];

  return {
    strategy: `${subjectName}${educationLevel ? ` (${educationLevel})` : ''}: ${remainingChapters.length} chapter(s) left. Study in ${perSession}-minute blocks with 10-minute breaks, alternating reading with active recall.`,
    recommendedSessions: topics.map((topic, i) => ({
      topic,
      durationMinutes: perSession,
      method: methods[i % methods.length],
    })),
  };
}

export function buildDailyBriefLocal(args: {
  todayIso: string;
  userName: string;
  tasks: TaskItem[];
  events: EventItem[];
  habits: HabitItem[];
  routines: RoutineItem[];
}): { headline: string; suggestions: string[]; conflicts: string[] } {
  const { todayIso, userName, tasks, events, habits, routines } = args;
  const overdue = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayIso);
  const dueToday = tasks.filter((t) => !t.completed && t.dueDate === todayIso);
  const highOpen = tasks.filter((t) => !t.completed && t.priority === 'high');
  const todayEvents = events.filter((e) => e.date === todayIso).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const habitsLeft = habits.filter((h) => !h.completedDates.includes(todayIso));

  const busy = collectBusyForDate(events, routines, todayIso);
  const conflicts = detectOverlaps(busy);

  const suggestions: string[] = [];
  if (overdue.length > 0) {
    suggestions.push(`Start with overdue task "${overdue[0].title}" (${overdue.length} overdue total).`);
  } else if (highOpen.length > 0) {
    suggestions.push(`Prioritize high-impact task "${highOpen[0].title}".`);
  } else if (dueToday.length > 0) {
    suggestions.push(`Focus on "${dueToday[0].title}" due today.`);
  } else {
    suggestions.push('All urgent tasks are clear — pick one goal milestone or review block.');
  }

  if (todayEvents.length > 0) {
    suggestions.push(`You have ${todayEvents.length} event(s) today; next is "${todayEvents[0].title}" at ${todayEvents[0].startTime}.`);
  } else {
    suggestions.push('Your calendar is open today — great time for a deep focus session.');
  }

  if (habitsLeft.length > 0) {
    suggestions.push(`${habitsLeft.length} habit(s) remaining today (e.g., "${habitsLeft[0].title}").`);
  } else if (habits.length > 0) {
    suggestions.push('All daily habits are complete!');
  }

  const headline =
    overdue.length > 0
      ? `${userName}, clear ${overdue.length} overdue item(s) first and protect a steady pace.`
      : dueToday.length > 0
      ? `${dueToday.length} task(s) due today · ${todayEvents.length} scheduled event(s).`
      : `Clear runway today — ${habitsLeft.length} habit(s) and ${tasks.filter((t) => !t.completed).length} open backlog task(s).`;

  return { headline, suggestions, conflicts };
}

export function buildWeeklyReportLocal(args: {
  todayIso: string;
  tasks: TaskItem[];
  studySessions: StudySession[];
  habits: HabitItem[];
  workoutsCount: number;
  mealsCount: number;
  journalCount: number;
  goals: GoalItem[];
}): { headline: string; wins: string[]; gentleObservations: string[]; nextWeekFocus: string[] } {
  const { todayIso, tasks, studySessions, habits, workoutsCount, mealsCount, journalCount, goals } = args;
  const completedTasks = tasks.filter((t) => t.completed);
  const completedStudy = studySessions.filter((s) => s.completed);
  const studyHours = (completedStudy.reduce((sum, s) => sum + s.durationMinutes, 0) / 60).toFixed(1);
  const overdue = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayIso);
  const avgGoalPct = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length) : 0;

  const wins: string[] = [];
  if (completedTasks.length > 0) wins.push(`Completed ${completedTasks.length} task(s) overall.`);
  if (completedStudy.length > 0) wins.push(`Logged ${studyHours}h across ${completedStudy.length} study session(s).`);
  if (workoutsCount > 0) wins.push(`Recorded ${workoutsCount} workout/movement session(s).`);
  if (journalCount > 0) wins.push(`Captured ${journalCount} journal reflection(s).`);
  if (wins.length === 0) wins.push('Fresh start — complete one small task or habit to build momentum.');

  const gentleObservations: string[] = [
    habits.length > 0
      ? `Tracking ${habits.length} active habit(s); steady small check-ins beat perfection.`
      : 'Add 1–2 lightweight daily habits to strengthen weekly consistency.',
    mealsCount > 0
      ? `${mealsCount} meal log(s) saved for nutrition awareness.`
      : 'Meal logging is optional whenever you want to track balanced energy.',
    goals.length > 0
      ? `Average progress across ${goals.length} goal(s) is ${avgGoalPct}%.`
      : 'Set one short-term goal with 3–5 concrete milestones.',
  ];

  const nextWeekFocus: string[] = [];
  if (overdue.length > 0) nextWeekFocus.push(`Resolve or reschedule ${overdue.length} overdue task(s).`);
  const highOpen = tasks.filter((t) => !t.completed && t.priority === 'high').slice(0, 2);
  highOpen.forEach((t) => nextWeekFocus.push(`Schedule time for high-priority task: "${t.title}".`));
  if (nextWeekFocus.length === 0) nextWeekFocus.push('Generate a balanced Weekly Plan in the Planner tab.');

  return {
    headline: `${completedTasks.length} tasks done · ${studyHours}h studied · ${avgGoalPct}% avg goal progress`,
    wins,
    gentleObservations,
    nextWeekFocus,
  };
}

export function buildFitnessPlanLocal(args: {
  mode: string;
  targetAreas: string[];
  equipment: string[];
  experience: string;
  durationMinutes: number;
  isUnder18: boolean;
}): {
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
} {
  const { mode, targetAreas, equipment, experience, durationMinutes, isUnder18 } = args;
  const hasGym = !isUnder18 && equipment.some((e) => /gym|dumbbell|bar/i.test(e));
  const sets = experience === 'Beginner' ? '2–3 sets × 10–12 reps' : '3 sets × 10–14 reps';
  const rest = experience === 'Beginner' ? 75 : 60;

  const catalog: Record<string, { name: string; formCue: string; alt: string }> = {
    Chest: { name: hasGym ? 'Incline Dumbbell Press' : 'Push-ups (or Incline Push-ups)', formCue: 'Keep core braced and lower smoothly with elbows ~45°.', alt: 'Wall or knee push-ups' },
    Back: { name: hasGym ? 'Seated Cable / Dumbbell Row' : 'Bodyweight Superman / Towel Row', formCue: 'Squeeze shoulder blades gently without shrugging.', alt: 'Resistance band pull-aparts' },
    Legs: { name: hasGym ? 'Goblet Squat' : 'Bodyweight Squat', formCue: 'Keep knees tracking over toes and chest proud.', alt: 'Box / chair squat' },
    Shoulders: { name: hasGym ? 'Seated Dumbbell Shoulder Press' : 'Pike Lean / Band Lateral Raise', formCue: 'Avoid arching the lower back; control the lowering.', alt: 'Arm circles & scapular shrugs' },
    Arms: { name: hasGym ? 'Dumbbell Curl & Overhead Extension' : 'Close-Grip Push-up & Isometric Hold', formCue: 'Keep elbows steady and avoid swinging.', alt: 'Light band curls' },
    Core: { name: 'Dead Bug / Plank Hold', formCue: 'Press lower back gently into the floor and breathe steadily.', alt: 'Bird-dog hold' },
    'Full body': { name: 'Reverse Lunge + Step-Back', formCue: 'Step back softly with upright posture and controlled balance.', alt: 'Glute bridge hold' },
  };

  const areas = targetAreas.length > 0 ? targetAreas : ['Full body'];
  const exerciseCount = Math.max(3, Math.min(6, Math.round(durationMinutes / 7)));
  const pool = [...areas, 'Core', 'Legs', 'Back', 'Chest', 'Full body'];
  const picked = new Set<string>();
  const exercises = [];

  for (const area of pool) {
    if (exercises.length >= exerciseCount) break;
    const item = catalog[area] || catalog['Full body'];
    if (picked.has(item.name)) continue;
    picked.add(item.name);
    exercises.push({
      name: item.name,
      setsReps: item.name.includes('Plank') ? '3 × 25–40s' : sets,
      restSeconds: rest,
      formCue: item.formCue,
      alternative: item.alt,
      videoSearchQuery: item.name,
    });
  }

  return {
    title: `${mode} · ${durationMinutes} min (${areas.slice(0, 2).join(', ')})`,
    safetyNote: isUnder18
      ? 'Youth safety active: prioritize smooth bodyweight technique, zero ego lifting, and stop immediately for any sharp pain.'
      : 'Move through a pain-free range of motion. Warm up thoroughly and stop immediately if you feel sharp pain or dizziness.',
    warmup: [
      '2 min brisk march or easy jumping jacks',
      'Arm circles, shoulder rolls, and torso twists (1 min each)',
      '10 slow bodyweight squats + 10 hip hinges',
    ],
    exercises,
    cooldown: [
      '30s gentle hamstring & quad stretch per side',
      '30s chest opener / doorway stretch',
      '1 min slow nasal breathing (4s in, 6s out)',
    ],
    recoveryTip: 'Hydrate well, eat a balanced meal, and aim for consistent sleep to support recovery.',
  };
}

export function analyzeMealLocal(args: {
  foodText: string;
  mealType: string;
  allergies?: string;
  dietaryPrefs?: string;
  isUnder18: boolean;
}): {
  identifiedMeal: string;
  confidenceNote: string;
  likelyIngredients: string[];
  nutrientHighlights: string[];
  allergyWarnings: string[];
  balancedTips: string[];
  alternatives: { vegetarian: string; nonVegetarian: string };
  estimatedRangeNote?: string;
} {
  const { foodText, mealType, allergies = '', isUnder18 } = args;
  const text = foodText.trim() || `${mealType} meal`;
  const lower = text.toLowerCase();

  const ingredients = text
    .split(/,|and|\+/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 12);

  const highlights: string[] = [];
  if (/(rice|roti|chapati|bread|pasta|oats|potato|poha|idli|dosa|quinoa|noodle)/.test(lower)) highlights.push('Carbohydrates for steady energy');
  if (/(dal|lentil|bean|rajma|chana|paneer|tofu|egg|chicken|fish|curd|yogurt|milk|soy|sprout|peanut)/.test(lower)) highlights.push('Protein sources for muscle & focus');
  if (/(salad|spinach|veg|sabzi|broccoli|carrot|tomato|cucumber|fruit|apple|banana|berry|greens)/.test(lower)) highlights.push('Fiber, vitamins & micronutrients');
  if (/(ghee|oil|butter|nut|almond|walnut|avocado|seed|cheese)/.test(lower)) highlights.push('Healthy fats & satiety');
  if (highlights.length === 0) highlights.push('Mixed meal — review food groups manually for balance');

  // Check user's listed allergies against meal text (matching singular/plural forms)
  const allergyList = allergies
    .split(/,|;/)
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a && a !== 'none' && a !== 'nil');
  const allergyWarnings = allergyList.filter((a) => {
    const stem = a.length > 3 ? a.replace(/s$/, '') : a;
    return lower.includes(a) || lower.includes(stem);
  });

  const balancedTips: string[] = [];
  if (!highlights.some((h) => h.includes('Protein'))) balancedTips.push('Consider pairing with a protein source like dal, paneer, curd, eggs, or beans.');
  if (!highlights.some((h) => h.includes('Fiber'))) balancedTips.push('Add a side of fresh salad, vegetables, or whole fruit for fiber.');
  balancedTips.push('Drink a glass of water alongside your meal and eat at an unhurried pace.');

  return {
    identifiedMeal: text,
    confidenceNote: 'Checked locally using food-group and allergy keyword matching (no external photo AI is used).',
    likelyIngredients: ingredients.length > 0 ? ingredients : [text],
    nutrientHighlights: highlights,
    allergyWarnings,
    balancedTips,
    alternatives: {
      vegetarian: 'Dal/rajma with brown rice or roti, curd, and fresh cucumber-tomato salad.',
      nonVegetarian: 'Grilled chicken or boiled eggs with whole-grain roti/rice and sautéed greens.',
    },
    estimatedRangeNote: isUnder18
      ? undefined
      : 'Portion needs vary by activity level; focus on balanced protein, colorful vegetables, and whole grains.',
  };
}
