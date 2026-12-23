import { Bug } from '../models/Bug.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'when', 'after', 'into',
  'does', 'not', 'are', 'was', 'were', 'has', 'have', 'had', 'but', 'can', 'will',
  'should', 'page', 'user', 'error', 'issue', 'bug', 'still', 'while', 'upon',
]);

function tokenize(text = '') {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
  );
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) {
    return 0;
  }
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export async function findRelatedBugs(bug, accessibleProjectIds = null, limit = 5) {
  const filter = {
    _id: { $ne: bug._id },
  };

  if (Array.isArray(accessibleProjectIds)) {
    filter.project = { $in: accessibleProjectIds };
  }

  const candidates = await Bug.find(filter)
    .select('bugId title description project affectedModule status severity createdAt')
    .populate('project', 'name projectKey')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();

  const sourceTitleTokens = tokenize(bug.title);
  const sourceDescTokens = tokenize(`${bug.description} ${bug.actualResult || ''}`);
  const sourceModule = (bug.affectedModule || '').trim().toLowerCase();
  const sourceProjectId = (bug.project?._id || bug.project)?.toString();

  const scored = [];

  for (const candidate of candidates) {
    const titleScore = jaccardSimilarity(sourceTitleTokens, tokenize(candidate.title));
    const descScore = jaccardSimilarity(sourceDescTokens, tokenize(candidate.description));
    const sameProject = (candidate.project?._id || candidate.project)?.toString() === sourceProjectId;
    const sameModule =
      sourceModule &&
      (candidate.affectedModule || '').trim().toLowerCase() === sourceModule;

    let combined = titleScore * 0.5 + descScore * 0.3;
    if (sameProject) combined += 0.1;
    if (sameModule) combined += 0.15;

    if (titleScore >= 0.2 || combined >= 0.28) {
      const reasons = [];
      if (titleScore >= 0.25) reasons.push('Similar title wording');
      if (descScore >= 0.15) reasons.push('Overlapping description details');
      if (sameModule) reasons.push(`Same affected module (${candidate.affectedModule})`);
      if (sameProject) reasons.push('Same project');

      scored.push({
        _id: candidate._id,
        bugId: candidate.bugId,
        title: candidate.title,
        status: candidate.status,
        severity: candidate.severity,
        affectedModule: candidate.affectedModule,
        project: candidate.project,
        similarityScore: Number(Math.min(combined, 0.99).toFixed(2)),
        matchReasons: reasons,
      });
    }
  }

  return scored
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, limit);
}
