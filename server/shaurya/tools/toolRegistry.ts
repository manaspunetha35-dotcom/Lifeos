import { z } from 'zod';
import crypto from 'node:crypto';
import type { ProposedAction, ProposedActionType } from '../types.ts';

const CreateTaskSchema = z.object({
  title: z.string().min(1).max(180),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  category: z.string().max(60).default('Personal'),
  dueDate: z.string().max(32).optional(),
  dueTime: z.string().max(16).optional(),
  description: z.string().max(2000).optional(),
});

const CompleteTaskSchema = z.object({
  taskId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  taskTitle: z.string().max(180).optional(),
});

const CreateHabitSchema = z.object({
  title: z.string().min(1).max(140),
  category: z.string().max(60).default('Personal'),
  targetPerWeek: z.number().int().min(1).max(7).default(5),
});

const CreateGoalSchema = z.object({
  title: z.string().min(1).max(180),
  horizon: z.enum(['short', 'long']).default('short'),
  category: z.string().max(60).default('Personal'),
  deadline: z.string().max(32).optional(),
  description: z.string().max(2000).optional(),
  milestones: z.array(z.string().min(1).max(140)).max(20).optional(),
});

const CreateEventSchema = z.object({
  title: z.string().min(1).max(180),
  date: z.string().min(8).max(32),
  startTime: z.string().min(3).max(16).default('09:00'),
  endTime: z.string().min(3).max(16).default('10:00'),
  category: z.string().max(60).default('Personal'),
  description: z.string().max(2000).optional(),
});

const CreateNoteSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(20000),
  folder: z.string().max(80).default('General'),
  tags: z.array(z.string().max(40)).max(12).optional(),
});

const CreateStudySessionSchema = z.object({
  subjectName: z.string().min(1).max(120),
  topic: z.string().min(1).max(180),
  date: z.string().min(8).max(32),
  durationMinutes: z.number().int().min(5).max(480).default(45),
});

const SaveMemorySchema = z.object({
  content: z.string().min(1).max(1500),
  category: z
    .enum([
      'personal_preferences',
      'daily_routines',
      'study_preferences',
      'goals',
      'approved_facts',
      'productivity_patterns',
    ])
    .default('personal_preferences'),
  sensitive: z.boolean().default(false),
});

export interface ToolDefinition {
  name: ProposedActionType;
  description: string;
  requiresConfirmation: true;
  validate: (input: unknown) => Record<string, unknown>;
}

export const SHAURYA_TOOL_REGISTRY: Record<ProposedActionType, ToolDefinition> = {
  create_task: {
    name: 'create_task',
    description: 'Proposes creating a new task in LifeOS Task Manager.',
    requiresConfirmation: true,
    validate: (input) => CreateTaskSchema.parse(input),
  },
  complete_task: {
    name: 'complete_task',
    description: 'Proposes marking an existing LifeOS task as completed.',
    requiresConfirmation: true,
    validate: (input) => CompleteTaskSchema.parse(input),
  },
  create_habit: {
    name: 'create_habit',
    description: 'Proposes adding a new habit to Habit Tracker.',
    requiresConfirmation: true,
    validate: (input) => CreateHabitSchema.parse(input),
  },
  create_goal: {
    name: 'create_goal',
    description: 'Proposes creating a short-term or long-term goal with optional milestones.',
    requiresConfirmation: true,
    validate: (input) => CreateGoalSchema.parse(input),
  },
  create_event: {
    name: 'create_event',
    description: 'Proposes scheduling an event on the LifeOS Calendar.',
    requiresConfirmation: true,
    validate: (input) => CreateEventSchema.parse(input),
  },
  create_note: {
    name: 'create_note',
    description: 'Proposes creating a new note in the Knowledge Hub.',
    requiresConfirmation: true,
    validate: (input) => CreateNoteSchema.parse(input),
  },
  create_study_session: {
    name: 'create_study_session',
    description: 'Proposes scheduling a study or revision session in Study OS.',
    requiresConfirmation: true,
    validate: (input) => CreateStudySessionSchema.parse(input),
  },
  save_memory: {
    name: 'save_memory',
    description: 'Proposes saving a user-approved preference or fact to LifeOS Intelligence memory.',
    requiresConfirmation: true,
    validate: (input) => SaveMemorySchema.parse(input),
  },
  calendar_create_event: {
    name: 'calendar_create_event',
    description: 'Proposes creating an event on the user\'s connected Google Calendar (requires approval).',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        title: z.string().min(1).max(200),
        startDateTime: z.string().min(10),
        endDateTime: z.string().min(10),
        description: z.string().max(2000).optional(),
        location: z.string().max(200).optional(),
      }).parse(input),
  },
  gmail_create_draft: {
    name: 'gmail_create_draft',
    description: 'Proposes saving an email draft in the user\'s connected Gmail account.',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        to: z.string().email(),
        subject: z.string().min(1).max(200),
        body: z.string().min(1).max(20000),
      }).parse(input),
  },
  gmail_send_email: {
    name: 'gmail_send_email',
    description: 'Proposes sending an email via Gmail (always requires explicit user approval).',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        to: z.string().email(),
        subject: z.string().min(1).max(200),
        body: z.string().min(1).max(20000),
      }).parse(input),
  },
  drive_create_folder: {
    name: 'drive_create_folder',
    description: 'Proposes creating a new folder in the user\'s connected Google Drive.',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        name: z.string().min(1).max(160),
      }).parse(input),
  },
  github_create_issue: {
    name: 'github_create_issue',
    description: 'Proposes opening an issue in an authorized GitHub repository (requires approval).',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        repo: z.string().min(3).max(160),
        title: z.string().min(1).max(200),
        body: z.string().max(10000).optional(),
      }).parse(input),
  },
  slack_send_message: {
    name: 'slack_send_message',
    description: 'Proposes sending a message to an authorized Slack channel (requires approval).',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        channelId: z.string().min(2).max(64),
        text: z.string().min(1).max(4000),
      }).parse(input),
  },
  discord_send_message: {
    name: 'discord_send_message',
    description: 'Proposes sending a message to a permitted Discord channel (requires approval).',
    requiresConfirmation: true,
    validate: (input) =>
      z.object({
        channelId: z.string().min(2).max(64),
        content: z.string().min(1).max(2000),
      }).parse(input),
  },
};

const ACTION_BLOCK_REGEX = /```(?:lifeos|shaurya)-action\s*([\s\S]*?)```/i;

export function parseProposedAction(rawText: string): {
  cleanText: string;
  proposedAction: ProposedAction | null;
} {
  const match = rawText.match(ACTION_BLOCK_REGEX);
  if (!match) {
    return { cleanText: rawText.trim(), proposedAction: null };
  }

  const cleanText = rawText.replace(ACTION_BLOCK_REGEX, '').trim();
  try {
    const parsed = JSON.parse(match[1].trim()) as {
      type?: string;
      title?: string;
      summary?: string;
      payload?: unknown;
    };
    const type = parsed.type as ProposedActionType;
    const tool = type ? SHAURYA_TOOL_REGISTRY[type] : undefined;
    if (!tool) {
      return { cleanText, proposedAction: null };
    }
    const validatedPayload = tool.validate(parsed.payload ?? {});
    return {
      cleanText,
      proposedAction: {
        id: crypto.randomUUID(),
        type,
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.slice(0, 120) : tool.name,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.slice(0, 260)
            : tool.description,
        requiresConfirmation: true,
        payload: validatedPayload,
      },
    };
  } catch {
    return { cleanText, proposedAction: null };
  }
}
