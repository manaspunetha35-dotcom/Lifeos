import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './server/auth/verifyFirebaseToken.ts';
import { AI_UNAVAILABLE_MESSAGE } from './server/shaurya/providers/disabledProvider.ts';
import {
  createIntegrationRouter,
  handleOAuthCallback,
} from './server/integrations/integrationRoutes.ts';
import { gatherLiveIntegrationContext } from './server/integrations/shauryaContextBridge.ts';
import { modelRouter } from './server/shaurya/router/modelRouter.ts';
import { buildShauryaSystemInstruction } from './server/shaurya/personality/personalityEngine.ts';
import {
  buildScopedContext,
  formatMemoriesForPrompt,
  selectRelevantMemories,
} from './server/shaurya/context/contextEngine.ts';
import {
  parseProposedAction,
  SHAURYA_TOOL_REGISTRY,
} from './server/shaurya/tools/toolRegistry.ts';
import {
  analyzeMeal,
  generateDailyBrief,
  generateFitnessPlan,
  generateGoalBreakdown,
  generateSchedulePlan,
  generateStudyRevisionTip,
  generateWeeklyReport,
  parseQuickCapture,
  summarizeKnowledgeDoc,
  summarizeNote,
} from './server/shaurya/reasoning/reasoningEngine.ts';
import type { LifeOSContextSnapshot, MemoryItem, RouterConfig } from './server/shaurya/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

const RouterConfigSchema = z.object({
  primaryProvider: z.enum(['none', 'groq', 'gemini', 'openai', 'anthropic']).default('none'),
  primaryModel: z.string().max(100).default('unavailable'),
  backupProvider: z.enum(['none', 'groq', 'gemini', 'openai', 'anthropic']).default('none'),
  backupModel: z.string().max(100).optional(),
});

const ImageInputSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  data: z.string().min(10).max(5_000_000),
});

const PersonalitySchema = z.object({
  tone: z.enum(['balanced', 'concise', 'analytical', 'warm']).default('balanced'),
  humor: z.enum(['subtle', 'none', 'playful']).default('subtle'),
  addressStyle: z.string().max(64).default(''),
  userName: z.string().max(100).default('there'),
  timezone: z.string().max(64).default('Asia/Kolkata'),
  language: z.string().max(48).optional(),
  activeMode: z.string().max(48).optional(),
  primaryRole: z.string().max(64).optional(),
  additionalRoles: z.array(z.string().max(64)).max(10).optional(),
  ageRange: z.string().max(32).optional(),
});

const MemorySchema = z.object({
  id: z.string().max(128),
  content: z.string().max(1500),
  category: z.string().max(64),
  sensitive: z.boolean().default(false),
  active: z.boolean().default(true),
});

const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(16000),
        images: z.array(ImageInputSchema).max(4).optional(),
      })
    )
    .min(1)
    .max(30),
  images: z.array(ImageInputSchema).max(4).optional(),
  useSearchGrounding: z.boolean().optional(),
  routerConfig: RouterConfigSchema.optional(),
  personality: PersonalitySchema.optional(),
  memories: z.array(MemorySchema).max(60).optional(),
  contextSnapshot: z.record(z.string(), z.unknown()).optional(),
});

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to LifeOS.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid token';
    res.status(401).json({ error: `Session verification failed: ${msg}` });
  }
}

function safeRouterConfig(_input?: z.infer<typeof RouterConfigSchema>): RouterConfig {
  return {
    primaryProvider: 'none',
    primaryModel: 'unavailable',
    backupProvider: 'none',
  };
}

function buildEmptySnapshot(timezone: string): LifeOSContextSnapshot {
  const todayIso = new Date().toISOString().slice(0, 10);
  return {
    todayIso,
    nowDisplay: new Date().toISOString(),
    timezone,
    tasks: [],
    routines: [],
    habits: [],
    goals: [],
    subjects: [],
    studySessions: [],
    notes: [],
    events: [],
  };
}

function isUnder18Range(ageRange?: string): boolean {
  return ageRange === 'under_18' || ageRange === '13_15' || ageRange === '16_17';
}

