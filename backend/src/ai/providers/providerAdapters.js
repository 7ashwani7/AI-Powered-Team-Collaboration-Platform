import { logger } from '../../config/logger.js';
import { getAIConfig } from '../aiConfig.js';
import { parseStructuredAIJson } from '../promptGuardrails.js';

async function callOpenAI({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API error (HTTP ${res.status})`);
  }

  const data = await res.json();
  return {
    text: data.choices?.[0]?.message?.content || '',
    promptTokens: data.usage?.prompt_tokens || 0,
    completionTokens: data.usage?.completion_tokens || 0,
  };
}

async function callGemini({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: maxTokens,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Gemini API error (HTTP ${res.status})`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return {
    text,
    promptTokens: data.usageMetadata?.promptTokenCount || 0,
    completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
  };
}

async function callAnthropic({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Anthropic API error (HTTP ${res.status})`);
  }

  const data = await res.json();
  const text = data.content?.map((c) => c.text || '').join('') || '';
  return {
    text,
    promptTokens: data.usage?.input_tokens || 0,
    completionTokens: data.usage?.output_tokens || 0,
  };
}

export const aiProviderAdapter = {
  async callModel({ provider, apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
    if (provider === 'openai') {
      return callOpenAI({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs });
    }
    if (provider === 'gemini') {
      return callGemini({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs });
    }
    if (provider === 'anthropic') {
      return callAnthropic({ apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs });
    }
    throw new Error(`Unsupported AI provider: ${provider}`);
  },
};

/**
 * Executes a structured AI completion when configured, or falls back gracefully
 * to deterministic data-backed analysis on unconfigured providers or upstream failures.
 */
export async function executeWithAIFallback({
  systemPrompt,
  userPrompt,
  fallbackBuilder,
}) {
  const config = getAIConfig();
  const startedAt = Date.now();

  if (!config.isConfigured) {
    return {
      result: await fallbackBuilder(),
      meta: {
        provider: config.provider,
        model: 'deterministic-analyzer',
        promptTokens: 0,
        completionTokens: 0,
        isFallback: true,
        status: 'fallback',
        latencyMs: Date.now() - startedAt,
        errorMessage: '',
      },
    };
  }

  try {
    const raw = await aiProviderAdapter.callModel({
      provider: config.provider,
      apiKey: config.apiKey,
      model: config.model,
      systemPrompt,
      userPrompt,
      maxTokens: config.maxTokensPerRequest,
      timeoutMs: config.timeoutMs,
    });

    const parsed = parseStructuredAIJson(raw.text);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('AI provider returned non-JSON structured output');
    }

    return {
      result: parsed,
      meta: {
        provider: config.provider,
        model: config.model,
        promptTokens: raw.promptTokens || 0,
        completionTokens: raw.completionTokens || 0,
        isFallback: false,
        status: 'completed',
        latencyMs: Date.now() - startedAt,
        errorMessage: '',
      },
    };
  } catch (err) {
    logger.warn('AI provider request failed; engaging deterministic fallback analysis', {
      provider: config.provider,
      error: err.message,
    });

    return {
      result: await fallbackBuilder(),
      meta: {
        provider: config.provider,
        model: config.model || 'deterministic-fallback',
        promptTokens: 0,
        completionTokens: 0,
        isFallback: true,
        status: 'fallback',
        latencyMs: Date.now() - startedAt,
        errorMessage: String(err.message || 'Provider error').slice(0, 400),
      },
    };
  }
}
