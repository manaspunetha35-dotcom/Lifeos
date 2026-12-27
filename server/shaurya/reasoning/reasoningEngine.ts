import { modelRouter } from '../router/modelRouter.ts';
import type { ImageInput, RouterConfig } from '../types.ts';

export interface QuickCaptureResult {
  kind: 'task' | 'event' | 'habit' | 'goal' | 'note' | 'study_session';
  title: string;
  category: string;
  date: string;
  time: string;
  priority: 'low' | 'medium' | 'high';
  durationMinutes?: number;
  notes?: string;
}

export async function parseQuickCapture(
  rawInput: string,
  todayIso: string,
  timezone: string,
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<QuickCaptureResult>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Quick Capture parser. Today is ${todayIso} (${timezone}). Extract the user's natural language command into a structured record. Resolve relative dates like "today", "tomorrow", or weekdays into YYYY-MM-DD format relative to ${todayIso}. Use 24-hour HH:MM format for time (empty string if omitted). Do not invent details.`,
      messages: [{ role: 'user', content: rawInput }],
      jsonSchema: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['task', 'event', 'habit', 'goal', 'note', 'study_session'],
          },
          title: { type: 'string', description: 'Clean concise action title.' },
          category: { type: 'string', description: 'Category such as Study, Work, Health, Personal, Finance.' },
          date: { type: 'string', description: 'ISO date YYYY-MM-DD or empty string if unspecified.' },
          time: { type: 'string', description: '24-hour HH:MM time or empty string if unspecified.' },
          priority: { type: 'string', enum: ['low', 'medium', 'high'] },
          durationMinutes: { type: 'number', description: 'Estimated duration in minutes if applicable.' },
          notes: { type: 'string', description: 'Any extra context from the user input.' },
        },
        required: ['kind', 'title', 'category', 'date', 'time', 'priority'],
      },
    },
    routerConfig
  );
}

export async function generateGoalBreakdown(
  goalTitle: string,
  goalDescription: string,
  deadline: string,
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<{
    summary: string;
    milestones: string[];
  }>(
    {
      systemInstruction:
        'You are the LifeOS Intelligence Engine. Break the user goal into 4 to 7 realistic, sequential, measurable milestones and a concise strategy summary.',
      messages: [
        {
          role: 'user',
          content: `Goal: ${goalTitle}\nDescription: ${goalDescription || 'None'}\nDeadline: ${deadline || 'Flexible'}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: '2-3 sentence action plan summary.' },
          milestones: {
            type: 'array',
            items: { type: 'string' },
            description: '4 to 7 actionable milestone titles.',
          },
        },
        required: ['summary', 'milestones'],
      },
    },
    routerConfig
  );
}

export async function summarizeNote(
  title: string,
  content: string,
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<{
    summary: string;
    keyPoints: string[];
  }>(
    {
      systemInstruction:
        'You are the LifeOS Intelligence Engine Knowledge synthesizer. Summarize the provided note accurately without adding outside facts. Return a tight summary and 3 to 5 key takeaways.',
      messages: [
        {
          role: 'user',
          content: `Title: ${title}\n\n${content}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          keyPoints: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'keyPoints'],
      },
    },
    routerConfig
  );
}

export async function summarizeKnowledgeDoc(
  title: string,
  content: string,
  language: string,
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<{
    summary: string;
    documentFacts: string[];
    aiSuggestions: string[];
  }>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Knowledge OS analyst. Respond in ${language}. Strictly separate FACTS explicitly stated inside the document (documentFacts) from your own optional AI RECOMMENDATIONS or next steps (aiSuggestions). Never mix assumptions into documentFacts.`,
      messages: [
        {
          role: 'user',
          content: `Document title: ${title}\n\nDocument text:\n${content}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Concise factual summary of the document.' },
          documentFacts: {
            type: 'array',
            items: { type: 'string' },
            description: '3 to 6 facts directly supported by the document text.',
          },
          aiSuggestions: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 4 clearly labeled AI suggestions or follow-up actions.',
          },
        },
        required: ['summary', 'documentFacts', 'aiSuggestions'],
      },
    },
    routerConfig
  );
}

export async function generateStudyRevisionTip(
  subjectName: string,
  remainingChapters: string[],
  targetHours: number,
  routerConfig: RouterConfig,
  educationLevel?: string,
  language = 'English'
) {
  return modelRouter.generateStructuredOutput<{
    strategy: string;
    recommendedSessions: Array<{ topic: string; durationMinutes: number }>;
  }>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Study OS strategist. Respond in ${language}. Suggest a realistic, well-paced revision plan based strictly on the listed remaining chapters, target hours, and learner profile (${educationLevel || 'General student'}). Include healthy breaks.`,
      messages: [
        {
          role: 'user',
          content: `Subject: ${subjectName}\nTarget hours: ${targetHours}\nRemaining chapters: ${remainingChapters.join(', ') || 'All chapters completed'}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          strategy: { type: 'string', description: 'Concise 2-4 sentence revision strategy.' },
          recommendedSessions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topic: { type: 'string' },
                durationMinutes: { type: 'number' },
              },
              required: ['topic', 'durationMinutes'],
            },
          },
        },
        required: ['strategy', 'recommendedSessions'],
      },
    },
    routerConfig
  );
}

