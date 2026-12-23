import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { aiApi } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import { formatDateTime } from '../../utils/formatters';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../ui/Badge';

export function AIInvestigationPanel({ bugId, relatedBugs = [], onAnalysisUpdated }) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [runError, setRunError] = useState('');

  const { data: analyses = [], isLoading: loadingHistory } = useQuery({
    queryKey: ['bug-analyses', bugId],
    queryFn: () => aiApi.listBugAnalyses(bugId),
    enabled: Boolean(bugId),
  });

  const completedAnalyses = analyses.filter((item) => item.analysisStatus === 'COMPLETED' && item.analysis);
  const latestCompleted = completedAnalyses[0] || null;
  const activeRecord =
    completedAnalyses.find((item) => item._id === selectedAnalysisId) || latestCompleted;
  const latestFailed = !latestCompleted ? analyses.find((a) => a.analysisStatus === 'FAILED') : null;

  const analyzeMutation = useMutation({
    mutationFn: () => aiApi.analyzeBug(bugId),
    onMutate: () => {
      setRunError('');
      setExpanded(true);
    },
    onSuccess: (data) => {
      setSelectedAnalysisId(data.analysis._id);
      queryClient.invalidateQueries({ queryKey: ['bug-analyses', bugId] });
      queryClient.invalidateQueries({ queryKey: ['bug', bugId] });
      if (onAnalysisUpdated) onAnalysisUpdated();
    },
    onError: (err) => {
      setRunError(getErrorMessage(err, 'AI analysis could not be completed.'));
      queryClient.invalidateQueries({ queryKey: ['bug-analyses', bugId] });
    },
  });

  const handleCopyFindings = async () => {
    if (!activeRecord?.analysis) return;
    const a = activeRecord.analysis;
    const text = [
      `AI Investigation Summary: ${a.summary}`,
      `Category: ${a.category} | Suggested Severity: ${a.severity} | Priority: ${a.priority} | Confidence: ${Math.round(a.confidence * 100)}%`,
      '',
      'Observed Evidence:',
      ...(a.observations || []).map((o) => `- ${o.finding} (Evidence: ${o.evidence})`),
      '',
      'Possible Root Causes:',
      ...(a.possibleRootCauses || []).map((c) => `- ${c.cause} (${Math.round(c.confidence * 100)}%): ${c.reason}`),
      '',
      'Debugging Steps:',
      ...(a.debuggingSteps || []).map((s, idx) => `${idx + 1}. ${s}`),
      '',
      'Suggested Fixes (Unverified Recommendations):',
      ...(a.suggestedFixes || []).map((f) => `- ${f}`),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in non-HTTPS context
    }
  };

  const analysis = activeRecord?.analysis || null;

  return (
    <section className="rounded-lg border border-slate-300 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-900 text-white dark:border-blue-500/40 dark:bg-blue-600">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">AI Investigation</h2>
              {completedAnalyses.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {completedAnalyses.length} {completedAnalyses.length === 1 ? 'report' : 'reports'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {analyzeMutation.isPending
                ? 'Analyzing report evidence, logs, and screenshots via NVIDIA Nemotron...'
                : activeRecord
                  ? `Analysis available · Generated ${formatDateTime(activeRecord.createdAt)}`
                  : 'No AI investigation generated yet'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeRecord && (
            <button
              type="button"
              onClick={() => analyzeMutation.mutate()}
              disabled={analyzeMutation.isPending}
              className="btn-primary py-1.5 text-xs"
            >
              {analyzeMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Run AI Analysis</span>
            </button>
          )}

          {activeRecord && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="btn-secondary py-1.5 text-xs"
            >
              <span>{expanded ? 'Hide Investigation' : 'View Investigation'}</span>
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {runError && (
        <div className="mx-5 mb-4 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1">
            <p className="font-medium">AI analysis could not be completed</p>
            <p className="mt-0.5 text-red-700">{runError}</p>
            <button
              type="button"
              onClick={() => analyzeMutation.mutate()}
              disabled={analyzeMutation.isPending}
              className="mt-2 inline-flex items-center gap-1 font-medium text-red-800 underline hover:text-red-900"
            >
              Retry analysis
            </button>
          </div>
        </div>
      )}

      {!runError && !activeRecord && latestFailed && !analyzeMutation.isPending && (
        <div className="mx-5 mb-4 flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-medium">Last analysis attempt failed ({formatDateTime(latestFailed.createdAt)})</p>
            <p className="mt-0.5 text-amber-800">{latestFailed.errorMessage}</p>
          </div>
        </div>
      )}

      {analyzeMutation.isPending && (
        <div className="border-t border-slate-200 px-5 py-8 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-700" />
          <p className="mt-2 text-sm font-medium text-slate-900">Running AI Root Cause Investigation</p>
          <p className="mt-1 text-xs text-slate-500">
            Evaluating reproduction steps, console logs, API details, screenshots, and related issues.
          </p>
        </div>
      )}

      {expanded && analysis && !analyzeMutation.isPending && (
        <div className="border-t border-slate-200 px-5 py-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <ShieldAlert className="h-4 w-4 shrink-0 text-slate-500" />
              <span>
                AI findings are <strong>recommendations requiring human engineering verification</strong>, not confirmed root causes.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => analyzeMutation.mutate()}
                disabled={analyzeMutation.isPending}
                className="btn-secondary py-1 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Re-analyze</span>
              </button>
              <button
                type="button"
                onClick={handleCopyFindings}
                className="btn-secondary py-1 text-xs"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Findings'}</span>
              </button>
              {completedAnalyses.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="btn-secondary py-1 text-xs"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>View Previous Analysis ({completedAnalyses.length})</span>
                </button>
              )}
            </div>
          </div>

          {showHistory && completedAnalyses.length > 1 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                Historical AI Analyses (Non-Destructive Audit Log)
              </p>
              <div className="space-y-1.5">
                {completedAnalyses.map((item, idx) => (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => setSelectedAnalysisId(item._id)}
                    className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs ${
                      item._id === activeRecord._id
                        ? 'border-slate-900 bg-white font-medium text-slate-900'
                        : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>
                      Run #{completedAnalyses.length - idx} · {formatDateTime(item.createdAt)} · by{' '}
                      {item.requestedBy?.name || 'Team Member'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {item.analysis.severity} / {item.analysis.priority}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeRecord.warningMessage && (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{activeRecord.warningMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Category</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{analysis.category}</p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Severity Suggestion
              </p>
              <div className="mt-1">
                <SeverityBadge severity={analysis.severity} />
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Priority Suggestion
              </p>
              <div className="mt-1">
                <PriorityBadge priority={analysis.priority} />
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Model Confidence
              </p>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-slate-800 dark:bg-blue-500"
                    style={{ width: `${Math.round((analysis.confidence || 0) * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {Math.round((analysis.confidence || 0) * 100)}%
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Investigation Summary
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{analysis.summary}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Observed Evidence
            </h3>
            {analysis.observations?.length ? (
              <div className="mt-2 space-y-2">
                {analysis.observations.map((obs, idx) => (
                  <div key={idx} className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-sm font-medium text-slate-900">{obs.finding}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">Evidence:</span> {obs.evidence}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">No specific observations extracted.</p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Possible Root Causes (Hypotheses)
            </h3>
            <div className="mt-2 space-y-2">
              {(analysis.possibleRootCauses || []).map((item, idx) => (
                <div key={idx} className="rounded-md border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{item.cause}</p>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                      {Math.round((item.confidence || 0) * 100)}% likelihood
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Suspected Application Areas
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(analysis.suspectedAreas || []).map((area, idx) => (
                <div key={idx} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <p className="font-mono text-xs font-semibold text-slate-900">{area.component}</p>
                  <p className="mt-1 text-xs text-slate-600">{area.reason}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border border-slate-200 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recommended Debugging Steps
              </h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm text-slate-700">
                {(analysis.debuggingSteps || []).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="rounded-md border border-slate-200 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Suggested Fixes (Unverified)
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-slate-700">
                {(analysis.suggestedFixes || []).map((fix, idx) => (
                  <li key={idx}>{fix}</li>
                ))}
              </ul>
            </div>
          </div>

          {analysis.missingInformation?.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Missing Information Needed
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                {analysis.missingInformation.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {(relatedBugs.length > 0 || analysis.duplicateIndicators?.length > 0) && (
            <div className="rounded-md border border-slate-200 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Related Bugs & Duplicate Indicators
              </h3>
              {analysis.duplicateIndicators?.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {analysis.duplicateIndicators.map((ind, idx) => (
                    <li key={idx}>{ind}</li>
                  ))}
                </ul>
              )}
              {relatedBugs.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {relatedBugs.map((rel) => (
                    <Link
                      key={rel._id}
                      to={`/bugs/${rel._id}`}
                      className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-slate-900">{rel.bugId}</span>{' '}
                        <span className="text-slate-700">{rel.title}</span>
                      </div>
                      <StatusBadge status={rel.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>Model: {activeRecord.model}</span>
            <span>
              Screenshots analyzed: {activeRecord.includedScreenshots || 0} · Requested by{' '}
              {activeRecord.requestedBy?.name || 'User'}
            </span>
          </div>
        </div>
      )}

      {loadingHistory && !analyses.length && (
        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Checking previous investigations...
        </div>
      )}
    </section>
  );
}
