import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  clearTestDb,
  SAMPLE_PNG_BUFFER,
  setupTestDb,
  teardownTestDb,
} from './testHelper.js';
import { runBugAIAnalysis } from '../src/services/ai/bugAnalysisService.js';
import { parseAndValidateAIResponse } from '../src/services/ai/aiResponseParser.js';
import { User } from '../src/models/User.js';
import { AIAnalysis } from '../src/models/AIAnalysis.js';

let app;

beforeAll(async () => {
  app = await setupTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  delete process.env.NVIDIA_API_KEY;
});

afterAll(async () => {
  await teardownTestDb();
});

const VALID_AI_PAYLOAD = {
  summary: 'Concurrent token refresh requests invalidate the active session after idle timeout.',
  category: 'Authentication',
  severity: 'Critical',
  priority: 'P0',
  confidence: 0.84,
  observations: [
    {
      finding: 'Parallel API calls trigger duplicate /api/auth/refresh requests',
      evidence: 'Console log reports REFRESH_TOKEN_REVOKED on second 401 response.',
    },
  ],
  possibleRootCauses: [
    {
      cause: 'Missing single-flight mutex in HTTP response interceptor',
      reason: 'Multiple expired requests independently request token rotation.',
      confidence: 0.82,
    },
  ],
  suspectedAreas: [
    {
      component: 'Axios Auth Interceptor',
      reason: 'Handles 401 retries and token refresh lifecycle.',
    },
  ],
  debuggingSteps: [
    'Inspect network waterfall for parallel POST /api/auth/refresh calls.',
    'Check refresh token rotation policy in backend auth controller.',
  ],
  suggestedFixes: [
    'Queue concurrent 401 requests behind a single shared refresh promise.',
  ],
  missingInformation: [
    'Backend token TTL and refresh family revocation configuration.',
  ],
  duplicateIndicators: [],
  needsHumanReview: true,
};

async function createSampleBugWithScreenshot(attachImage = true) {
  const adminRes = await request(app).post('/api/auth/register').send({
    name: 'Admin',
    email: 'ai-admin@test.dev',
    password: 'Password123!',
    role: 'ADMIN',
  });
  const adminToken = adminRes.body.data.token;
  const adminUser = await User.findById(adminRes.body.data.user._id);

  const projectRes = await request(app)
    .post('/api/projects')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Auth Gateway', projectKey: 'AUTH' });

  const reqBuilder = request(app)
    .post('/api/bugs')
    .set('Authorization', `Bearer ${adminToken}`)
    .field('title', 'Session refresh fails on concurrent requests')
    .field('description', 'Idle tab triggers simultaneous refresh calls causing logout.')
    .field('project', projectRes.body.data.project._id)
    .field('affectedModule', 'Auth Interceptor')
    .field('reproductionSteps', '1. Wait for expiry. 2. Open dashboard.')
    .field('expectedResult', 'Session refreshes transparently.')
    .field('actualResult', 'Forced logout with 401.')
    .field('severity', 'High')
    .field('consoleLogs', 'POST /api/auth/refresh 401 REFRESH_TOKEN_REVOKED');

  if (attachImage) {
    reqBuilder.attach('screenshots', SAMPLE_PNG_BUFFER, {
      filename: 'error-screen.png',
      contentType: 'image/png',
    });
  }

  const bugRes = await reqBuilder;
  return { adminToken, adminUser, bug: bugRes.body.data.bug };
}

