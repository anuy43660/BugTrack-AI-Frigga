import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bug, ChevronLeft, ChevronRight, Plus, Search, Sparkles } from 'lucide-react';
import { bugsApi, projectsApi, usersApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';

const STATUSES = ['New', 'Assigned', 'In Progress', 'Fixed', 'Closed', 'Reopened'];
const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];

export function BugsListPage({ mineOnly = false }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    severity: '',
    project: '',
    assignedTo: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 10,
  });

  const queryParams = {
    ...filters,
    ...(mineOnly ? { mine: 'true' } : {}),
  };

  Object.keys(queryParams).forEach((key) => {
    if (queryParams[key] === '') delete queryParams[key];
  });

  const { data, isLoading } = useQuery({
    queryKey: ['bugs', queryParams],
    queryFn: () => bugsApi.list(queryParams),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const { data: developers = [] } = useQuery({
    queryKey: ['developers'],
    queryFn: () => usersApi.list({ role: 'DEVELOPER', active: 'true' }),
  });

  const updateFilter = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value, page: 1 }));
  };

  const bugs = data?.bugs || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const canReport = user?.role === 'TESTER' || user?.role === 'ADMIN';

  const heading = mineOnly
    ? user?.role === 'TESTER'
      ? 'My Reported Bugs'
      : 'My Assigned Bugs'
    : 'All Bug Reports';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{heading}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {pagination.total} tracked {pagination.total === 1 ? 'issue' : 'issues'} across accessible projects
          </p>
        </div>
        {canReport && (
          <Link to="/bugs/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>Report Bug</span>
          </Link>
        )}
      </div>

      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search ID, title, module..."
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="input-field pl-9"
            />
          </div>

          <select
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            className="input-field"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.severity}
            onChange={(e) => updateFilter('severity', e.target.value)}
            className="input-field"
          >
            <option value="">All Severities</option>
            {SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>

          <select
            value={filters.project}
            onChange={(e) => updateFilter('project', e.target.value)}
            className="input-field"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.projectKey} — {p.name}
              </option>
            ))}
          </select>

          {!mineOnly ? (
            <select
              value={filters.assignedTo}
              onChange={(e) => updateFilter('assignedTo', e.target.value)}
              className="input-field"
            >
              <option value="">Any Developer</option>
              <option value="unassigned">Unassigned</option>
              {developers.map((dev) => (
                <option key={dev._id} value={dev._id}>
                  {dev.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(e) => {
                const [sortBy, sortOrder] = e.target.value.split(':');
                setFilters((prev) => ({ ...prev, sortBy, sortOrder, page: 1 }));
              }}
              className="input-field"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="updatedAt:desc">Recently Updated</option>
            </select>
          )}
        </div>
      </div>

      {isLoading ? (
        <Spinner label="Loading bug reports..." />
      ) : bugs.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No matching bug reports"
          description="Try clearing active filters or report a new issue."
          action={
            canReport && (
              <Link to="/bugs/new" className="btn-primary">
                Report Bug
              </Link>
            )
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Severity / Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned To</th>
                  <th className="px-4 py-3">AI</th>
                  <th className="px-4 py-3">Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bugs.map((bug) => (
                  <tr key={bug._id} className="hover:bg-slate-50">
                    <td className="max-w-md px-4 py-3">
                      <Link to={`/bugs/${bug._id}`} className="block">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold text-slate-500">
                            {bug.bugId}
                          </span>
                          <span className="truncate font-medium text-slate-900 hover:underline">
                            {bug.title}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          Module: {bug.affectedModule}
                        </p>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                        {bug.project?.projectKey || '—'}
                      </span>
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
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {bug.assignedTo?.name || <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3">
                      {bug.aiAnalysisCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-blue-600">
                          <Sparkles className="h-3 w-3" />
                          <span>{bug.aiAnalysisCount}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(bug.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: p.page - 1 }))}
                  className="btn-secondary py-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}
                  className="btn-secondary py-1 text-xs"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
