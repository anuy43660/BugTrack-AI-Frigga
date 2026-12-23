import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  FolderKanban,
  RotateCcw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { analyticsApi } from '../api/endpoints';
import { formatRelativeTime } from '../utils/formatters';
import { Spinner } from '../components/ui/Spinner';
import {
  DeveloperOverviewChart,
  MonthlyTrendChart,
  ProjectBugsChart,
  SeverityChart,
  StatusChart,
} from '../components/charts/AnalyticsCharts';

export function DashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard-analytics'],
    queryFn: analyticsApi.dashboard,
  });

  if (isLoading) return <Spinner label="Loading workspace metrics..." />;

  if (isError || !data) {
    return (
      <div className="card p-6 text-sm text-red-700">
        Unable to load dashboard metrics. Verify backend connectivity and try again.
      </div>
    );
  }

  const { summary, charts, recentActivities } = data;

  const kpis = [
    { label: 'Total Projects', value: summary.totalProjects, icon: FolderKanban, accent: 'text-slate-900' },
    { label: 'Reported Bugs', value: summary.totalBugs, icon: Bug, accent: 'text-slate-900' },
    { label: 'Open Bugs', value: summary.openBugs, icon: Clock, accent: 'text-blue-700' },
    { label: 'Critical Bugs', value: summary.criticalBugs, icon: AlertTriangle, accent: 'text-red-600' },
    { label: 'In Progress', value: summary.inProgressBugs, icon: Wrench, accent: 'text-amber-700' },
    { label: 'Fixed Bugs', value: summary.fixedBugs, icon: CheckCircle2, accent: 'text-emerald-700' },
    { label: 'Closed Bugs', value: summary.closedBugs, icon: CheckCircle2, accent: 'text-slate-600' },
    { label: 'Reopened Bugs', value: summary.reopenedBugs, icon: RotateCcw, accent: 'text-rose-700' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Workspace Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live issue telemetry, workflow throughput, and AI root cause investigations
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
          <Sparkles className="h-3.5 w-3.5 text-slate-800" />
          <span>
            <strong className="text-slate-900">{summary.completedAiCount}</strong> completed AI investigations
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="card-interactive p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
              <p className={`mt-2 text-2xl font-semibold tabular-nums ${kpi.accent}`}>{kpi.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SeverityChart data={charts.bySeverity} />
        <StatusChart data={charts.byStatus} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MonthlyTrendChart data={charts.monthlyTrend} />
        <ProjectBugsChart data={charts.byProject} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <DeveloperOverviewChart data={charts.developerOverview} />
        </div>

        <div className="card flex min-w-0 flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
              <p className="text-xs text-slate-500">Latest workflow and AI events</p>
            </div>
            <ActivityIcon className="h-4 w-4 text-slate-400" />
          </div>

          {recentActivities.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded border border-dashed border-slate-200 py-10 text-xs text-slate-400">
              No activity recorded yet
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto pr-1" style={{ maxHeight: '245px' }}>
              {recentActivities.map((act) => (
                <div key={act._id} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                  <p className="text-xs leading-snug text-slate-800">{act.description}</p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{act.actor?.name || 'System'}</span>
                    <div className="flex items-center gap-2">
                      {act.bug?._id && (
                        <Link
                          to={`/bugs/${act.bug._id}`}
                          className="font-mono font-medium text-slate-600 hover:text-slate-900"
                        >
                          {act.bug.bugId}
                        </Link>
                      )}
                      <span>{formatRelativeTime(act.createdAt)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
