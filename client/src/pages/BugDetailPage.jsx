import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  GitBranch,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  Wrench,
} from 'lucide-react';
import { bugsApi, commentsApi, usersApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, formatRelativeTime } from '../utils/formatters';
import { PriorityBadge, RoleBadge, SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { ProtectedImage } from '../components/ui/ProtectedImage';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';
import { AIInvestigationPanel } from '../components/ai/AIInvestigationPanel';

export function BugDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [commentText, setCommentText] = useState('');
  const [actionError, setActionError] = useState('');
  const [previewImage, setPreviewImage] = useState(null);
  const [fixModalOpen, setFixModalOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenNote, setReopenNote] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    affectedModule: '',
    description: '',
    reproductionSteps: '',
    expectedResult: '',
    actualResult: '',
    consoleLogs: '',
    apiErrorDetails: '',
    resolutionNotes: '',
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['bug', id],
    queryFn: () => bugsApi.getById(id),
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['bug-comments', id],
    queryFn: () => commentsApi.list(id),
    enabled: Boolean(id),
  });

  const { data: developers = [] } = useQuery({
    queryKey: ['developers'],
    queryFn: () => usersApi.list({ role: 'DEVELOPER', active: 'true' }),
    enabled: user?.role === 'ADMIN',
  });

  const invalidateBug = () => {
    queryClient.invalidateQueries({ queryKey: ['bug', id] });
    queryClient.invalidateQueries({ queryKey: ['bugs'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
  };

  const statusMutation = useMutation({
    mutationFn: (payload) => bugsApi.updateStatus(id, payload),
    onSuccess: () => {
      setActionError('');
      setFixModalOpen(false);
      setReopenModalOpen(false);
      setResolutionNotes('');
      setReopenNote('');
      invalidateBug();
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: (developerId) => bugsApi.assign(id, developerId),
    onSuccess: () => {
      setActionError('');
      invalidateBug();
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const updateMetaMutation = useMutation({
    mutationFn: (payload) => bugsApi.update(id, payload),
    onSuccess: () => {
      setActionError('');
      setEditModalOpen(false);
      invalidateBug();
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const commentMutation = useMutation({
    mutationFn: (message) => commentsApi.create(id, message),
    onSuccess: () => {
      setCommentText('');
      queryClient.invalidateQueries({ queryKey: ['bug-comments', id] });
      invalidateBug();
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => bugsApi.remove(id),
    onSuccess: () => {
      setDeleteModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['bugs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      navigate('/bugs');
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  if (isLoading) return <Spinner label="Loading bug investigation..." />;
  if (isError || !data?.bug) {
    return (
      <div className="card p-6 text-sm text-red-700">
        Bug report not found or you are not authorized to view it.
      </div>
    );
  }

  const { bug, relatedBugs = [], activities = [] } = data;
  const isAdmin = user?.role === 'ADMIN';
  const isTester = user?.role === 'TESTER';
  const isReporter = bug.reportedBy?._id === user?._id;
  const isAssignedDev =
    user?.role === 'DEVELOPER' && bug.assignedTo?._id === user?._id;
  const canEditDetails = isAdmin || (isTester && isReporter);
  const canEditBug = canEditDetails || isAssignedDev;

  const openEditModal = () => {
    setEditForm({
      title: bug.title || '',
      affectedModule: bug.affectedModule || '',
      description: bug.description || '',
      reproductionSteps: bug.reproductionSteps || '',
      expectedResult: bug.expectedResult || '',
      actualResult: bug.actualResult || '',
      consoleLogs: bug.consoleLogs || '',
      apiErrorDetails: bug.apiErrorDetails || '',
      resolutionNotes: bug.resolutionNotes || '',
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (isAssignedDev && !canEditDetails) {
      updateMetaMutation.mutate({ resolutionNotes: editForm.resolutionNotes });
      return;
    }
    updateMetaMutation.mutate({
      title: editForm.title,
      affectedModule: editForm.affectedModule,
      description: editForm.description,
      reproductionSteps: editForm.reproductionSteps,
      expectedResult: editForm.expectedResult,
      actualResult: editForm.actualResult,
      consoleLogs: editForm.consoleLogs,
      apiErrorDetails: editForm.apiErrorDetails,
      ...(isAdmin ? { resolutionNotes: editForm.resolutionNotes } : {}),
    });
  };

  const canStartProgress =
    (isAssignedDev || isAdmin) &&
    (bug.status === 'Assigned' || bug.status === 'Reopened' || (isAdmin && bug.status === 'New'));
  const canMarkFixed = (isAssignedDev || isAdmin) && bug.status === 'In Progress';
  const canVerifyOrReopen = (isTester || isAdmin) && bug.status === 'Fixed';
  const canReopenClosed = (isTester || isAdmin) && bug.status === 'Closed';

  const handleCommentSubmit = (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    commentMutation.mutate(commentText.trim());
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/bugs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Bugs</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white dark:border dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              {bug.bugId}
            </span>
            <StatusBadge status={bug.status} />
            <SeverityBadge severity={bug.severity} />
            <PriorityBadge priority={bug.priority} />
          </div>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">{bug.title}</h1>
        </div>

        <div className="flex items-center gap-2">
          {canEditBug && (
            <button
              type="button"
              onClick={openEditModal}
              className="btn-secondary text-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{canEditDetails ? 'Edit Bug' : 'Edit Notes'}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="btn-secondary text-xs text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <AIInvestigationPanel
            bugId={bug._id}
            relatedBugs={relatedBugs}
            onAnalysisUpdated={invalidateBug}
          />

          <div className="card space-y-5 p-6">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {bug.description}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Steps to Reproduce
              </h2>
              <pre className="mt-2 whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3.5 font-sans text-sm text-slate-800">
                {bug.reproductionSteps}
              </pre>
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Expected Behaviour
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800">
                  {bug.expectedResult}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Actual Behaviour
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800">
                  {bug.actualResult}
                </p>
              </div>
            </div>

            {(bug.consoleLogs || bug.apiErrorDetails) && (
              <div className="space-y-4 border-t border-slate-100 pt-5">
                {bug.consoleLogs && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Browser Console Logs
                    </h3>
                    <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 p-3.5 font-mono text-xs text-slate-100">
                      {bug.consoleLogs}
                    </pre>
                  </div>
                )}

                {bug.apiErrorDetails && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      API Error Details
                    </h3>
                    <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 p-3.5 font-mono text-xs text-slate-100">
                      {bug.apiErrorDetails}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {bug.screenshots?.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Attached Screenshots ({bug.screenshots.length})
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {bug.screenshots.map((shot) => (
                    <ProtectedImage
                      key={shot._id}
                      bugId={bug._id}
                      screenshot={shot}
                      onPreview={setPreviewImage}
                    />
                  ))}
                </div>
              </div>
            )}

            {bug.resolutionNotes && (
              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Developer Resolution Notes
                </h3>
                <p className="mt-2 whitespace-pre-wrap rounded-md border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-slate-800">
                  {bug.resolutionNotes}
                </p>
              </div>
            )}
          </div>

          <div className="card p-6">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Investigation Discussion ({comments.length})
              </h2>
            </div>

            <div className="space-y-3">
              {comments.length === 0 ? (
                <p className="rounded border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                  No comments yet. Share reproduction notes, hypotheses, or verification updates.
                </p>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment._id}
                    className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {comment.author?.name || 'Team Member'}
                        </span>
                        <RoleBadge role={comment.author?.role} />
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                      {comment.message}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleCommentSubmit} className="mt-4 space-y-2">
              <textarea
                rows={3}
                placeholder="Add an investigation note or verification update..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                className="input-field"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={commentMutation.isPending || !commentText.trim()}
                  className="btn-primary text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{commentMutation.isPending ? 'Posting...' : 'Post Comment'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="card p-6">
            <div className="mb-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">Activity & Status History</h2>
            </div>

            {activities.length === 0 ? (
              <p className="text-xs text-slate-400">No activity recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {activities.map((act) => (
                  <div
                    key={act._id}
                    className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2.5 text-xs last:border-0 last:pb-0"
                  >
                    <p className="text-slate-700">{act.description}</p>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <div className="card space-y-3 p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Workflow Actions
            </h2>

            <div className="flex flex-col gap-2">
              {canStartProgress && (
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate({ status: 'In Progress' })}
                  className="btn-primary w-full justify-center text-xs"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Start Investigation (In Progress)</span>
                </button>
              )}

              {canMarkFixed && (
                <button
                  type="button"
                  onClick={() => {
                    setResolutionNotes(bug.resolutionNotes || '');
                    setFixModalOpen(true);
                  }}
                  className="btn-primary w-full justify-center bg-emerald-700 text-xs hover:bg-emerald-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Mark as Fixed</span>
                </button>
              )}

              {canVerifyOrReopen && (
                <>
                  <button
                    type="button"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({ status: 'Closed', note: 'Fix verified by QA' })
                    }
                    className="btn-primary w-full justify-center bg-emerald-700 text-xs hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Verify Fix & Close Bug</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReopenModalOpen(true)}
                    className="btn-secondary w-full justify-center text-xs text-rose-700 hover:bg-rose-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reopen Bug</span>
                  </button>
                </>
              )}

              {canReopenClosed && (
                <button
                  type="button"
                  onClick={() => setReopenModalOpen(true)}
                  className="btn-secondary w-full justify-center text-xs text-rose-700 hover:bg-rose-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reopen Closed Bug</span>
                </button>
              )}

              {!canStartProgress && !canMarkFixed && !canVerifyOrReopen && !canReopenClosed && (
                <p className="rounded bg-slate-50 p-2.5 text-xs text-slate-500">
                  No status transition actions available for your role in the current{' '}
                  <strong>{bug.status}</strong> state.
                </p>
              )}
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Issue Details
            </h2>

            {isAdmin && (
              <div className="space-y-3 border-b border-slate-100 pb-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Assign Developer
                  </label>
                  <select
                    value={bug.assignedTo?._id || ''}
                    onChange={(e) => {
                      if (e.target.value) assignMutation.mutate(e.target.value);
                    }}
                    disabled={assignMutation.isPending}
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {developers.map((dev) => (
                      <option key={dev._id} value={dev._id}>
                        {dev.name} ({dev.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Severity
                    </label>
                    <select
                      value={bug.severity}
                      onChange={(e) => updateMetaMutation.mutate({ severity: e.target.value })}
                      className="input-field py-1.5 text-xs"
                    >
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Priority
                    </label>
                    <select
                      value={bug.priority}
                      onChange={(e) => updateMetaMutation.mutate({ priority: e.target.value })}
                      className="input-field py-1.5 text-xs"
                    >
                      <option value="P0">P0</option>
                      <option value="P1">P1</option>
                      <option value="P2">P2</option>
                      <option value="P3">P3</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Project</dt>
                <dd className="font-medium text-slate-900">
                  <Link to={`/projects/${bug.project?._id}`} className="hover:underline">
                    {bug.project?.name} ({bug.project?.projectKey})
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Module</dt>
                <dd className="font-medium text-slate-900">{bug.affectedModule}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Reporter</dt>
                <dd className="font-medium text-slate-900">{bug.reportedBy?.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Assigned To</dt>
                <dd className="font-medium text-slate-900">
                  {bug.assignedTo?.name || 'Unassigned'}
                </dd>
              </div>
              {bug.verifiedBy && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Verified By</dt>
                  <dd className="font-medium text-emerald-700">{bug.verifiedBy.name}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Environment</dt>
                <dd className="text-slate-800">{bug.environment || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Browser</dt>
                <dd className="text-slate-800">{bug.browser || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">OS</dt>
                <dd className="text-slate-800">{bug.operatingSystem || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-slate-100 pt-2">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-slate-700">{formatDateTime(bug.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Updated</dt>
                <dd className="text-slate-700">{formatDateTime(bug.updatedAt)}</dd>
              </div>
            </dl>
          </div>

          <div className="card space-y-3 p-5">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-slate-500" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Potentially Related Bugs ({relatedBugs.length})
              </h2>
            </div>

            {relatedBugs.length === 0 ? (
              <p className="text-xs text-slate-400">No similar reports detected in accessible projects.</p>
            ) : (
              <div className="space-y-2">
                {relatedBugs.map((rel) => (
                  <Link
                    key={rel._id}
                    to={`/bugs/${rel._id}`}
                    className="block rounded-md border border-slate-200 bg-slate-50/70 p-2.5 hover:bg-slate-100"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {rel.bugId}
                      </span>
                      <StatusBadge status={rel.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-800">
                      {rel.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {Math.round((rel.similarityScore || 0) * 100)}% match ·{' '}
                      {(rel.matchReasons || []).join(', ')}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={canEditDetails ? `Edit ${bug.bugId}` : `Update Resolution Notes (${bug.bugId})`}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {canEditDetails && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Title</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={editForm.title}
                    onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Affected Module
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={editForm.affectedModule}
                    onChange={(e) => setEditForm((f) => ({ ...f, affectedModule: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Steps to Reproduce
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={editForm.reproductionSteps}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, reproductionSteps: e.target.value }))
                  }
                  className="input-field"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Expected Result
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editForm.expectedResult}
                    onChange={(e) => setEditForm((f) => ({ ...f, expectedResult: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Actual Result
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editForm.actualResult}
                    onChange={(e) => setEditForm((f) => ({ ...f, actualResult: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Console Logs
                </label>
                <textarea
                  rows={2}
                  value={editForm.consoleLogs}
                  onChange={(e) => setEditForm((f) => ({ ...f, consoleLogs: e.target.value }))}
                  className="input-field font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  API Error Details
                </label>
                <textarea
                  rows={2}
                  value={editForm.apiErrorDetails}
                  onChange={(e) => setEditForm((f) => ({ ...f, apiErrorDetails: e.target.value }))}
                  className="input-field font-mono text-xs"
                />
              </div>
            </>
          )}

          {(isAssignedDev || isAdmin) && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Resolution Notes
              </label>
              <textarea
                rows={3}
                value={editForm.resolutionNotes}
                onChange={(e) => setEditForm((f) => ({ ...f, resolutionNotes: e.target.value }))}
                className="input-field"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMetaMutation.isPending}
              className="btn-primary"
            >
              {updateMetaMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={fixModalOpen}
        onClose={() => setFixModalOpen(false)}
        title={`Mark ${bug.bugId} as Fixed`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Summarize the root cause found and the code or configuration change implemented so QA can verify the fix.
          </p>
          <textarea
            rows={4}
            placeholder="Describe what caused the issue and how it was fixed..."
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFixModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({ status: 'Fixed', resolutionNotes: resolutionNotes.trim() })
              }
              className="btn-primary bg-emerald-700 hover:bg-emerald-800"
            >
              {statusMutation.isPending ? 'Updating...' : 'Confirm Fixed'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={reopenModalOpen}
        onClose={() => setReopenModalOpen(false)}
        title={`Reopen ${bug.bugId}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Explain why verification failed or what still reproduces in testing.
          </p>
          <textarea
            rows={3}
            placeholder="Verification findings..."
            value={reopenNote}
            onChange={(e) => setReopenNote(e.target.value)}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReopenModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({ status: 'Reopened', note: reopenNote.trim() })
              }
              className="btn-danger"
            >
              {statusMutation.isPending ? 'Reopening...' : 'Reopen Bug'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title={`Delete ${bug.bugId}`}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600">
          This will permanently delete <strong>{bug.bugId}</strong> along with its screenshots,
          comments, and AI investigation records. This action cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteModalOpen(false)}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
            className="btn-danger"
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title={previewImage?.name || 'Screenshot Preview'}
        maxWidth="max-w-4xl"
      >
        {previewImage && (
          <img
            src={previewImage.url}
            alt={previewImage.name}
            className="mx-auto max-h-[70vh] rounded border border-slate-200 object-contain"
          />
        )}
      </Modal>
    </div>
  );
}
