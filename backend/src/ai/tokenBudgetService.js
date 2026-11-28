import { AIUsageLog } from '../models/AIUsageLog.js';
import { AppError } from '../utils/AppError.js';
import { getAIConfig } from './aiConfig.js';

function getStartOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

export async function getWorkspaceDailyTokenUsage(workspaceId) {
  const startOfDay = getStartOfUtcDay();
  const [agg] = await AIUsageLog.aggregate([
    {
      $match: {
        workspaceId,
        createdAt: { $gte: startOfDay },
      },
    },
    {
      $group: {
        _id: null,
        totalTokens: { $sum: '$totalTokens' },
        requestCount: { $sum: 1 },
      },
    },
  ]);

  const config = getAIConfig();
  const usedTokens = agg?.totalTokens || 0;
  return {
    usedTokens,
    requestCount: agg?.requestCount || 0,
    dailyLimit: config.dailyTokenLimit,
    remainingTokens: Math.max(0, config.dailyTokenLimit - usedTokens),
  };
}

export async function assertWithinWorkspaceTokenBudget(workspaceId, { userId, feature }) {
  const config = getAIConfig();
  const usage = await getWorkspaceDailyTokenUsage(workspaceId);

  if (config.isConfigured && usage.usedTokens >= config.dailyTokenLimit) {
    await AIUsageLog.create({
      workspaceId,
      userId,
      feature,
      provider: config.provider,
      model: config.model,
      totalTokens: 0,
      isFallback: false,
      status: 'budget_exceeded',
      errorMessage: 'Workspace daily AI token budget exceeded',
    });

    throw new AppError(
      'Daily workspace AI token quota exceeded. Please try again tomorrow or contact your administrator.',
      { statusCode: 429, code: 'AI_TOKEN_BUDGET_EXCEEDED' }
    );
  }

  return usage;
}

export async function recordAIUsage({ workspaceId, userId, feature, meta }) {
  const totalTokens = (meta.promptTokens || 0) + (meta.completionTokens || 0);
  return AIUsageLog.create({
    workspaceId,
    userId,
    feature,
    provider: meta.provider || 'disabled',
    model: meta.model || '',
    promptTokens: meta.promptTokens || 0,
    completionTokens: meta.completionTokens || 0,
    totalTokens,
    isFallback: Boolean(meta.isFallback),
    status: meta.status || (meta.isFallback ? 'fallback' : 'completed'),
    latencyMs: meta.latencyMs || 0,
    errorMessage: meta.errorMessage || '',
  });
}
