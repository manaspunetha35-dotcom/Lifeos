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

const ANTHROPIC_MODELS: ProviderModelOption[] = [
  { id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet', tier: 'balanced' },
  { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', tier: 'fast' },
];

const DEFAULT_MODEL = 'claude-3-5-sonnet-latest';

export class AnthropicProvider implements AIProviderAdapter {
  readonly id = 'anthropic' as const;
  readonly name = 'Anthropic';
  private lastError: string | null = null;
  private lastVerifiedAt: string | null = null;

  isConfigured(): boolean {
    const key = process.env.ANTHROPIC_API_KEY;
    return Boolean(key && key.trim().length > 10);
  }

  getProviderStatus(): ProviderStatus {
    return {
      id: this.id,
      name: this.name,
      configured: this.isConfigured(),
      defaultModel: DEFAULT_MODEL,
      models: ANTHROPIC_MODELS,
      envVarName: 'ANTHROPIC_API_KEY',
      lastError: this.lastError,
      lastVerifiedAt: this.lastVerifiedAt,
    };
  }

  private getKey(): string {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key || !key.trim()) {
      throw new ProviderError(
        'anthropic',
        'ANTHROPIC_API_KEY is not configured in server environment variables.',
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
        fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            system: req.systemInstruction,
            messages: req.messages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        }),
        req.timeoutMs ?? 45000,
        'Anthropic'
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const msg = `Anthropic HTTP ${res.status}: ${body.slice(0, 220)}`;
        this.lastError = msg;
        throw new ProviderError('anthropic', msg, res.status, res.status === 429 || res.status >= 500);
      }
      const data = (await res.json()) as {
        content?: Array<{ type: string; text?: string }>;
      };
      const text = (data.content ?? [])
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join('')
        .trim();
      if (!text) {
        throw new ProviderError('anthropic', 'Anthropic returned an empty message.', 502, true);
      }
      this.lastError = null;
      this.lastVerifiedAt = new Date().toISOString();
      return { text, provider: this.id, model, latencyMs: Date.now() - start };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      throw new ProviderError('anthropic', `Anthropic request failed: ${msg}`, 502, true);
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
        fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            stream: true,
            system: req.systemInstruction,
            messages: req.messages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        }),
        req.timeoutMs ?? 45000,
        'Anthropic stream'
      );
      if (!res.ok || !res.body) {
        const body = await res.text().catch(() => '');
        const msg = `Anthropic stream HTTP ${res.status}: ${body.slice(0, 220)}`;
        this.lastError = msg;
        throw new ProviderError('anthropic', msg, res.status, res.status === 429 || res.status >= 500);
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
          try {
            const parsed = JSON.parse(trimmed.slice(6)) as {
              type?: string;
              delta?: { type?: string; text?: string };
            };
            if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta' && parsed.delta.text) {
              fullText += parsed.delta.text;
              onDelta(parsed.delta.text);
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }
      if (!fullText.trim()) {
        throw new ProviderError('anthropic', 'Anthropic stream produced empty output.', 502, true);
      }
      this.lastError = null;
      this.lastVerifiedAt = new Date().toISOString();
      return { text: fullText, provider: this.id, model, latencyMs: Date.now() - start };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      throw new ProviderError('anthropic', `Anthropic stream failed: ${msg}`, 502, true);
    }
  }

  async generateStructuredOutput<T>(
    req: ProviderRequest & { jsonSchema: Record<string, unknown> }
  ): Promise<{ data: T; provider: 'anthropic'; model: string; latencyMs: number }> {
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
