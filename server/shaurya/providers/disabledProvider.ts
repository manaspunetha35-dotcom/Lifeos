import type {
  ProviderRequest,
  ProviderResponse,
  ProviderStatus,
} from '../types.ts';
import { type AIProviderAdapter, ProviderError } from './base.ts';

export const AI_UNAVAILABLE_MESSAGE = 'AI temporarily unavailable';

/**
 * Placeholder provider adapter kept while external AI providers are disabled.
 * Throws AI_UNAVAILABLE without making network calls or returning fabricated output.
 * Replace or register a concrete AIProviderAdapter in ModelRouter to re-enable AI later.
 */
export class DisabledAIProvider implements AIProviderAdapter {
  readonly id = 'none' as const;
  readonly name = 'External AI Provider';

  isConfigured(): boolean {
    return false;
  }

  getProviderStatus(): ProviderStatus {
    return {
      id: this.id,
      name: this.name,
      configured: false,
      defaultModel: 'unavailable',
      models: [],
      envVarName: 'None',
      lastError: AI_UNAVAILABLE_MESSAGE,
      lastErrorCode: 'AI_UNAVAILABLE',
      lastVerifiedAt: null,
    };
  }

  async sendMessage(_req: ProviderRequest): Promise<ProviderResponse> {
    throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
  }

  async generateResponse(
    _prompt: string,
    _systemInstruction: string,
    _model: string
  ): Promise<ProviderResponse> {
    throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
  }

  async streamResponse(
    _req: ProviderRequest,
    _onDelta: (chunk: string) => void
  ): Promise<ProviderResponse> {
    throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
  }

  async generateStructuredOutput<T>(
    _req: ProviderRequest & { jsonSchema: Record<string, unknown> }
  ): Promise<{ data: T; provider: 'none'; model: string; latencyMs: number }> {
    throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
  }
}
