import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, UserPlus, XCircle } from 'lucide-react';
import { usersApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';
import { RoleBadge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';

const APPROVAL_BADGE = {
  APPROVED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  PENDING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  REJECTED: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
};

export function TeamPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    password: '',
    role: 'DEVELOPER',
  });
  const [error, setError] = useState('');

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users-all'],
    queryFn: () => usersApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => usersApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-all'] });
      setModalOpen(false);
      setFormState({ name: '', email: '', password: '', role: 'DEVELOPER' });
      setError('');
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => usersApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-all'] });
      queryClient.invalidateQueries({ queryKey: ['pending-users-count'] });
    },
  });

  if (currentUser?.role !== 'ADMIN') {
    return (
      <div className="card p-6 text-sm text-slate-600">
        Only administrators can manage team members and registration approvals.
      </div>
    );
  }

  if (isLoading) return <Spinner label="Loading team directory..." />;

  const pendingUsers = users.filter((u) => u.approvalStatus === 'PENDING');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Team Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Verify new user registrations, assign roles, and manage workspace access
          </p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
          <UserPlus className="h-4 w-4" />
          <span>Add Member</span>
        </button>
      </div>

      <div
        className={`card overflow-hidden ${
          pendingUsers.length > 0 ? 'border-amber-300 dark:border-amber-800' : ''
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${
            pendingUsers.length > 0
              ? 'border-amber-200 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/30'
              : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <Clock
              className={`h-4 w-4 ${
                pendingUsers.length > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-400'
              }`}
            />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Registration Requests ({pendingUsers.length})
            </h2>
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            Only approved users can log in
          </span>
        </div>

        {pendingUsers.length === 0 ? (
          <div className="px-5 py-5 text-xs text-slate-500 dark:text-slate-400">
            No pending registration requests right now. New sign-ups will appear here for approval.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingUsers.map((applicant) => (
              <div
                key={applicant._id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {applicant.name}
                    </p>
                    <RoleBadge role={applicant.role} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {applicant.email} · Requested {formatDate(applicant.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: applicant._id,
                        payload: { approvalStatus: 'APPROVED' },
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: applicant._id,
                        payload: { approvalStatus: 'REJECTED' },
                      })
                    }
                    className="btn-secondary py-1.5 text-xs text-red-600 hover:bg-red-50 dark:text-red-400"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Verification</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((member) => {
                const isSelf = member._id === currentUser._id;
                const approval = member.approvalStatus || 'APPROVED';
                return (
                  <tr key={member._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{member.name}</p>
                      <p className="text-xs text-slate-500">{member.email}</p>
                    </td>
                    <td className="px-5 py-3">
                      {isSelf ? (
                        <RoleBadge role={member.role} />
                      ) : (
                        <select
                          value={member.role}
                          onChange={(e) =>
                            updateMutation.mutate({
                              id: member._id,
                              payload: { role: e.target.value },
                            })
                          }
                          className="input-field w-36 py-1 text-xs"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="DEVELOPER">DEVELOPER</option>
                          <option value="TESTER">TESTER</option>
                        </select>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          APPROVAL_BADGE[approval] || APPROVAL_BADGE.APPROVED
                        }`}
                      >
                        {approval}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          member.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {member.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {formatDate(member.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!isSelf && (
                        <div className="inline-flex items-center gap-1.5">
                          {approval !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateMutation.mutate({
                                  id: member._id,
                                  payload: { approvalStatus: 'APPROVED' },
                                })
                              }
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                          )}
                          {approval === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateMutation.mutate({
                                  id: member._id,
                                  payload: { approvalStatus: 'REJECTED' },
                                })
                              }
                              className="btn-secondary py-1 text-xs text-red-600"
                            >
                              Reject
                            </button>
                          )}
                          {approval === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateMutation.mutate({
                                  id: member._id,
                                  payload: { isActive: !member.isActive },
                                })
                              }
                              className="btn-secondary py-1 text-xs"
                            >
                              {member.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Team Member">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            createMutation.mutate(formState);
          }}
          className="space-y-4"
        >
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input
              type="email"
              required
              value={formState.email}
              onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Temporary Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={formState.password}
              onChange={(e) => setFormState((s) => ({ ...s, password: e.target.value }))}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Role</label>
            <select
              value={formState.role}
              onChange={(e) => setFormState((s) => ({ ...s, role: e.target.value }))}
              className="input-field"
            >
              <option value="DEVELOPER">DEVELOPER</option>
              <option value="TESTER">TESTER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={createMutation.isPending} className="btn-primary">
              {createMutation.isPending ? 'Creating...' : 'Create Member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
