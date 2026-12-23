import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../api/endpoints';
import { Spinner } from '../components/ui/Spinner';
import {
  DeveloperOverviewChart,
  MonthlyTrendChart,
  ProjectBugsChart,
  SeverityChart,
  StatusChart,
} from '../components/charts/AnalyticsCharts';

export function AnalyticsPage() {
  const { data: bugCharts, isLoading: loadingBugs } = useQuery({
    queryKey: ['analytics-bugs'],
    queryFn: analyticsApi.bugs,
  });

  const { data: developers = [], isLoading: loadingDevs } = useQuery({
    queryKey: ['analytics-developers'],
    queryFn: analyticsApi.developers,
  });

  if (loadingBugs || loadingDevs) return <Spinner label="Aggregating MongoDB analytics..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Engineering Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time defect distributions, resolution throughput, and team workload metrics
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SeverityChart data={bugCharts?.bySeverity} />
        <StatusChart data={bugCharts?.byStatus} />
        <MonthlyTrendChart data={bugCharts?.monthlyTrend} />
        <ProjectBugsChart data={bugCharts?.byProject} />
      </div>

      <DeveloperOverviewChart data={developers} />

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Developer Resolution Breakdown</h2>
        </div>
        {developers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No bugs have been assigned to developers yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Developer</th>
                  <th className="px-5 py-3">Total Assigned</th>
                  <th className="px-5 py-3">In Progress</th>
                  <th className="px-5 py-3">Fixed</th>
                  <th className="px-5 py-3">Closed</th>
                  <th className="px-5 py-3">Reopened</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {developers.map((dev) => (
                  <tr key={dev.developerId} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{dev.name}</p>
                      {dev.email && <p className="text-xs text-slate-500">{dev.email}</p>}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{dev.assigned}</td>
                    <td className="px-5 py-3 font-mono text-xs text-amber-700">{dev.inProgress}</td>
                    <td className="px-5 py-3 font-mono text-xs text-emerald-700">{dev.fixed}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{dev.closed}</td>
                    <td className="px-5 py-3 font-mono text-xs text-rose-700">{dev.reopened}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
