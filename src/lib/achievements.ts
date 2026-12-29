import type { GoalItem, HabitItem, JournalEntryItem, StudySessionItem, TaskItem } from '../types/lifeos';

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  tier: 'bronze' | 'silver' | 'gold';
}

export function computeAchievements(data: {
  tasks: TaskItem[];
  goals: GoalItem[];
  habits: HabitItem[];
  journalEntries: JournalEntryItem[];
  studySessions: StudySessionItem[];
  focusSessionCount: number;
}): AchievementBadge[] {
  const completedTasks = data.tasks.filter((t) => t.completed).length;
  const completedGoals = data.goals.filter((g) => g.progress >= 100).length;
  const completedMilestones = data.goals.reduce(
    (sum, g) => sum + g.milestones.filter((m) => m.done).length,
    0
  );
  const habitCheckins = data.habits.reduce((sum, h) => sum + h.completedDates.length, 0);
  const studyMinutes = data.studySessions
    .filter((s) => s.completed)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  return [
    {
      id: 'first_task',
      title: 'Action Taker',
      description: 'Complete your first task in LifeOS.',
      unlocked: completedTasks >= 1,
      progress: Math.min(completedTasks, 1),
      target: 1,
      tier: 'bronze',
    },
    {
      id: 'task_sprinter',
      title: 'Task Sprinter',
      description: 'Complete 15 tasks across your workspace.',
      unlocked: completedTasks >= 15,
      progress: Math.min(completedTasks, 15),
      target: 15,
      tier: 'silver',
    },
    {
      id: 'milestone_finisher',
      title: 'Milestone Finisher',
      description: 'Complete 3 goal milestones.',
      unlocked: completedMilestones >= 3,
      progress: Math.min(completedMilestones, 3),
      target: 3,
      tier: 'bronze',
    },
    {
      id: 'goal_champion',
      title: 'Goal Champion',
      description: 'Reach 100% completion on a goal.',
      unlocked: completedGoals >= 1,
      progress: Math.min(completedGoals, 1),
      target: 1,
      tier: 'gold',
    },
    {
      id: 'habit_builder',
      title: 'Consistency Builder',
      description: 'Log 10 habit check-ins.',
      unlocked: habitCheckins >= 10,
      progress: Math.min(habitCheckins, 10),
      target: 10,
      tier: 'silver',
    },
    {
      id: 'journal_keeper',
      title: 'Reflective Mind',
      description: 'Write 5 Daily Journal entries.',
      unlocked: data.journalEntries.length >= 5,
      progress: Math.min(data.journalEntries.length, 5),
      target: 5,
      tier: 'bronze',
    },
    {
      id: 'deep_learner',
      title: 'Study Momentum',
      description: 'Complete 180 minutes of logged study.',
      unlocked: studyMinutes >= 180,
      progress: Math.min(studyMinutes, 180),
      target: 180,
      tier: 'silver',
    },
    {
      id: 'focus_master',
      title: 'Focus Architect',
      description: 'Finish 5 Focus Mode timer sessions.',
      unlocked: data.focusSessionCount >= 5,
      progress: Math.min(data.focusSessionCount, 5),
      target: 5,
      tier: 'gold',
    },
  ];
}
