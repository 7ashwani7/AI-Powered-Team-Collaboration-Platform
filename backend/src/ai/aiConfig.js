import { env } from '../config/env.js';

const DEFAULT_MODELS = {
  disabled: '',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-3-5-haiku-latest',
};

let testOverride = null;

/**
 * Allows automated tests to temporarily inspect or override non-env provider settings
 * without leaking secrets to client code.
 */
export function setAIConfigOverride(override) {
  testOverride = override || null;
}

export function getAIConfig() {
  const provider = testOverride?.provider ?? env.AI_PROVIDER;
  const apiKey = testOverride?.apiKey ?? env.AI_API_KEY;
  const model = testOverride?.model || env.AI_MODEL || DEFAULT_MODELS[provider] || '';
  const timeoutMs = testOverride?.timeoutMs ?? env.AI_TIMEOUT_MS;
  const maxTokensPerRequest = testOverride?.maxTokensPerRequest ?? env.AI_MAX_TOKENS_PER_REQUEST;
  const dailyTokenLimit = testOverride?.dailyTokenLimit ?? env.AI_DAILY_WORKSPACE_TOKEN_LIMIT;

  return {
    provider,
    apiKey,
    model,
    timeoutMs,
    maxTokensPerRequest,
    dailyTokenLimit,
    isConfigured: provider !== 'disabled' && Boolean(apiKey),
  };
}

/**
 * Returns strictly non-sensitive AI configuration metadata safe for frontend inspection.
 */
export function getPublicAIStatus() {
  const cfg = getAIConfig();
  return {
    provider: cfg.provider,
    model: cfg.model || (cfg.isConfigured ? 'configured' : 'deterministic-analyzer'),
    configured: cfg.isConfigured,
    maxTokensPerRequest: cfg.maxTokensPerRequest,
    dailyTokenLimit: cfg.dailyTokenLimit,
    approvalRequiredForMutations: true,
  };
}
