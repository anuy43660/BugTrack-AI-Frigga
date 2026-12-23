import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';

export const aiAnalysisResultSchema = z.object({
  summary: z.string().min(5).max(1500),
  category: z.enum([
    'Frontend',
    'Backend',
    'Database',
    'API',
    'Authentication',
    'Infrastructure',
    'UI/UX',
    'Other',
  ]),
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  priority: z.enum(['P0', 'P1', 'P2', 'P3']),
  confidence: z.number().min(0).max(1),
  observations: z.array(
    z.object({
      finding: z.string().min(1),
      evidence: z.string().min(1),
    })
  ),
  possibleRootCauses: z.array(
    z.object({
      cause: z.string().min(1),
      reason: z.string().min(1),
      confidence: z.number().min(0).max(1),
    })
  ),
  suspectedAreas: z.array(
    z.object({
      component: z.string().min(1),
      reason: z.string().min(1),
    })
  ),
  debuggingSteps: z.array(z.string().min(1)),
  suggestedFixes: z.array(z.string().min(1)),
  missingInformation: z.array(z.string().min(1)),
  duplicateIndicators: z.array(z.string().min(1)),
  needsHumanReview: z.boolean(),
});

function extractJsonObject(rawText) {
  let cleaned = rawText.trim();

  // Strip optional thinking blocks or markdown json fences if a provider includes them
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    cleaned = fenced[1].trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new ApiError(
      502,
      'AI response did not contain a valid JSON investigation object. Please retry.',
      null,
      'AI_PARSE_ERROR'
    );
  }

  return cleaned.slice(firstBrace, lastBrace + 1);
}

export function parseAndValidateAIResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new ApiError(502, 'AI returned empty content. Please retry.', null, 'AI_PARSE_ERROR');
  }

  const jsonSlice = extractJsonObject(rawText);

  let parsed;
  try {
    parsed = JSON.parse(jsonSlice);
  } catch {
    throw new ApiError(
      502,
      'AI returned malformed JSON output. Please retry the investigation.',
      null,
      'AI_PARSE_ERROR'
    );
  }

  const validated = aiAnalysisResultSchema.safeParse(parsed);
  if (!validated.success) {
    throw new ApiError(
      502,
      'AI output failed schema validation and was not saved as a verified investigation.',
      validated.error.errors.slice(0, 5).map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      })),
      'AI_SCHEMA_ERROR'
    );
  }

  return validated.data;
}
