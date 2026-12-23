import OpenAI from 'openai';
import { nvidiaConfig } from '../../config/nvidia.js';
import { ApiError } from '../../utils/ApiError.js';

export function createNvidiaClient() {
  const apiKey = nvidiaConfig.apiKey;
  if (!apiKey || !apiKey.trim()) {
    throw new ApiError(
      503,
      'AI analysis is unavailable because the NVIDIA API key is not configured on the server.',
      null,
      'AI_NOT_CONFIGURED'
    );
  }

  return new OpenAI({
    apiKey: apiKey.trim(),
    baseURL: nvidiaConfig.baseURL,
    timeout: nvidiaConfig.timeoutMs,
    maxRetries: 0,
  });
}

export async function callNvidiaChatCompletion({ messages, clientFactory = createNvidiaClient }) {
  const client = clientFactory();

  try {
    const completion = await client.chat.completions.create({
      model: nvidiaConfig.model,
      messages,
      temperature: nvidiaConfig.temperature,
      top_p: nvidiaConfig.topP,
      max_tokens: nvidiaConfig.maxTokens,
      stream: false,
      chat_template_kwargs: { enable_thinking: false },
    });

    const content = completion?.choices?.[0]?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new ApiError(
        502,
        'AI provider returned an empty or malformed response. Please try again.',
        null,
        'AI_INVALID_RESPONSE'
      );
    }

    return {
      content,
      model: completion.model || nvidiaConfig.model,
    };
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    const status = err?.status || err?.statusCode;
    const code = err?.code || '';
    const errMessage = String(err?.message || '');

    if (status === 401 || status === 403) {
      throw new ApiError(
        503,
        'AI service authentication failed. Please verify the server NVIDIA API configuration.',
        null,
        'AI_AUTH_ERROR'
      );
    }

    if (status === 429) {
      throw new ApiError(
        429,
        'AI service rate limit reached. Please wait briefly and retry the analysis.',
        null,
        'AI_RATE_LIMITED'
      );
    }

    if (status === 503 && /safety screening/i.test(errMessage)) {
      throw new ApiError(
        503,
        'NVIDIA image content safety screening is temporarily unavailable.',
        null,
        'AI_IMAGE_SCREENING_UNAVAILABLE'
      );
    }

    if (
      code === 'ETIMEDOUT' ||
      code === 'ECONNABORTED' ||
      err?.name === 'APIConnectionTimeoutError' ||
      err?.constructor?.name === 'APIConnectionTimeoutError' ||
      /timed out|timeout/i.test(errMessage)
    ) {
      throw new ApiError(
        504,
        'AI analysis timed out before completing. Please retry.',
        null,
        'AI_TIMEOUT'
      );
    }

    throw new ApiError(
      502,
      'AI investigation service is temporarily unavailable. Your bug report remains safely stored.',
      null,
      'AI_PROVIDER_UNAVAILABLE'
    );
  }
}
