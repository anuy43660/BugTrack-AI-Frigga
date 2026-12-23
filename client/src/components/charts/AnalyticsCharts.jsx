import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';

const SEVERITY_COLORS = {
  Critical: '#dc2626',
  High: '#ea580c',
  Medium: '#d97706',
  Low: '#64748b',
};

const STATUS_COLORS = {
  New: '#2563eb',
  Assigned: '#4f46e5',
  'In Progress': '#d97706',
  Fixed: '#059669',
  Closed: '#64748b',
  Reopened: '#e11d48',
};

function useChartColors() {
  const { isDark } = useTheme();
  return {
    grid: isDark ? '#1e293b' : '#e2e8f0',
    tick: isDark ? '#94a3b8' : '#475569',
    primaryBar: isDark ? '#e2e8f0' : '#334155',
    primaryLine: isDark ? '#f8fafc' : '#0f172a',
    tooltipStyle: {
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
      borderColor: isDark ? '#334155' : '#e2e8f0',
      color: isDark ? '#f1f5f9' : '#0f172a',
      borderRadius: '8px',
      fontSize: '12px',
    },
  };
}

function ChartCard({ title, subtitle, children, isEmpty }) {
  return (
    <div className="card p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="flex h-56 items-center justify-center rounded border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700">
          No data recorded yet
        </div>
      ) : (
        <div className="h-60 w-full">{children}</div>
      )}
    </div>
  );
}

export function SeverityChart({ data = [] }) {
  const colors = useChartColors();
  const total = data.reduce((sum, item) => sum + item.count, 0);
  return (
    <ChartCard title="Bugs by Severity" subtitle="Distribution across impact levels" isEmpty={total === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={colors.tooltipStyle} />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name] || colors.primaryBar} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function StatusChart({ data = [] }) {
  const colors = useChartColors();
  const nonZero = data.filter((d) => d.count > 0);
  return (
    <ChartCard title="Bugs by Status" subtitle="Current workflow distribution" isEmpty={nonZero.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={nonZero}
            dataKey="count"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={52}
            outerRadius={82}
            paddingAngle={2}
          >
            {nonZero.map((entry) => (
              <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#475569'} />
            ))}
          </Pie>
          <Tooltip contentStyle={colors.tooltipStyle} />
          <Legend iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function MonthlyTrendChart({ data = [] }) {
  const colors = useChartColors();
  return (
    <ChartCard
      title="Monthly Bug Reporting Trend"
      subtitle="Reported vs resolved volume over time"
      isEmpty={data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={colors.tooltipStyle} />
          <Legend iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
          <Line type="monotone" dataKey="reported" name="Reported" stroke={colors.primaryLine} strokeWidth={2} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function ProjectBugsChart({ data = [] }) {
  const colors = useChartColors();
  return (
    <ChartCard title="Bugs by Project" subtitle="Issue volume per tracked repository" isEmpty={data.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="projectKey" tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} width={54} />
          <Tooltip
            contentStyle={colors.tooltipStyle}
            formatter={(val) => [val, 'Bugs']}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
          />
          <Bar dataKey="count" fill={colors.primaryBar} radius={[0, 4, 4, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function DeveloperOverviewChart({ data = [] }) {
  const colors = useChartColors();
  return (
    <ChartCard
      title="Developer Resolution Overview"
      subtitle="Assigned, active, and resolved issues per engineer"
      isEmpty={data.length === 0}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: colors.tick }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={colors.tooltipStyle} />
          <Legend iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
          <Bar dataKey="assigned" name="Total Assigned" fill="#94a3b8" radius={[3, 3, 0, 0]} maxBarSize={26} />
          <Bar dataKey="inProgress" name="In Progress" fill="#d97706" radius={[3, 3, 0, 0]} maxBarSize={26} />
          <Bar dataKey="resolved" name="Fixed / Closed" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
