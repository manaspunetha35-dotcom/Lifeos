import type {
  ProviderModelOption,
  ProviderRequest,
  ProviderResponse,
  ProviderStatus,
} from '../types.ts';
import {
  type AIProviderAdapter,
  extractJsonObject,
  ProviderError,
  withTimeout,
} from './base.ts';

const OPENAI_MODELS: ProviderModelOption[] = [
  { id: 'gpt-4o-mini', label: 'GPT-4o mini', tier: 'fast' },
  { id: 'gpt-4o', label: 'GPT-4o', tier: 'balanced' },
  { id: 'o3-mini', label: 'o3-mini', tier: 'reasoning' },
];

const DEFAULT_MODEL = 'gpt-4o-mini';

export class OpenAIProvider implements AIProviderAdapter {
  readonly id = 'openai' as const;
  readonly name = 'OpenAI';
  private lastError: string | null = null;
  private lastVerifiedAt: string | null = null;

  isConfigured(): boolean {
    const key = process.env.OPENAI_API_KEY;
    return Boolean(key && key.trim().length > 10);
  }

  getProviderStatus(): ProviderStatus {
    return {
      id: this.id,
      name: this.name,
      configured: this.isConfigured(),
      defaultModel: DEFAULT_MODEL,
      models: OPENAI_MODELS,
      envVarName: 'OPENAI_API_KEY',
      lastError: this.lastError,
      lastVerifiedAt: this.lastVerifiedAt,
    };
  }

  private getKey(): string {
    const key = process.env.OPENAI_API_KEY;
    if (!key || !key.trim()) {
      throw new ProviderError(
        'openai',
        'OPENAI_API_KEY is not configured in server environment variables.',
        503,
        false
      );
    }
    return key.trim();
  }

  async sendMessage(req: ProviderRequest): Promise<ProviderResponse> {
    const start = Date.now();
    const key = this.getKey();
    const model = req.model || DEFAULT_MODEL;
    try {
      const res = await withTimeout(
        fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: req.systemInstruction },
              ...req.messages,
            ],
            ...(req.jsonSchema ? { response_format: { type: 'json_object' } } : {}),
          }),
        }),
        req.timeoutMs ?? 45000,
        'OpenAI'
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const msg = `OpenAI HTTP ${res.status}: ${body.slice(0, 220)}`;
        this.lastError = msg;
        throw new ProviderError('openai', msg, res.status, res.status === 429 || res.status >= 500);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (!text) {
        throw new ProviderError('openai', 'OpenAI returned an empty message.', 502, true);
      }
      this.lastError = null;
      this.lastVerifiedAt = new Date().toISOString();
      return { text, provider: this.id, model, latencyMs: Date.now() - start };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      throw new ProviderError('openai', `OpenAI request failed: ${msg}`, 502, true);
    }
  }

  async generateResponse(
    prompt: string,
    systemInstruction: string,
    model: string
  ): Promise<ProviderResponse> {
    return this.sendMessage({
      model,
      systemInstruction,
      messages: [{ role: 'user', content: prompt }],
    });
  }

  async streamResponse(
    req: ProviderRequest,
    onDelta: (chunk: string) => void
  ): Promise<ProviderResponse> {
    const start = Date.now();
    const key = this.getKey();
    const model = req.model || DEFAULT_MODEL;
    try {
      const res = await withTimeout(
        fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model,
            stream: true,
            messages: [
              { role: 'system', content: req.systemInstruction },
              ...req.messages,
            ],
          }),
        }),
        req.timeoutMs ?? 45000,
        'OpenAI stream'
      );
      if (!res.ok || !res.body) {
        const body = await res.text().catch(() => '');
        const msg = `OpenAI stream HTTP ${res.status}: ${body.slice(0, 220)}`;
        this.lastError = msg;
        throw new ProviderError('openai', msg, res.status, res.status === 429 || res.status >= 500);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          const payload = trimmed.slice(6);
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              fullText += delta;
              onDelta(delta);
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }
      if (!fullText.trim()) {
        throw new ProviderError('openai', 'OpenAI stream produced empty output.', 502, true);
      }
      this.lastError = null;
      this.lastVerifiedAt = new Date().toISOString();
      return { text: fullText, provider: this.id, model, latencyMs: Date.now() - start };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      throw new ProviderError('openai', `OpenAI stream failed: ${msg}`, 502, true);
    }
  }

  async generateStructuredOutput<T>(
    req: ProviderRequest & { jsonSchema: Record<string, unknown> }
  ): Promise<{ data: T; provider: 'openai'; model: string; latencyMs: number }> {
    const schemaInstruction = `${req.systemInstruction}\n\nRespond ONLY with valid JSON matching this schema:\n${JSON.stringify(req.jsonSchema)}`;
    const res = await this.sendMessage({
      ...req,
      systemInstruction: schemaInstruction,
    });
    return {
      data: extractJsonObject<T>(res.text),
      provider: this.id,
      model: res.model,
      latencyMs: res.latencyMs,
    };
  }
}
