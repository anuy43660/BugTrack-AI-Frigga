import { Bug } from '../models/Bug.js';
import { Project } from '../models/Project.js';
import { AIAnalysis } from '../models/AIAnalysis.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getAccessibleProjectIds } from '../services/bugService.js';
import { getRecentActivities } from '../services/activityService.js';

async function buildScopeFilters(user) {
  const accessibleProjectIds = await getAccessibleProjectIds(user);
  if (accessibleProjectIds === null) {
    return { projectMatch: {}, bugMatch: {}, activityMatch: {} };
  }
  // Scope non-admin analytics strictly to projects where the user is an active member
  return {
    projectMatch: { _id: { $in: accessibleProjectIds } },
    bugMatch: { project: { $in: accessibleProjectIds } },
    activityMatch: { project: { $in: accessibleProjectIds } },
  };
}

async function computeBugAnalytics(bugMatch) {
  const [bySeverityRaw, byStatusRaw, byProjectRaw, monthlyTrendRaw] = await Promise.all([
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$project', count: { $sum: 1 } } },
      {
        $lookup: {
          from: 'projects',
          localField: '_id',
          foreignField: '_id',
          as: 'projectDoc',
        },
      },
      { $unwind: '$projectDoc' },
      {
        $project: {
          _id: 0,
          projectId: '$_id',
          name: '$projectDoc.name',
          projectKey: '$projectDoc.projectKey',
          count: 1,
        },
      },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    Bug.aggregate([
      { $match: bugMatch },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
          },
          reported: { $sum: 1 },
          resolved: {
            $sum: {
              $cond: [{ $in: ['$status', ['Fixed', 'Closed']] }, 1, 0],
            },
          },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 },
    ]),
  ]);

  const severities = ['Critical', 'High', 'Medium', 'Low'];
  const severityMap = new Map(bySeverityRaw.map((item) => [item._id, item.count]));
  const bySeverity = severities.map((severity) => ({
    name: severity,
    count: severityMap.get(severity) || 0,
  }));

  const statuses = ['New', 'Assigned', 'In Progress', 'Fixed', 'Closed', 'Reopened'];
  const statusMap = new Map(byStatusRaw.map((item) => [item._id, item.count]));
  const byStatus = statuses.map((status) => ({
    name: status,
    count: statusMap.get(status) || 0,
  }));

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyTrend = monthlyTrendRaw.map((item) => ({
    month: `${monthNames[item._id.month - 1]} ${item._id.year}`,
    reported: item.reported,
    resolved: item.resolved,
  }));

  return { bySeverity, byStatus, byProject: byProjectRaw, monthlyTrend };
}

async function computeDeveloperOverview(bugMatch, includeEmail = false) {
  const projection = {
    _id: 0,
    developerId: '$_id',
    name: '$dev.name',
    assigned: 1,
    inProgress: 1,
    fixed: 1,
    closed: 1,
    reopened: 1,
    resolved: { $add: ['$fixed', '$closed'] },
  };
  if (includeEmail) {
    projection.email = '$dev.email';
  }

  return Bug.aggregate([
    { $match: { ...bugMatch, assignedTo: { $ne: null } } },
    {
      $group: {
        _id: '$assignedTo',
        assigned: { $sum: 1 },
        inProgress: {
          $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] },
        },
        fixed: {
          $sum: { $cond: [{ $eq: ['$status', 'Fixed'] }, 1, 0] },
        },
        closed: {
          $sum: { $cond: [{ $eq: ['$status', 'Closed'] }, 1, 0] },
        },
        reopened: {
          $sum: { $cond: [{ $eq: ['$status', 'Reopened'] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'dev',
      },
    },
    { $unwind: '$dev' },
    { $project: projection },
    { $sort: { resolved: -1, assigned: -1 } },
  ]);
}

export const getDashboardAnalytics = asyncHandler(async (req, res) => {
  const { projectMatch, bugMatch, activityMatch } = await buildScopeFilters(req.user);

  const accessibleBugIds = (await Bug.find(bugMatch).select('_id').lean()).map((b) => b._id);

  const [
    totalProjects,
    bugCountsRaw,
    criticalOpenBugs,
    charts,
    developerOverview,
    recentActivities,
    completedAiCount,
  ] = await Promise.all([
    Project.countDocuments(projectMatch),
    Bug.aggregate([
      { $match: bugMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Bug.countDocuments({
      ...bugMatch,
      severity: 'Critical',
      status: { $ne: 'Closed' },
    }),
    computeBugAnalytics(bugMatch),
    computeDeveloperOverview(bugMatch, req.user.role === 'ADMIN'),
    getRecentActivities(activityMatch, 12),
    AIAnalysis.countDocuments({ bug: { $in: accessibleBugIds }, analysisStatus: 'COMPLETED' }),
  ]);

  const countByStatus = Object.fromEntries(bugCountsRaw.map((c) => [c._id, c.count]));
  const totalBugs = Object.values(countByStatus).reduce((sum, n) => sum + n, 0);
  const newBugs = countByStatus.New || 0;
  const assignedBugs = countByStatus.Assigned || 0;
  const inProgressBugs = countByStatus['In Progress'] || 0;
  const fixedBugs = countByStatus.Fixed || 0;
  const closedBugs = countByStatus.Closed || 0;
  const reopenedBugs = countByStatus.Reopened || 0;
  const openBugs = newBugs + assignedBugs + inProgressBugs + reopenedBugs;

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalProjects,
        totalBugs,
        openBugs,
        criticalBugs: criticalOpenBugs,
        inProgressBugs,
        fixedBugs,
        closedBugs,
        reopenedBugs,
        completedAiCount,
      },
      charts: {
        ...charts,
        developerOverview,
      },
      recentActivities,
    },
  });
});

export const getBugAnalytics = asyncHandler(async (req, res) => {
  const { bugMatch } = await buildScopeFilters(req.user);
  const charts = await computeBugAnalytics(bugMatch);

  res.status(200).json({
    success: true,
    data: charts,
  });
});

export const getDeveloperAnalytics = asyncHandler(async (req, res) => {
  const { bugMatch } = await buildScopeFilters(req.user);
  const developers = await computeDeveloperOverview(bugMatch, req.user.role === 'ADMIN');

  res.status(200).json({
    success: true,
    data: { developers },
  });
});
