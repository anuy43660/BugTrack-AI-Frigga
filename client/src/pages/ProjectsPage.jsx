import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  FolderKanban,
  Pencil,
  Plus,
  Users,
} from 'lucide-react';
import { projectsApi, usersApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';

export function ProjectsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [formState, setFormState] = useState({
    name: '',
    projectKey: '',
    description: '',
    members: [],
  });
  const [formError, setFormError] = useState('');

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list({ active: 'true' }),
    enabled: isAdmin,
  });

  const saveMutation = useMutation({
    mutationFn: (payload) =>
      editingProject
        ? projectsApi.update(editingProject._id, {
            name: payload.name,
            description: payload.description,
            members: payload.members,
          })
        : projectsApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      closeModal();
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (project) =>
      projectsApi.update(project._id, {
        status: project.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });

  const openCreateModal = () => {
    setEditingProject(null);
    setFormState({ name: '', projectKey: '', description: '', members: [] });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (project) => {
    setEditingProject(project);
    setFormState({
      name: project.name,
      projectKey: project.projectKey,
      description: project.description || '',
      members: (project.members || []).map((m) => m._id),
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingProject(null);
    setFormError('');
  };

  const toggleMember = (userId) => {
    setFormState((prev) => ({
      ...prev,
      members: prev.members.includes(userId)
        ? prev.members.filter((id) => id !== userId)
        : [...prev.members, userId],
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    saveMutation.mutate(formState);
  };

  if (isLoading) return <Spinner label="Loading projects..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track software repositories, team membership, and open issue volume
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            <span>New Project</span>
          </button>
        )}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects available"
          description={
            isAdmin
              ? 'Create your first project so testers and developers can begin tracking bugs.'
              : 'You have not been added to any project yet. Contact an administrator.'
          }
          action={
            isAdmin && (
              <button type="button" onClick={openCreateModal} className="btn-primary">
                Create Project
              </button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <div key={project._id} className="card-interactive flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                        {project.projectKey}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          project.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {project.status}
                      </span>
                    </div>
                    <Link
                      to={`/projects/${project._id}`}
                      className="mt-2 block truncate text-base font-semibold text-slate-900 hover:underline"
                    >
                      {project.name}
                    </Link>
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {project.description || 'No description provided.'}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-md border border-slate-100 bg-slate-50 p-2.5 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500">Total</p>
                    <p className="text-sm font-semibold text-slate-900">{project.stats?.totalBugs || 0}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Open</p>
                    <p className="text-sm font-semibold text-blue-700">{project.stats?.openBugs || 0}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Critical</p>
                    <p className="text-sm font-semibold text-red-600">{project.stats?.criticalBugs || 0}</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>{project.members?.length || 0} members</span>
                  <span>·</span>
                  <span>{formatDate(project.createdAt)}</span>
                </div>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/projects/${project._id}`}
                    className="rounded px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Open
                  </Link>
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="Edit project"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveMutation.mutate(project)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title={project.status === 'ACTIVE' ? 'Archive project' : 'Restore project'}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingProject ? `Edit ${editingProject.name}` : 'Create New Project'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Project Name</label>
            <input
              type="text"
              required
              placeholder="Checkout & Billing Web"
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              className="input-field"
            />
          </div>

          {!editingProject && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Project Key (unique uppercase identifier)
              </label>
              <input
                type="text"
                required
                placeholder="CHK"
                value={formState.projectKey}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, projectKey: e.target.value.toUpperCase() }))
                }
                className="input-field font-mono"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              placeholder="Scope, key services, and ownership..."
              value={formState.description}
              onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Project Members</label>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-md border border-slate-200 p-2.5">
              {users.map((member) => (
                <label
                  key={member._id}
                  className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formState.members.includes(member._id)}
                      onChange={() => toggleMember(member._id)}
                      className="rounded border-slate-300"
                    />
                    <span className="font-medium text-slate-800">{member.name}</span>
                    <span className="text-slate-400">{member.email}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{member.role}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={closeModal} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saveMutation.isPending} className="btn-primary">
              {saveMutation.isPending ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
