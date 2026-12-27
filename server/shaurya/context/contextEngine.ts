import type { LifeOSContextSnapshot, MemoryItem } from '../types.ts';

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function selectRelevantMemories(
  query: string,
  memories: MemoryItem[],
  maxItems = 10
): MemoryItem[] {
  const active = memories.filter((m) => m.active);
  if (active.length === 0) return [];
  const qTokens = tokenize(query);

  const scored = active.map((m) => {
    const mTokens = tokenize(`${m.category.replace(/_/g, ' ')} ${m.content}`);
    let overlap = 0;
    for (const t of qTokens) {
      if (mTokens.has(t)) overlap += 1;
    }
    const isCorePref =
      m.category === 'personal_preferences' ||
      m.category === 'productivity_patterns' ||
      m.category === 'daily_routines';
    return { item: m, score: overlap * 3 + (isCorePref ? 1 : 0) };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems).map((s) => s.item);
}

export function formatMemoriesForPrompt(memories: MemoryItem[]): string {
  if (memories.length === 0) return '';
  return memories
    .map((m) => `- [${m.category}] ${m.content}${m.sensitive ? ' (marked sensitive)' : ''}`)
    .join('\n');
}

export function buildScopedContext(
  query: string,
  snap: LifeOSContextSnapshot
): string {
  const q = query.toLowerCase();
  const includeAll =
    /plan|day|week|report|summary|overview|everything|status|progress|productivity|analytics|schedule|organize|dashboard|brief/.test(
      q
    );

  const lines: string[] = [
    `Current date: ${snap.todayIso} (${snap.nowDisplay}, ${snap.timezone})`,
  ];

  if (snap.activeMode) lines.push(`Active workspace mode: ${snap.activeMode}`);
  if (snap.primaryRole) lines.push(`Primary role: ${snap.primaryRole}`);
  if (snap.additionalRoles && snap.additionalRoles.length > 0) {
    lines.push(`Additional roles: ${snap.additionalRoles.join(', ')}`);
  }
  if (snap.educationLevel) lines.push(`Education profile: ${snap.educationLevel}`);
  if (snap.dietaryPrefs) lines.push(`Dietary preference: ${snap.dietaryPrefs}`);
  if (snap.allergies) lines.push(`Food allergies/restrictions: ${snap.allergies}`);

  const tasks = Array.isArray(snap.tasks) ? snap.tasks : [];
  const pendingTasks = tasks.filter((t) => !t.completed);
  const overdueTasks = pendingTasks.filter((t) => t.dueDate && t.dueDate < snap.todayIso);
  const completedTasks = tasks.filter((t) => t.completed);

  lines.push(
    `Tasks: ${pendingTasks.length} pending (${overdueTasks.length} overdue), ${completedTasks.length} completed.`
  );
  if (includeAll || /task|todo|pending|overdue|complete|finish|work|priority|remind/.test(q) || pendingTasks.length > 0) {
    if (pendingTasks.length > 0) {
      lines.push('Pending tasks:');
      for (const t of pendingTasks.slice(0, 20)) {
        const due = t.dueDate ? `due ${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''}` : 'no due date';
        lines.push(`  - [id:${t.id}] "${t.title}" | ${t.priority} priority | ${t.category} | ${due}`);
      }
    }
  }

  const routines = Array.isArray(snap.routines) ? snap.routines : [];
  if (includeAll || /routine|morning|evening|timetable|daily|schedule|day/.test(q)) {
    if (routines.length === 0) {
      lines.push('Routines: none configured.');
    } else {
      lines.push(`Routines (${routines.length}):`);
      for (const r of routines.slice(0, 12)) {
        lines.push(`  - "${r.title}" (${r.startTime}–${r.endTime}) | done today: ${r.completedToday ? 'yes' : 'no'}`);
      }
    }
  }

  const habits = Array.isArray(snap.habits) ? snap.habits : [];
  if (includeAll || /habit|streak|consistency|daily|routine/.test(q)) {
    if (habits.length === 0) {
      lines.push('Habits: none configured.');
    } else {
      lines.push(`Habits (${habits.length}):`);
      for (const h of habits.slice(0, 12)) {
        lines.push(
          `  - "${h.title}" (${h.category}) | target ${h.targetPerWeek}/wk | last 7d: ${h.last7DaysCount} | today: ${h.completedToday ? 'done' : 'pending'}`
        );
      }
    }
  }

  const goals = Array.isArray(snap.goals) ? snap.goals : [];
  if (includeAll || /goal|milestone|break|target|long|short|achieve|plan/.test(q)) {
    if (goals.length === 0) {
      lines.push('Goals: none configured.');
    } else {
      lines.push(`Goals (${goals.length}):`);
      for (const g of goals.slice(0, 10)) {
        lines.push(
          `  - "${g.title}" (${g.horizon}-term, ${g.category}) | ${g.progress}% (${g.milestonesDone}/${g.milestonesCount} milestones)${g.deadline ? ` | deadline ${g.deadline}` : ''}`
        );
      }
    }
  }

  const subjects = Array.isArray(snap.subjects) ? snap.subjects : [];
  const studySessions = Array.isArray(snap.studySessions) ? snap.studySessions : [];
  if (includeAll || /study|exam|subject|chapter|syllabus|revision|learn|class|physics|math|course/.test(q)) {
    if (subjects.length === 0 && studySessions.length === 0) {
      lines.push('Study OS: no subjects or study sessions recorded.');
    } else {
      if (subjects.length > 0) {
        lines.push(`Subjects (${subjects.length}):`);
        for (const s of subjects.slice(0, 12)) {
          lines.push(
            `  - "${s.name}" | syllabus ${s.chaptersDone}/${s.chaptersTotal} chapters | target ${s.targetHours}h`
          );
        }
      }
      if (studySessions.length > 0) {
        const doneMins = studySessions
          .filter((s) => s.completed)
          .reduce((acc, s) => acc + s.durationMinutes, 0);
        lines.push(`Study sessions: ${studySessions.length} logged (${(doneMins / 60).toFixed(1)}h completed).`);
      }
    }
  }

  const events = Array.isArray(snap.events) ? snap.events : [];
  if (includeAll || /event|calendar|meeting|today|tomorrow|week|schedule|appoint/.test(q)) {
    if (events.length > 0) {
      lines.push(`Calendar events (${events.length}):`);
      for (const e of events.slice(0, 15)) {
        lines.push(`  - "${e.title}" on ${e.date} (${e.startTime}–${e.endTime}, ${e.category})`);
      }
    }
  }

  if (snap.workouts && snap.workouts.length > 0 && (includeAll || /workout|gym|fitness|exercise|train|run|walk|mobility/.test(q))) {
    lines.push(`Recent workouts (${snap.workouts.length}):`);
    for (const w of snap.workouts.slice(0, 8)) {
      lines.push(`  - "${w.title}" (${w.mode}, ${w.date}, ${w.durationMinutes} min)`);
    }
  }

  if (snap.meals && snap.meals.length > 0 && (includeAll || /meal|food|diet|eat|nutrition|protein|breakfast|lunch|dinner/.test(q))) {
    lines.push(`Recent meals (${snap.meals.length}):`);
    for (const m of snap.meals.slice(0, 8)) {
      lines.push(`  - "${m.name}" (${m.mealType}, ${m.date})`);
    }
  }

  if (snap.gamingSessions && snap.gamingSessions.length > 0 && (includeAll || /game|gaming|screen|phone|distract|break/.test(q))) {
    lines.push(`Recent gaming/screen logs (${snap.gamingSessions.length}):`);
    for (const g of snap.gamingSessions.slice(0, 8)) {
      lines.push(`  - "${g.game}" (${g.kind}, ${g.date}, ${g.durationMinutes} min)`);
    }
  }

  if (snap.projects && snap.projects.length > 0 && (includeAll || /project|work|client|business|deliver|milestone|sprint|creator/.test(q))) {
    lines.push(`Projects (${snap.projects.length}):`);
    for (const p of snap.projects.slice(0, 10)) {
      lines.push(`  - "${p.title}" [${p.workspace}] | ${p.status} | ${p.progress}%`);
    }
  }

  if (snap.financeSummary && (includeAll || /money|finance|expense|income|budget|saving|spend/.test(q))) {
    lines.push(
      `Finance summary: Income ${snap.financeSummary.currency}${snap.financeSummary.monthlyIncome}, Expenses ${snap.financeSummary.currency}${snap.financeSummary.monthlyExpenses}.`
    );
  }

  if (typeof snap.journalCount === 'number' && includeAll) {
    lines.push(`Private journal entries recorded: ${snap.journalCount} (contents remain private unless explicitly shared).`);
  }

  if (snap.alarms && snap.alarms.length > 0 && (includeAll || /alarm|wake|reminder|sleep|morning|schedule/.test(q))) {
    const active = snap.alarms.filter((a) => a.enabled);
    lines.push(`Alarms: ${active.length} active of ${snap.alarms.length} total.`);
    for (const a of active.slice(0, 6)) {
      lines.push(`  - "${a.title}" at ${a.time} (${a.category})`);
    }
  }

  if (snap.careLogs && snap.careLogs.length > 0 && (includeAll || /care|water|sleep|hydrat|skin|wellness|routine/.test(q))) {
    lines.push(`Personal care logs (${snap.careLogs.length} recent):`);
    for (const c of snap.careLogs.slice(0, 5)) {
      lines.push(
        `  - ${c.date}: water ${c.waterGlasses} glasses${typeof c.sleepHours === 'number' ? `, sleep ${c.sleepHours}h` : ''}, AM:${c.morningRoutineDone ? 'yes' : 'no'}, PM:${c.eveningRoutineDone ? 'yes' : 'no'}`
      );
    }
  }

  const notes = Array.isArray(snap.notes) ? snap.notes : [];
  if (/note|journal|summarize|summary|knowledge|idea|folder|wrote|write|remember/.test(q)) {
    if (notes.length > 0) {
      const qTokens = tokenize(query);
      const matching = notes
        .map((n) => {
          const tokens = tokenize(`${n.title} ${n.folder} ${n.tags.join(' ')} ${n.excerpt}`);
          let hits = 0;
          for (const t of qTokens) if (tokens.has(t)) hits += 1;
          return { n, hits };
        })
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 6);
      lines.push(`Notes (${notes.length} total, showing relevant excerpts):`);
      for (const { n } of matching) {
        lines.push(`  - "${n.title}" [${n.folder}]${n.pinned ? ' (pinned)' : ''}: ${n.excerpt.slice(0, 180)}`);
      }
    }
  }

  if (snap.knowledgeDocs && snap.knowledgeDocs.length > 0 && /doc|pdf|knowledge|file|source|report|read|summarize/.test(q)) {
    lines.push(`Knowledge OS documents (${snap.knowledgeDocs.length}):`);
    for (const d of snap.knowledgeDocs.slice(0, 5)) {
      lines.push(`  - "${d.title}" [${d.category}]: ${d.excerpt.slice(0, 220)}`);
    }
  }

  return lines.join('\n');
}