export async function generateDailyBrief(
  contextSummary: string,
  userName: string,
  routerConfig: RouterConfig,
  language = 'English'
) {
  return modelRouter.generateStructuredOutput<{
    headline: string;
    suggestions: string[];
    conflicts?: string[];
  }>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine. Respond in ${language}. Review the user snapshot and produce 1 concise daily focus headline, 3 practical suggestions strictly grounded in the real records shown, and any obvious scheduling conflicts (empty array if none). Never invent tasks or use shame-based language.`,
      messages: [
        {
          role: 'user',
          content: `User: ${userName}\n\n${contextSummary}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          headline: { type: 'string', description: 'Short 1-sentence daily focus note.' },
          suggestions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exactly 3 crisp, actionable recommendations.',
          },
          conflicts: {
            type: 'array',
            items: { type: 'string' },
            description: 'Any time conflicts detected, or empty array.',
          },
        },
        required: ['headline', 'suggestions'],
      },
    },
    routerConfig
  );
}

export interface MealAnalysisResult {
  identifiedMeal: string;
  confidenceNote: string;
  likelyIngredients: string[];
  nutrientHighlights: string[];
  allergyWarnings: string[];
  balancedTips: string[];
  alternatives: {
    vegetarian: string;
    nonVegetarian: string;
  };
  estimatedRangeNote?: string;
}

export async function analyzeMeal(
  params: {
    foodText: string;
    dietaryPrefs?: string;
    allergies?: string;
    mealType: string;
    isUnder18: boolean;
    language?: string;
    images?: ImageInput[];
  },
  routerConfig: RouterConfig
) {
  const safetyClause = params.isUnder18
    ? 'CRITICAL UNDER-18 RULE: Do NOT output calorie numbers, calorie deficits, restrictive dieting advice, or weight-loss targets. Focus strictly on balanced food groups, energy, hydration, and growth-supporting nutrients.'
    : 'Provide general educational nutrient awareness only. Do NOT prescribe medical diets or claim exact laboratory accuracy from photographs.';

  return modelRouter.generateStructuredOutput<MealAnalysisResult>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Nutrition Assistant. Respond in ${params.language || 'English'}. Never claim exact nutritional accuracy from photos—always note estimates are general and educational. Check carefully for listed allergies (${params.allergies || 'none listed'}) and dietary preferences (${params.dietaryPrefs || 'not specified'}). ${safetyClause}`,
      messages: [
        {
          role: 'user',
          content: `Meal type: ${params.mealType}\nDescription: ${params.foodText || 'See attached meal photo.'}`,
        },
      ],
      images: params.images,
      jsonSchema: {
        type: 'object',
        properties: {
          identifiedMeal: { type: 'string' },
          confidenceNote: { type: 'string', description: 'Honest disclaimer that photo/text estimates are approximate.' },
          likelyIngredients: { type: 'array', items: { type: 'string' } },
          nutrientHighlights: { type: 'array', items: { type: 'string' }, description: 'General educational nutrient groups present (e.g. protein, fiber, complex carbs, vitamins).' },
          allergyWarnings: { type: 'array', items: { type: 'string' }, description: 'Any potential allergens matching user profile; empty array if none.' },
          balancedTips: { type: 'array', items: { type: 'string' } },
          alternatives: {
            type: 'object',
            properties: {
              vegetarian: { type: 'string' },
              nonVegetarian: { type: 'string' },
            },
            required: ['vegetarian', 'nonVegetarian'],
          },
          estimatedRangeNote: {
            type: 'string',
            description: params.isUnder18
              ? 'Leave empty string for under-18 users.'
              : 'General educational macro balance note (never claim exact precision).',
          },
        },
        required: [
          'identifiedMeal',
          'confidenceNote',
          'likelyIngredients',
          'nutrientHighlights',
          'allergyWarnings',
          'balancedTips',
          'alternatives',
        ],
      },
    },
    routerConfig
  );
}

export interface FitnessPlanResult {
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
}

export async function generateFitnessPlan(
  params: {
    mode: string;
    targetAreas: string[];
    equipment: string[];
    experience: string;
    durationMinutes: number;
    language?: string;
    isUnder18: boolean;
  },
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<FitnessPlanResult>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Fitness OS planner. Respond in ${params.language || 'English'}. Design a safe, realistic, balanced workout session (NOT excessive or extreme). Always include warm-up, cool-down, clear form cues, rest times, safer alternatives, and honest safety advice to stop immediately if feeling sharp pain or dizziness and seek professional care. ${params.isUnder18 ? 'This user is under 18: prioritize safe bodyweight/technique fundamentals, mobility, and age-appropriate general fitness—no extreme heavy maxing or appearance targets.' : ''} Provide plain search query strings in videoSearchQuery so the UI can link safely to educational YouTube demonstrations.`,
      messages: [
        {
          role: 'user',
          content: `Workout mode: ${params.mode}\nTarget focus: ${params.targetAreas.join(', ') || 'Full body'}\nEquipment available: ${params.equipment.join(', ') || 'None (bodyweight)'}\nExperience: ${params.experience}\nDuration: ${params.durationMinutes} minutes`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          safetyNote: { type: 'string' },
          warmup: { type: 'array', items: { type: 'string' } },
          exercises: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                setsReps: { type: 'string' },
                restSeconds: { type: 'number' },
                formCue: { type: 'string' },
                alternative: { type: 'string' },
                videoSearchQuery: { type: 'string' },
              },
              required: ['name', 'setsReps', 'restSeconds', 'formCue', 'alternative', 'videoSearchQuery'],
            },
          },
          cooldown: { type: 'array', items: { type: 'string' } },
          recoveryTip: { type: 'string' },
        },
        required: ['title', 'safetyNote', 'warmup', 'exercises', 'cooldown', 'recoveryTip'],
      },
    },
    routerConfig
  );
}

