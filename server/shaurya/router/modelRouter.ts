import type {
  ProviderId,
  ProviderRequest,
  ProviderStatus,
  RoutedResult,
  RouterConfig,
} from '../types.ts';
import { type AIProviderAdapter, ProviderError } from '../providers/base.ts';
import { AI_UNAVAILABLE_MESSAGE, DisabledAIProvider } from '../providers/disabledProvider.ts';

/**
 * Pluggable AI provider router.
 * External AI providers are currently detached so LifeOS operates cleanly
 * using local logic and Firestore. Register an AIProviderAdapter implementation
 * here in the future to re-enable AI capabilities without changing app routes.
 */
export class ModelRouter {
  private readonly fallbackAdapter: AIProviderAdapter = new DisabledAIProvider();
  private readonly adapters: Partial<Record<ProviderId, AIProviderAdapter>> = {};

  registerAdapter(adapter: AIProviderAdapter) {
    this.adapters[adapter.id] = adapter;
  }

  getAllStatuses(): ProviderStatus[] {
    const active = Object.values(this.adapters).filter(
      (a): a is AIProviderAdapter => Boolean(a)
    );
    if (active.length === 0) {
      return [this.fallbackAdapter.getProviderStatus()];
    }
    return active.map((a) => a.getProviderStatus());
  }

  getAdapter(id: ProviderId): AIProviderAdapter {
    return this.adapters[id] ?? this.fallbackAdapter;
  }

  private getActiveAdapter(config: RouterConfig): AIProviderAdapter | null {
    const primary = this.adapters[config.primaryProvider];
    if (primary && primary.isConfigured()) return primary;
    if (config.backupProvider && config.backupProvider !== 'none') {
      const backup = this.adapters[config.backupProvider];
      if (backup && backup.isConfigured()) return backup;
    }
    return null;
  }

  async sendMessage(
    req: Omit<ProviderRequest, 'model'>,
    config: RouterConfig
  ): Promise<RoutedResult> {
    const adapter = this.getActiveAdapter(config);
    if (!adapter) {
      throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
    }
    const model = config.primaryModel?.trim() || adapter.getProviderStatus().defaultModel;
    const res = await adapter.sendMessage({ ...req, model });
    return { ...res, fallbackUsed: false };
  }

  async streamResponse(
    req: Omit<ProviderRequest, 'model'>,
    config: RouterConfig,
    onDelta: (chunk: string) => void
  ): Promise<RoutedResult> {
    const adapter = this.getActiveAdapter(config);
    if (!adapter) {
      throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
    }
    const model = config.primaryModel?.trim() || adapter.getProviderStatus().defaultModel;
    const res = await adapter.streamResponse({ ...req, model }, onDelta);
    return { ...res, fallbackUsed: false };
  }

  async generateStructuredOutput<T>(
    req: Omit<ProviderRequest, 'model'> & { jsonSchema: Record<string, unknown> },
    config: RouterConfig
  ): Promise<{
    data: T;
    provider: ProviderId;
    model: string;
    latencyMs: number;
    fallbackUsed: boolean;
    fallbackReason?: string;
  }> {
    const adapter = this.getActiveAdapter(config);
    if (!adapter) {
      throw new ProviderError('none', AI_UNAVAILABLE_MESSAGE, 503, false, 'AI_UNAVAILABLE');
    }
    const model = config.primaryModel?.trim() || adapter.getProviderStatus().defaultModel;
    const res = await adapter.generateStructuredOutput<T>({ ...req, model });
    return { ...res, fallbackUsed: false };
  }
}

export const modelRouter = new ModelRouter();
