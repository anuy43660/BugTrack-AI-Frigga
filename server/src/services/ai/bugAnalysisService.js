import { AIAnalysis } from '../../models/AIAnalysis.js';
import { Comment } from '../../models/Comment.js';
import { nvidiaConfig } from '../../config/nvidia.js';
import { ApiError } from '../../utils/ApiError.js';
import { detectImageSignature, fileStorage } from '../../utils/storage.js';
import { assertBugAccess, getAccessibleProjectIds } from '../bugService.js';
import { findRelatedBugs } from '../duplicateService.js';
import { recordActivity } from '../activityService.js';
import { buildBugAnalysisMessages } from './bugAnalysisPrompt.js';
import { callNvidiaChatCompletion } from './nvidiaClient.js';
import { parseAndValidateAIResponse } from './aiResponseParser.js';

const MAX_IMAGES_FOR_AI = 3;
const MAX_IMAGE_BYTES_FOR_AI = 4 * 1024 * 1024;
const inFlightBugAnalyses = new Set();

async function loadBugScreenshotDataUris(screenshots = []) {
  const uris = [];
  for (const shot of screenshots.slice(0, MAX_IMAGES_FOR_AI)) {
    try {
      const buffer = await fileStorage.readFileBuffer(shot.storageKey);
      if (buffer.length > MAX_IMAGE_BYTES_FOR_AI) {
        continue;
      }
      const detected = detectImageSignature(buffer);
      if (!detected) {
        continue;
      }
      uris.push(`data:${detected.mime};base64,${buffer.toString('base64')}`);
    } catch {
      // Skip unreadable attachment so text analysis can still proceed
    }
  }
  return uris;
}

export async function runBugAIAnalysis(bugId, user, options = {}) {
  const bug = await assertBugAccess(bugId, user);
  const lockKey = bug._id.toString();

  if (inFlightBugAnalyses.has(lockKey)) {
    throw new ApiError(
      409,
      'An AI investigation is already in progress for this bug report. Please wait for it to finish.',
      null,
      'AI_ANALYSIS_IN_PROGRESS'
    );
  }

  inFlightBugAnalyses.add(lockKey);

  const analysisRecord = await AIAnalysis.create({
    bug: bug._id,
    model: nvidiaConfig.model,
    requestedBy: user._id,
    analysisStatus: 'PENDING',
    analysis: null,
    errorMessage: null,
  });

  try {
    const [comments, accessibleProjectIds, imageDataUris] = await Promise.all([
      Comment.find({ bug: bug._id })
        .populate('author', 'name role')
        .sort({ createdAt: 1 })
        .lean(),
      getAccessibleProjectIds(user),
      loadBugScreenshotDataUris(bug.screenshots),
    ]);

    const relatedBugs = await findRelatedBugs(bug, accessibleProjectIds, 5);

    const messages = buildBugAnalysisMessages({
      bug,
      comments,
      relatedBugs,
      imageDataUris,
    });

    let providerResponse;
    let screenshotsUsed = imageDataUris.length;
    let warningMessage = null;

    try {
      providerResponse = await callNvidiaChatCompletion({
        messages,
        ...(options.clientFactory ? { clientFactory: options.clientFactory } : {}),
      });
    } catch (err) {
      // Transparently fall back to text-only only when NVIDIA image screening is down
      if (err instanceof ApiError && err.code === 'AI_IMAGE_SCREENING_UNAVAILABLE' && imageDataUris.length > 0) {
        const textOnlyMessages = buildBugAnalysisMessages({
          bug,
          comments,
          relatedBugs,
          imageDataUris: [],
        });
        providerResponse = await callNvidiaChatCompletion({
          messages: textOnlyMessages,
          ...(options.clientFactory ? { clientFactory: options.clientFactory } : {}),
        });
        screenshotsUsed = 0;
        warningMessage =
          'Attached screenshots could not be visually analyzed because NVIDIA image content safety screening was temporarily unavailable. Findings below are based on report text, logs, and API details only.';
      } else {
        throw err;
      }
    }

    const structuredAnalysis = parseAndValidateAIResponse(providerResponse.content);

    analysisRecord.model = providerResponse.model;
    analysisRecord.analysis = structuredAnalysis;
    analysisRecord.analysisStatus = 'COMPLETED';
    analysisRecord.includedScreenshots = screenshotsUsed;
    analysisRecord.warningMessage = warningMessage;
    await analysisRecord.save();

    await recordActivity({
      actor: user._id,
      bug: bug._id,
      project: bug.project._id,
      action: 'AI_ANALYSIS_COMPLETED',
      description: `${user.name} ran AI investigation on ${bug.bugId} (suggested ${structuredAnalysis.severity} / ${structuredAnalysis.priority})`,
    });

    const populated = await AIAnalysis.findById(analysisRecord._id)
      .populate('requestedBy', 'name email role')
      .lean();

    return {
      analysis: populated,
      relatedBugs,
    };
  } catch (err) {
    analysisRecord.analysisStatus = 'FAILED';
    analysisRecord.errorMessage =
      err instanceof ApiError
        ? err.message
        : 'AI investigation failed due to an unexpected provider error.';
    await analysisRecord.save();

    await recordActivity({
      actor: user._id,
      bug: bug._id,
      project: bug.project._id,
      action: 'AI_ANALYSIS_FAILED',
      description: `AI investigation failed for ${bug.bugId}: ${analysisRecord.errorMessage}`,
    });

    throw err;
  } finally {
    inFlightBugAnalyses.delete(lockKey);
  }
}
