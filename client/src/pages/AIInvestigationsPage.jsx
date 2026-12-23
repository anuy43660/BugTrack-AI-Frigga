import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { aiApi } from '../api/endpoints';
import { formatDateTime } from '../utils/formatters';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';

export function AIInvestigationsPage() {
  const { data: analyses = [], isLoading } = useQuery({
    queryKey: ['recent-analyses'],
    queryFn: aiApi.listRecent,
  });

  if (isLoading) return <Spinner label="Loading AI investigations..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">AI Investigations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Historical NVIDIA Nemotron 3.5 Super VL analyses across your accessible bug reports
        </p>
      </div>

      {analyses.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No AI investigations yet"
          description="Open any bug report and click Run AI Analysis to generate structured root cause hypotheses."
          action={
            <Link to="/bugs" className="btn-primary">
              Browse Bugs
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {analyses.map((item) => (
            <div key={item._id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.analysisStatus === 'COMPLETED' ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                        <AlertCircle className="h-3 w-3" />
                        {item.analysisStatus}
                      </span>
                    )}

                    {item.bug && (
                      <Link
                        to={`/bugs/${item.bug._id}`}
                        className="font-mono text-xs font-semibold text-slate-900 hover:underline"
                      >
                        {item.bug.bugId}
                      </Link>
                    )}

                    {item.bug?.status && <StatusBadge status={item.bug.status} />}
                    {item.analysis?.severity && <SeverityBadge severity={item.analysis.severity} />}
                    {item.analysis?.priority && <PriorityBadge priority={item.analysis.priority} />}
                  </div>

                  {item.bug && (
                    <Link
                      to={`/bugs/${item.bug._id}`}
                      className="mt-1.5 block text-sm font-semibold text-slate-900 hover:underline"
                    >
                      {item.bug.title}
                    </Link>
                  )}

                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.analysisStatus === 'COMPLETED'
                      ? item.analysis?.summary
                      : item.errorMessage || 'Analysis did not complete.'}
                  </p>
                </div>

                <div className="text-right text-[11px] text-slate-500">
                  <p>{formatDateTime(item.createdAt)}</p>
                  <p className="mt-0.5">by {item.requestedBy?.name || 'User'}</p>
                  {item.bug && (
                    <Link
                      to={`/bugs/${item.bug._id}`}
                      className="mt-2 inline-block font-medium text-slate-900 underline"
                    >
                      Open Bug Report
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
