import {
  PRIORITY_STYLES,
  ROLE_STYLES,
  SEVERITY_STYLES,
  STATUS_STYLES,
} from '../../utils/formatters';

export function SeverityBadge({ severity }) {
  const cls = SEVERITY_STYLES[severity] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {severity}
    </span>
  );
}

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const cls = PRIORITY_STYLES[priority] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-xs font-medium ${cls}`}>
      {priority}
    </span>
  );
}

export function RoleBadge({ role }) {
  const cls = ROLE_STYLES[role] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${cls}`}>
      {role}
    </span>
  );
}
