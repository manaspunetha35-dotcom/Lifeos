import type {
  ProviderId,
  ProviderRequest,
  ProviderResponse,
  ProviderStatus,
} from '../types.ts';

export interface AIProviderAdapter {
  readonly id: ProviderId;
  readonly name: string;
  isConfigured(): boolean;
  getProviderStatus(): ProviderStatus;
  sendMessage(req: ProviderRequest): Promise<ProviderResponse>;
  generateResponse(prompt: string, systemInstruction: string, model: string): Promise<ProviderResponse>;
  streamResponse(
    req: ProviderRequest,
    onDelta: (chunk: string) => void
  ): Promise<ProviderResponse>;
  generateStructuredOutput<T>(
    req: ProviderRequest & { jsonSchema: Record<string, unknown> }
  ): Promise<{ data: T; provider: ProviderId; model: string; latencyMs: number }>;
}

export class ProviderError extends Error {
  readonly provider: ProviderId;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly code: string;

  constructor(
    provider: ProviderId,
    message: string,
    statusCode = 500,
    retryable = false,
    code = 'PROVIDER_ERROR'
  ) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.statusCode = statusCode;
    this.retryable = retryable;
    this.code = code;
  }
}

export function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}
