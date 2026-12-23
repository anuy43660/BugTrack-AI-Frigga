import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Bug } from '../models/Bug.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { Counter } from '../models/Counter.js';
import { AIAnalysis } from '../models/AIAnalysis.js';
import { generateBugId } from './generateBugId.js';

export async function seedSampleData({ reset = false } = {}) {
  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Project.deleteMany({}),
      Bug.deleteMany({}),
      Comment.deleteMany({}),
      Activity.deleteMany({}),
      AIAnalysis.deleteMany({}),
      Counter.deleteMany({}),
    ]);
  }

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return { skipped: true };
  }

  const [admin, dev1, dev2, tester] = await User.create([
    {
      name: 'Anish Kumar',
      email: 'admin@bugtrack.dev',
      password: 'Password123!',
      role: 'ADMIN',
    },
    {
      name: 'Suraj Verma',
      email: 'suraj.dev@bugtrack.dev',
      password: 'Password123!',
      role: 'DEVELOPER',
    },
    {
      name: 'Sunny Sharma',
      email: 'sunny.dev@bugtrack.dev',
      password: 'Password123!',
      role: 'DEVELOPER',
    },
    {
      name: 'Priya Nair',
      email: 'priya.qa@bugtrack.dev',
      password: 'Password123!',
      role: 'TESTER',
    },
  ]);

  const [checkoutProject, authProject, analyticsProject] = await Project.create([
    {
      name: 'Checkout & Billing Web',
      description: 'Customer subscription checkout, invoice generation, and Stripe webhook sync.',
      projectKey: 'CHK',
      members: [admin._id, dev1._id, dev2._id, tester._id],
      createdBy: admin._id,
      status: 'ACTIVE',
    },
    {
      name: 'Identity & Access Gateway',
      description: 'OAuth2 SSO, session refresh rotation, and RBAC token verification services.',
      projectKey: 'IAM',
      members: [admin._id, dev1._id, tester._id],
      createdBy: admin._id,
      status: 'ACTIVE',
    },
    {
      name: 'Merchant Analytics Console',
      description: 'Real-time order telemetry dashboard, CSV exports, and revenue reporting.',
      projectKey: 'MAC',
      members: [admin._id, dev2._id, tester._id],
      createdBy: admin._id,
      status: 'ACTIVE',
    },
  ]);

  const sampleBugs = [
    {
      title: 'Token refresh loop logs users out after idle tab resumes',
      description:
        'When a browser tab stays inactive for over 20 minutes and the user clicks any navigation link, concurrent API requests trigger simultaneous refresh calls and invalidate the session.',
      project: authProject._id,
      affectedModule: 'Session Refresh Interceptor',
      reproductionSteps:
        '1. Sign in to Staging.\n2. Leave tab idle for 20 minutes until access token expires.\n3. Open Dashboard which fires 3 parallel API requests.\n4. Observe 401 followed by forced redirect to /login.',
      expectedResult: 'A single token refresh call should succeed and replay queued requests seamlessly.',
      actualResult: 'All 3 requests hit /auth/refresh concurrently; second call revokes refresh family and logs user out.',
      severity: 'Critical',
      priority: 'P0',
      status: 'In Progress',
      reportedBy: tester._id,
      assignedTo: dev1._id,
      browser: 'Chrome 131',
      operatingSystem: 'Windows 11',
      environment: 'Staging',
      consoleLogs:
        'POST /api/auth/refresh 401 (Unauthorized)\nAuthInterceptor: Refresh token reuse detected, clearing local session',
      apiErrorDetails: '{"status":401,"code":"REFRESH_TOKEN_REVOKED","endpoint":"POST /api/auth/refresh"}',
    },
    {
      title: 'Promo code discount not recalculated when switching billing cycle',
      description:
        'Applying a 20% promo code on the monthly plan and toggling to annual keeps the monthly dollar discount value instead of recalculating 20% of the annual subtotal.',
      project: checkoutProject._id,
      affectedModule: 'Pricing Summary Calculator',
      reproductionSteps:
        '1. Go to /checkout?plan=pro.\n2. Enter promo code SAVE20 and click Apply.\n3. Switch billing cycle toggle from Monthly to Annual.\n4. Inspect order total.',
      expectedResult: 'Discount should recalculate to 20% of the annual total ($96 off $480).',
      actualResult: 'Discount stays stuck at $9.80 while subtotal changes to $480.',
      severity: 'High',
      priority: 'P1',
      status: 'Assigned',
      reportedBy: tester._id,
      assignedTo: dev2._id,
      browser: 'Firefox 133',
      operatingSystem: 'macOS 15',
      environment: 'Staging',
      consoleLogs: 'Warning: PricingState memo dependency missed billingCycle update',
      apiErrorDetails: 'POST /api/checkout/quote returned 200 with stale discountAmount: 980',
    },
    {
      title: 'CSV export drops rows containing commas in merchant names',
      description:
        'Exporting transaction reports for merchants with commas in their legal name shifts subsequent columns to the right in Excel and Google Sheets.',
      project: analyticsProject._id,
      affectedModule: 'Report CSV Serializer',
      reproductionSteps:
        '1. Filter transactions for "Northwind, LLC".\n2. Click Export CSV.\n3. Open downloaded file in spreadsheet viewer.',
      expectedResult: 'Fields containing commas should be wrapped in double quotes per RFC 4180.',
      actualResult: 'Unescaped comma splits merchant name across two columns.',
      severity: 'Medium',
      priority: 'P2',
      status: 'Fixed',
      reportedBy: tester._id,
      assignedTo: dev2._id,
      browser: 'Edge 131',
      operatingSystem: 'Windows 11',
      environment: 'Production',
      resolutionNotes: 'Wrapped all CSV cells with RFC 4180 quote escaping and added regression unit test.',
    },
    {
      title: 'Duplicate webhook delivery creates two paid invoice entries',
      description:
        'When Stripe retries invoice.paid due to a transient gateway timeout, the webhook handler inserts a second invoice document without checking stripeEventId idempotency.',
      project: checkoutProject._id,
      affectedModule: 'Stripe Webhook Handler',
      reproductionSteps:
        '1. Replay identical invoice.paid webhook payload twice using Stripe CLI.\n2. Query billing history for the customer.',
      expectedResult: 'Duplicate event ID should be acknowledged with 200 without creating a second invoice.',
      actualResult: 'Two identical invoice rows appear in customer billing table.',
      severity: 'Critical',
      priority: 'P0',
      status: 'New',
      reportedBy: tester._id,
      assignedTo: null,
      browser: 'API / Server',
      operatingSystem: 'Linux',
      environment: 'Staging',
      consoleLogs: 'MongoServerError absent because unique index missing on stripeEventId',
      apiErrorDetails: 'POST /api/webhooks/stripe -> 200 OK (duplicate record inserted)',
    },
    {
      title: 'Date range filter resets to Last 7 Days after pagination click',
      description:
        'Selecting Last 90 Days on the Merchant Analytics table and navigating to page 2 resets the query params back to the default 7-day range.',
      project: analyticsProject._id,
      affectedModule: 'Analytics Table Pagination',
      reproductionSteps:
        '1. Open Merchant Analytics -> Orders.\n2. Change Date Range to Last 90 Days.\n3. Click Next Page.',
      expectedResult: 'Page 2 loads with the Last 90 Days filter preserved.',
      actualResult: 'URL drops range parameter and table displays Last 7 Days.',
      severity: 'Low',
      priority: 'P3',
      status: 'Closed',
      reportedBy: tester._id,
      assignedTo: dev2._id,
      verifiedBy: tester._id,
      browser: 'Chrome 131',
      operatingSystem: 'Ubuntu 24.04',
      environment: 'Staging',
      resolutionNotes: 'Merged existing URLSearchParams when updating page query parameter.',
    },
    {
      title: 'Session cookie rejected on Safari when redirected from SSO callback',
      description:
        'After authenticating via SAML SSO callback, Safari strips the session cookie on the cross-site redirect and shows an empty dashboard.',
      project: authProject._id,
      affectedModule: 'SSO Callback Handler',
      reproductionSteps:
        '1. Initiate SAML login in Safari 18.\n2. Complete IdP authentication.\n3. Observe redirect to /overview.',
      expectedResult: 'User lands on authenticated dashboard.',
      actualResult: 'GET /api/auth/me returns 401 on Safari due to SameSite cookie policy.',
      severity: 'High',
      priority: 'P1',
      status: 'Reopened',
      reportedBy: tester._id,
      assignedTo: dev1._id,
      browser: 'Safari 18',
      operatingSystem: 'macOS 15',
      environment: 'Staging',
      consoleLogs: 'GET /api/auth/me 401 (Unauthorized)',
      apiErrorDetails: '{"status":401,"message":"Authentication required"}',
    },
  ];

  const createdBugs = [];
  for (const item of sampleBugs) {
    const bugId = await generateBugId();
    const bug = await Bug.create({
      ...item,
      bugId,
      statusHistory: [
        {
          from: null,
          to: 'New',
          changedBy: tester._id,
          note: 'Bug report created',
        },
        ...(item.status !== 'New'
          ? [
              {
                from: 'New',
                to: item.status,
                changedBy: item.assignedTo || admin._id,
                note: item.resolutionNotes || 'Workflow status updated',
              },
            ]
          : []),
      ],
    });
    createdBugs.push(bug);

    await Activity.create({
      actor: tester._id,
      bug: bug._id,
      project: bug.project,
      action: 'BUG_CREATED',
      description: `${tester.name} reported ${bug.bugId}: ${bug.title}`,
    });
  }

  await Comment.create([
    {
      bug: createdBugs[0]._id,
      author: tester._id,
      message: 'Reproduced consistently with DevTools network throttling set to Fast 3G.',
    },
    {
      bug: createdBugs[0]._id,
      author: dev1._id,
      message: 'Confirmed the Axios response interceptor does not deduplicate concurrent refresh promises. Adding a shared in-flight promise lock.',
    },
  ]);

  return {
    skipped: false,
    users: 4,
    projects: 3,
    bugs: createdBugs.length,
  };
}

// Run directly via `npm run seed`
const isDirectExecution = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectExecution) {
  connectDatabase()
    .then(() => seedSampleData({ reset: process.argv.includes('--reset') }))
    .then((result) => {
      console.log('Seed completed:', result);
      return disconnectDatabase();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err.message);
      await disconnectDatabase();
      process.exit(1);
    });
}