export async function generateWeeklyReport(
  contextSummary: string,
  userName: string,
  language: string,
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<{
    headline: string;
    wins: string[];
    gentleObservations: string[];
    nextWeekFocus: string[];
  }>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Reporter. Respond in ${language}. Write a calm, objective, shame-free reflection based strictly on the real user metrics provided. Celebrate progress honestly; never shame, guilt, or invent fake scores.`,
      messages: [
        {
          role: 'user',
          content: `User: ${userName}\n\nWeekly Snapshot:\n${contextSummary}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          wins: { type: 'array', items: { type: 'string' } },
          gentleObservations: { type: 'array', items: { type: 'string' } },
          nextWeekFocus: { type: 'array', items: { type: 'string' } },
        },
        required: ['headline', 'wins', 'gentleObservations', 'nextWeekFocus'],
      },
    },
    routerConfig
  );
}

export interface SchedulePlanResult {
  title: string;
  summary: string;
  conflictsDetected: string[];
  notes: string[];
  blocks: Array<{
    date: string;
    startTime: string;
    endTime: string;
    title: string;
    category: string;
    targetModule: 'calendar' | 'task' | 'routine' | 'study';
    priority: 'low' | 'medium' | 'high';
    reason: string;
  }>;
}

export async function generateSchedulePlan(
  params: {
    goalPrompt: string;
    planType: 'daily' | 'weekly' | 'routine' | 'study';
    todayIso: string;
    timezone: string;
    language: string;
    contextSummary: string;
  },
  routerConfig: RouterConfig
) {
  return modelRouter.generateStructuredOutput<SchedulePlanResult>(
    {
      systemInstruction: `You are the LifeOS Intelligence Engine Planning Engine. Today is ${params.todayIso} (${params.timezone}). Respond in ${params.language}. Generate a realistic, conflict-free ${params.planType} schedule strictly grounded in the user's real tasks, routines, events, subjects, goals, and available free time in the Context below. Include sensible breaks. NEVER invent pre-existing appointments or claim anything has been saved—these blocks are proposed for user review and editing before saving.`,
      messages: [
        {
          role: 'user',
          content: `Planning request: ${params.goalPrompt}\n\nLive LifeOS Context:\n${params.contextSummary}`,
        },
      ],
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          conflictsDetected: { type: 'array', items: { type: 'string' } },
          notes: { type: 'array', items: { type: 'string' } },
          blocks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                date: { type: 'string', description: 'YYYY-MM-DD' },
                startTime: { type: 'string', description: '24-hour HH:MM' },
                endTime: { type: 'string', description: '24-hour HH:MM' },
                title: { type: 'string' },
                category: { type: 'string' },
                targetModule: { type: 'string', enum: ['calendar', 'task', 'routine', 'study'] },
                priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                reason: { type: 'string' },
              },
              required: ['date', 'startTime', 'endTime', 'title', 'category', 'targetModule', 'priority', 'reason'],
            },
          },
        },
        required: ['title', 'summary', 'conflictsDetected', 'notes', 'blocks'],
      },
    },
    routerConfig
  );
}