describe('AI Investigation Engine & Reliability', () => {
  it('validates structured JSON and rejects malformed or incomplete AI responses', () => {
    const valid = parseAndValidateAIResponse(JSON.stringify(VALID_AI_PAYLOAD));
    expect(valid.category).toBe('Authentication');
    expect(valid.needsHumanReview).toBe(true);

    // Supports fenced JSON stripping
    const fenced = parseAndValidateAIResponse(
      `\`\`\`json\n${JSON.stringify(VALID_AI_PAYLOAD)}\n\`\`\``
    );
    expect(fenced.severity).toBe('Critical');

    expect(() => parseAndValidateAIResponse('Not JSON at all')).toThrow();
    expect(() => parseAndValidateAIResponse('{"summary":"incomplete"}')).toThrow();
  });

  it('returns 503 and preserves bug when NVIDIA_API_KEY is missing', async () => {
    const { adminToken, bug } = await createSampleBugWithScreenshot(false);

    const res = await request(app)
      .post(`/api/bugs/${bug._id}/analyze`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/NVIDIA API key/i);

    // Failed attempt is recorded without destroying bug data
    const history = await AIAnalysis.find({ bug: bug._id });
    expect(history).toHaveLength(1);
    expect(history[0].analysisStatus).toBe('FAILED');
  });

  it('runs text-only and multimodal screenshot analysis and preserves non-destructive history', async () => {
    const { adminUser, bug } = await createSampleBugWithScreenshot(true);
    let capturedMessages = null;

    const mockClientFactory = () => ({
      chat: {
        completions: {
          create: async (payload) => {
            capturedMessages = payload.messages;
            return {
              model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
              choices: [{ message: { content: JSON.stringify(VALID_AI_PAYLOAD) } }],
            };
          },
        },
      },
    });

    const firstResult = await runBugAIAnalysis(bug._id, adminUser, {
      clientFactory: mockClientFactory,
    });

    expect(firstResult.analysis.analysisStatus).toBe('COMPLETED');
    expect(firstResult.analysis.includedScreenshots).toBe(1);
    expect(firstResult.analysis.analysis.severity).toBe('Critical');

    // Verify multimodal image_url payload uses base64 data URI, not local path
    const userParts = capturedMessages[1].content;
    const imagePart = userParts.find((p) => p.type === 'image_url');
    expect(imagePart).toBeTruthy();
    expect(imagePart.image_url.url).toMatch(/^data:image\/png;base64,/);

    // Re-analysis creates a second record rather than overwriting the first
    await runBugAIAnalysis(bug._id, adminUser, { clientFactory: mockClientFactory });
    const allRecords = await AIAnalysis.find({ bug: bug._id });
    expect(allRecords).toHaveLength(2);
  });

  it('maps provider 429 rate limit and invalid JSON errors safely', async () => {
    const { adminUser, bug } = await createSampleBugWithScreenshot(false);

    const rateLimitFactory = () => ({
      chat: {
        completions: {
          create: async () => {
            const err = new Error('Too many requests');
            err.status = 429;
            throw err;
          },
        },
      },
    });

    await expect(
      runBugAIAnalysis(bug._id, adminUser, { clientFactory: rateLimitFactory })
    ).rejects.toMatchObject({ statusCode: 429 });

    const badJsonFactory = () => ({
      chat: {
        completions: {
          create: async () => ({
            model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
            choices: [{ message: { content: 'Sure! Here is my opinion without JSON.' } }],
          }),
        },
      },
    });

    await expect(
      runBugAIAnalysis(bug._id, adminUser, { clientFactory: badJsonFactory })
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('maps request timeouts to 504 AI_TIMEOUT and falls back transparently if image safety screening is unavailable', async () => {
    const { adminUser, bug } = await createSampleBugWithScreenshot(true);

    const timeoutFactory = () => ({
      chat: {
        completions: {
          create: async () => {
            const err = new Error('Request timed out.');
            throw err;
          },
        },
      },
    });

    await expect(
      runBugAIAnalysis(bug._id, adminUser, { clientFactory: timeoutFactory })
    ).rejects.toMatchObject({ statusCode: 504, code: 'AI_TIMEOUT' });

    let callCount = 0;
    const screeningFallbackFactory = () => ({
      chat: {
        completions: {
          create: async (payload) => {
            callCount += 1;
            const hasImage = payload.messages[1].content.some((p) => p.type === 'image_url');
            if (hasImage) {
              const err = new Error('503 content safety screening is temporarily unavailable');
              err.status = 503;
              throw err;
            }
            return {
              model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
              choices: [{ message: { content: JSON.stringify(VALID_AI_PAYLOAD) } }],
            };
          },
        },
      },
    });

    const result = await runBugAIAnalysis(bug._id, adminUser, {
      clientFactory: screeningFallbackFactory,
    });
    expect(callCount).toBe(2);
    expect(result.analysis.analysisStatus).toBe('COMPLETED');
    expect(result.analysis.includedScreenshots).toBe(0);
    expect(result.analysis.warningMessage).toMatch(/safety screening/i);
  });
});