function sendAiError(res: Response, err: unknown, fallbackMessage: string) {
  const errorCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : 'AI_UNAVAILABLE';
  const msg =
    errorCode === 'AI_UNAVAILABLE'
      ? AI_UNAVAILABLE_MESSAGE
      : err instanceof Error
      ? err.message
      : fallbackMessage;
  const status = errorCode === 'AI_UNAVAILABLE' ? 503 : 502;
  res.status(status).json({
    error: msg,
    errorCode,
    aiUnavailable: errorCode === 'AI_UNAVAILABLE',
  });
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());

  // Shared OAuth 2.0 callback for GitHub, Slack, and Discord (with & without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], (req, res) => {
    void handleOAuthCallback(req, res);
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use('/api/integrations', createIntegrationRouter(requireAuth));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'LifeOS',
      version: '3.3.0',
      mode: 'local_and_firestore',
      aiEnabled: false,
      aiMessage: AI_UNAVAILABLE_MESSAGE,
    });
  });

  app.get(['/api/intelligence/providers', '/api/shaurya/providers'], requireAuth, (_req, res) => {
    const providers = modelRouter.getAllStatuses();
    const tools = Object.values(SHAURYA_TOOL_REGISTRY).map((t) => ({
      name: t.name,
      description: t.description,
      requiresConfirmation: t.requiresConfirmation,
    }));
    res.json({ providers, tools });
  });

  app.post(['/api/intelligence/providers/test', '/api/shaurya/providers/test'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        provider: z.enum(['none', 'groq', 'gemini', 'openai', 'anthropic']).default('none'),
        model: z.string().max(100).optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid provider test request.' });
      return;
    }
    res.status(503).json({
      connected: false,
      provider: 'none',
      errorCode: 'AI_UNAVAILABLE',
      error: AI_UNAVAILABLE_MESSAGE,
    });
  });

  app.post(['/api/intelligence/command/stream', '/api/shaurya/chat/stream'], requireAuth, async (req: AuthedRequest, res) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request payload.' });
      return;
    }

    const {
      messages,
      images,
      useSearchGrounding,
      routerConfig,
      personality,
      memories = [],
      contextSnapshot,
    } = parsed.data;
    const pConfig = personality ?? {
      tone: 'balanced' as const,
      humor: 'subtle' as const,
      addressStyle: '',
      userName: 'there',
      timezone: 'Asia/Kolkata',
      language: 'English',
    };
    const rConfig = safeRouterConfig(routerConfig);
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

    const snap = (contextSnapshot as unknown as LifeOSContextSnapshot) ?? buildEmptySnapshot(pConfig.timezone);
    const relevantMemories = selectRelevantMemories(lastUserMessage, memories as MemoryItem[], 10);
    const googleTokenHeader = req.headers['x-google-access-token'];
    const googleAccessToken =
      typeof googleTokenHeader === 'string' && googleTokenHeader.trim().length > 10
        ? googleTokenHeader.trim()
        : null;
    const liveExt = req.user?.uid
      ? await gatherLiveIntegrationContext({
          uid: req.user.uid,
          userMessage: lastUserMessage,
          googleAccessToken,
        })
      : { contextBlock: '', servicesQueried: [] };
    const baseScopedContext = buildScopedContext(lastUserMessage, snap);
    const scopedContext = liveExt.contextBlock
      ? `${baseScopedContext}\n\n--- LIVE EXTERNAL INTEGRATIONS ---\n${liveExt.contextBlock}\n\nExternal actions require explicit user approval via a \`\`\`lifeos-action\`\`\` JSON block. Supported external action types: calendar_create_event, gmail_create_draft, gmail_send_email, drive_create_folder, github_create_issue, slack_send_message, discord_send_message.`
      : baseScopedContext;
    const systemInstruction = buildShauryaSystemInstruction(
      pConfig,
      scopedContext,
      formatMemoriesForPrompt(relevantMemories)
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const writeEvent = (event: string, data: Record<string, unknown>) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      let streamedRaw = '';
      const result = await modelRouter.streamResponse(
        {
          systemInstruction,
          messages,
          images,
          useSearchGrounding,
        },
        rConfig,
        (chunk) => {
          streamedRaw += chunk;
          writeEvent('delta', { text: chunk });
        }
      );

      const { cleanText, proposedAction } = parseProposedAction(result.text || streamedRaw);
      writeEvent('done', {
        cleanText,
        proposedAction,
        sources: result.sources ?? [],
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        fallbackUsed: result.fallbackUsed,
        fallbackReason: result.fallbackReason ?? null,
        memoriesUsed: relevantMemories.map((m) => ({
          id: m.id,
          category: m.category,
          content: m.content,
        })),
      });
    } catch (err) {
      const errorCode =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : 'AI_UNAVAILABLE';
      const msg =
        errorCode === 'AI_UNAVAILABLE'
          ? AI_UNAVAILABLE_MESSAGE
          : err instanceof Error
          ? err.message
          : AI_UNAVAILABLE_MESSAGE;
      writeEvent('error', { error: msg, errorCode });
    } finally {
      res.end();
    }
  });

  app.post(['/api/intelligence/quick-capture', '/api/shaurya/quick-capture'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        input: z.string().min(2).max(600),
        todayIso: z.string().max(32),
        timezone: z.string().max(64).default('Asia/Kolkata'),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid quick-capture note.' });
      return;
    }
    try {
      const result = await parseQuickCapture(
        parsed.data.input,
        parsed.data.todayIso,
        parsed.data.timezone,
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Quick capture parsing failed.');
    }
  });

  app.post(['/api/intelligence/goal-breakdown', '/api/shaurya/goal-breakdown'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        title: z.string().min(1).max(180),
        description: z.string().max(2000).default(''),
        deadline: z.string().max(32).default(''),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal breakdown request.' });
      return;
    }
    try {
      const result = await generateGoalBreakdown(
        parsed.data.title,
        parsed.data.description,
        parsed.data.deadline,
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Goal breakdown failed.');
    }
  });

  app.post(['/api/intelligence/summarize-note', '/api/shaurya/summarize-note'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        title: z.string().min(1).max(200),
        content: z.string().min(10).max(20000),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Note must contain at least 10 characters to summarize.' });
      return;
    }
    try {
      const result = await summarizeNote(
        parsed.data.title,
        parsed.data.content,
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Note summarization failed.');
    }
  });

  app.post(['/api/intelligence/document-summary', '/api/shaurya/document-summary'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        title: z.string().min(1).max(200),
        content: z.string().min(15).max(30000),
        language: z.string().max(48).default('English'),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Document text must contain at least 15 characters.' });
      return;
    }
    try {
      const result = await summarizeKnowledgeDoc(
        parsed.data.title,
        parsed.data.content,
        parsed.data.language,
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Document summarization failed.');
    }
  });

  app.post(['/api/intelligence/study-plan', '/api/shaurya/study-plan'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        subjectName: z.string().min(1).max(120),
        remainingChapters: z.array(z.string().max(160)).max(60),
        targetHours: z.number().min(0).max(5000),
        educationLevel: z.string().max(80).optional(),
        language: z.string().max(48).default('English'),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid study plan request.' });
      return;
    }
    try {
      const result = await generateStudyRevisionTip(
        parsed.data.subjectName,
        parsed.data.remainingChapters,
        parsed.data.targetHours,
        safeRouterConfig(parsed.data.routerConfig),
        parsed.data.educationLevel,
        parsed.data.language
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Study plan generation failed.');
    }
  });

  app.post(['/api/intelligence/daily-brief', '/api/shaurya/daily-brief'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        userName: z.string().max(100).default('there'),
        language: z.string().max(48).default('English'),
        contextSnapshot: z.record(z.string(), z.unknown()),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid daily brief request.' });
      return;
    }
    try {
      const snap = parsed.data.contextSnapshot as unknown as LifeOSContextSnapshot;
      const summary = buildScopedContext('daily plan overview status progress', snap);
      const result = await generateDailyBrief(
        summary,
        parsed.data.userName,
        safeRouterConfig(parsed.data.routerConfig),
        parsed.data.language
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Daily brief generation failed.');
    }
  });

  app.post(['/api/intelligence/meal-analyze', '/api/shaurya/meal-analyze'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        foodText: z.string().max(1200).default(''),
        dietaryPrefs: z.string().max(200).optional(),
        allergies: z.string().max(300).optional(),
        mealType: z.string().max(40).default('Lunch'),
        ageRange: z.string().max(32).optional(),
        language: z.string().max(48).default('English'),
        images: z.array(ImageInputSchema).max(2).optional(),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success || (!parsed.data.foodText.trim() && (!parsed.data.images || parsed.data.images.length === 0))) {
      res.status(400).json({ error: 'Provide a meal description or attach a meal photo.' });
      return;
    }
    const mealRouterConfig = safeRouterConfig(parsed.data.routerConfig);
    try {
      const result = await analyzeMeal(
        {
          foodText: parsed.data.foodText,
          dietaryPrefs: parsed.data.dietaryPrefs,
          allergies: parsed.data.allergies,
          mealType: parsed.data.mealType,
          isUnder18: isUnder18Range(parsed.data.ageRange),
          language: parsed.data.language,
          images: parsed.data.images,
        },
        mealRouterConfig
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Meal analysis failed.');
    }
  });

  app.post(['/api/intelligence/fitness-plan', '/api/shaurya/fitness-plan'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        mode: z.string().min(1).max(60),
        targetAreas: z.array(z.string().max(40)).max(8),
        equipment: z.array(z.string().max(60)).max(15),
        experience: z.string().max(40).default('Beginner'),
        durationMinutes: z.number().min(10).max(120).default(35),
        ageRange: z.string().max(32).optional(),
        language: z.string().max(48).default('English'),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fitness plan request.' });
      return;
    }
    try {
      const result = await generateFitnessPlan(
        {
          mode: parsed.data.mode,
          targetAreas: parsed.data.targetAreas,
          equipment: parsed.data.equipment,
          experience: parsed.data.experience,
          durationMinutes: parsed.data.durationMinutes,
          isUnder18: isUnder18Range(parsed.data.ageRange),
          language: parsed.data.language,
        },
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Fitness plan generation failed.');
    }
  });

  app.post(['/api/intelligence/weekly-report', '/api/shaurya/weekly-report'], requireAuth, async (req, res) => {
    const parsed = z
      .object({
        userName: z.string().max(100).default('there'),
        language: z.string().max(48).default('English'),
        contextSnapshot: z.record(z.string(), z.unknown()),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid weekly report request.' });
      return;
    }
    try {
      const snap = parsed.data.contextSnapshot as unknown as LifeOSContextSnapshot;
      const summary = buildScopedContext('weekly report summary overview all', snap);
      const result = await generateWeeklyReport(
        summary,
        parsed.data.userName,
        parsed.data.language,
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Weekly report generation failed.');
    }
  });

  app.post('/api/intelligence/plan', requireAuth, async (req, res) => {
    const parsed = z
      .object({
        goalPrompt: z.string().min(3).max(800),
        planType: z.enum(['daily', 'weekly', 'routine', 'study']).default('daily'),
        todayIso: z.string().min(8).max(32),
        timezone: z.string().max(64).default('Asia/Kolkata'),
        language: z.string().max(48).default('English'),
        contextSnapshot: z.record(z.string(), z.unknown()),
        routerConfig: RouterConfigSchema.optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid planning request.' });
      return;
    }
    try {
      const snap = parsed.data.contextSnapshot as unknown as LifeOSContextSnapshot;
      const summary = buildScopedContext('plan day week routine study schedule organize overview', snap);
      const result = await generateSchedulePlan(
        {
          goalPrompt: parsed.data.goalPrompt,
          planType: parsed.data.planType,
          todayIso: parsed.data.todayIso,
          timezone: parsed.data.timezone,
          language: parsed.data.language,
          contextSummary: summary,
        },
        safeRouterConfig(parsed.data.routerConfig)
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, 'Schedule planning failed.');
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `LifeOS server listening on http://localhost:${port} | mode=local_and_firestore | ai=temporarily_unavailable`
    );
  });
}

createServer().catch((err) => {
  console.error('Failed to start LifeOS server:', err);
  process.exit(1);
});
