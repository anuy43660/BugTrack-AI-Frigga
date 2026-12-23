import { Activity } from '../models/Activity.js';

export async function recordActivity({ actor, bug = null, project = null, action, description }) {
  return Activity.create({
    actor,
    bug,
    project,
    action,
    description: description.slice(0, 500),
  });
}

export async function getBugActivities(bugId, limit = 50) {
  return Activity.find({ bug: bugId })
    .populate('actor', 'name email role')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

export async function getRecentActivities(filter = {}, limit = 30) {
  return Activity.find(filter)
    .populate('actor', 'name email role')
    .populate('bug', 'bugId title status severity')
    .populate('project', 'name projectKey')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}
