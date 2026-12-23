import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bug, Plus, Users } from 'lucide-react';
import { projectsApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';
import { PriorityBadge, RoleBadge, SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';

export function ProjectDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.getById(id),
  });

  if (isLoading) return <Spinner label="Loading project details..." />;
  if (isError || !data) {
    return (
      <div className="card p-6 text-sm text-red-700">
        Project not found or you do not have access to view it.
      </div>
    );
  }

  const { project, bugs } = data;
  const canReport = (user?.role === 'TESTER' || user?.role === 'ADMIN') && project.status === 'ACTIVE';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Projects</span>
          </Link>
          <div className="mt-2 flex items-center gap-2.5">
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white dark:border dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              {project.projectKey}
            </span>
            <h1 className="text-xl font-semibold text-slate-900">{project.name}</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {project.description || 'No project description provided.'}
          </p>
        </div>

        {canReport && (
          <Link to={`/bugs/new?project=${project._id}`} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Report Bug in {project.projectKey}</span>
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Project Bug Reports ({bugs.length})
            </h2>
          </div>

          {bugs.length === 0 ? (
            <EmptyState
              icon={Bug}
              title="No bugs reported in this project"
              description="Reported defects for this project will appear here."
            />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Bug</th>
                      <th className="px-4 py-3">Severity</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Assigned To</th>
                      <th className="px-4 py-3">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bugs.map((bug) => (
                      <tr key={bug._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <Link to={`/bugs/${bug._id}`} className="block">
                            <span className="font-mono text-xs font-semibold text-slate-500">
                              {bug.bugId}
                            </span>
                            <p className="font-medium text-slate-900 hover:underline">{bug.title}</p>
                            <p className="text-xs text-slate-500">{bug.affectedModule}</p>
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <SeverityBadge severity={bug.severity} />
                            <PriorityBadge priority={bug.priority} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={bug.status} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {bug.assignedTo?.name || <span className="text-slate-400">Unassigned</span>}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{formatDate(bug.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="card h-fit p-5">
          <div className="mb-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Team Members ({project.members?.length || 0})
            </h2>
          </div>
          <div className="space-y-2.5">
            {(project.members || []).map((member) => (
              <div
                key={member._id}
                className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-900">{member.name}</p>
                  {member.email && (
                    <p className="truncate text-[11px] text-slate-500">{member.email}</p>
                  )}
                </div>
                <RoleBadge role={member.role} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
