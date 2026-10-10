/**
 * HistoryPage (My Reports) – Redesigned as a modern civic dashboard.
 *
 * Displays locally persisted reports associated with the current installation.
 *
 * CRITICAL PRIVACY & TERMINOLOGY INVARIANTS:
 * - Scoped strictly to X-RoadSense-Installation-Id; no public feed or public map.
 * - This local installation ID is a convenience feature, NOT an authentication system.
 * - Duplicate warning is explicitly labeled "Possible duplicate", NEVER "Confirmed duplicate".
 * - Route information is labeled "Suggested complaint channel", NEVER "Road owner".
 */

import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import type { ReportHistoryItem } from '@roadsense/shared';

export function HistoryPage() {
  const [reports, setReports] = useState<ReportHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiClient.getReports();
      setReports(res.reports);
      setIsLoading(false);
    } catch (err: unknown) {
      setIsLoading(false);
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage((err as Error)?.message || 'Failed to load report history.');
      }
    }
  }, []);

  const handleSimulateReply = async (reportId: string, formatId?: string) => {
    setActionLoading(reportId);
    try {
      await apiClient.simulateReply(reportId, undefined, undefined, formatId);
      await fetchReports();
    } catch (err) {
      console.error('Failed to simulate reply:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleSyncReplies = async () => {
    setActionLoading('sync');
    try {
      await apiClient.syncReplies();
      await fetchReports();
    } catch (err) {
      console.error('Failed to sync replies:', err);
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  const toggleExpand = (id: string) => {
    setExpandedReportId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My reports</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Local reports saved on this device installation
          </p>
        </div>
        <Link
          to="/capture"
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-sm shadow-xs inline-flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-label="Start new report"
        >
          <span>+</span>
          <span>New report</span>
        </Link>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-xs"
        >
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-semibold">Loading your report history…</p>
        </div>
      )}

      {/* Error state */}
      {!isLoading && errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-sm text-red-900 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="text-red-600 font-bold text-base" aria-hidden="true">
              ⚠
            </span>
            <div>
              <p className="font-bold">Unable to load report history</p>
              <p className="mt-0.5 text-xs text-red-800">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchReports}
            className="bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-xl text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !errorMessage && reports.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center text-3xl mx-auto border border-slate-100">
            📋
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">No reports found</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
              You haven't saved any road damage reports from this device yet.
            </p>
          </div>
          <Link
            to="/capture"
            className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors"
          >
            Start a new report
          </Link>
        </div>
      )}

      {/* Report Cards List */}
      {!isLoading && !errorMessage && reports.length > 0 && (
        <div className="space-y-4">
          {reports.map((report) => {
            const isExpanded = expandedReportId === report.reportId;
            const createdDateFormatted = new Date(report.createdAt).toLocaleString('en-IN', {
              dateStyle: 'medium',
              timeStyle: 'short',
            });

            return (
              <div
                key={report.reportId}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:border-slate-300 transition-colors"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono text-sm font-bold text-slate-900 block">
                      {report.reportId}
                    </span>
                    <span className="text-xs text-slate-400">{createdDateFormatted}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {report.submission?.referenceId && (
                      <span
                        className="font-mono text-xs bg-purple-50 text-purple-800 px-2.5 py-0.5 rounded-full border border-purple-200 font-bold"
                        title="Official Reference ID"
                      >
                        Ref: {report.submission.referenceId}
                      </span>
                    )}
                    <StatusBadge status={report.status} />
                  </div>
                </div>

                {/* Duplicate alert banner */}
                {report.duplicate?.isPossibleDuplicate && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900">
                      <span aria-hidden="true">⚠</span>
                      <span>Possible duplicate detected</span>
                    </div>
                    <p>{report.duplicate.reason}</p>
                    {report.duplicate.matchedReportId && (
                      <p className="text-amber-800 font-mono text-[11px]">
                        Matched nearby report: {report.duplicate.matchedReportId}
                        {report.duplicate.distanceMeters != null &&
                          ` (${report.duplicate.distanceMeters}m away)`}
                      </p>
                    )}
                  </div>
                )}

                {/* Grid summary */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block uppercase font-bold">Damage Type</span>
                    <span className="font-semibold capitalize text-slate-900 text-sm mt-0.5 block">
                      {report.ai.damageType ? report.ai.damageType.replace(/_/g, ' ') : 'None detected'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-500 block uppercase font-bold">Detection Confidence</span>
                    <span className="font-semibold capitalize text-slate-900 text-sm mt-0.5 block">
                      {report.ai.modelConfidence != null
                        ? `${(report.ai.modelConfidence * 100).toFixed(1)}%`
                        : report.ai.severity || 'Detected'}
                    </span>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <span className="text-[11px] text-slate-500 block uppercase font-bold">Suggested Channel</span>
                    <span className="font-semibold text-slate-900 truncate block text-sm mt-0.5">
                      {report.suggestedAuthorityName || (report.routingStatus === 'unrouted' ? 'Unrouted (Statewide fallback)' : 'Pending')}
                    </span>
                  </div>
                </div>

                {/* Complaint subject snippet */}
                {report.complaint?.subject && (
                  <div className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-700">
                    <span className="font-bold text-slate-900">Complaint:</span> {report.complaint.subject}
                  </div>
                )}

                {/* Email dispatch & authority response badge */}
                {report.emailTrace && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {report.emailTrace.status === 'AUTHORITY_RESPONSE_RECEIVED' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-indigo-50 text-indigo-900 px-3 py-1 rounded-full border border-indigo-200">
                        <span>📨</span>
                        <span>
                          {report.emailTrace.provider === 'demo-email-provider' ||
                          report.emailTrace.authorityResponse?.sender?.toLowerCase().includes('demo')
                            ? 'Demo authority response received'
                            : 'Authority response received'}
                        </span>
                      </span>
                    ) : report.emailTrace.status === 'EMAIL_SENT' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-blue-50 text-blue-800 px-3 py-1 rounded-full border border-blue-200">
                        <span>✉</span>
                        <span>Dispatched to authority (Awaiting response)</span>
                      </span>
                    ) : report.emailTrace.status === 'EMAIL_FAILED' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-red-50 text-red-800 px-3 py-1 rounded-full border border-red-200">
                        <span>⚠</span>
                        <span>Email delivery failed</span>
                      </span>
                    ) : null}
                  </div>
                )}

                {/* Civic Audit Timeline (Section 18) */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-[11px] uppercase tracking-wider">Report Timeline</span>
                    {report.emailTrace?.status === 'AUTHORITY_RESPONSE_RECEIVED' && (
                      <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.2 rounded-full font-bold">
                        DEMO RESPONSE
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-1 gap-x-2 pt-0.5">
                    <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                      <span>✓</span> <span>Report created</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                      <span>✓</span> <span>Photo analyzed</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                      <span>✓</span>{' '}
                      <span>
                        {report.location?.source === 'manual' || (report.location?.source as string) === 'MANUAL_MAP_PIN'
                          ? 'Manual pin added'
                          : 'Location resolved'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                      <span>✓</span> <span>Complaint prepared</span>
                    </div>
                    {report.emailTrace?.status ? (
                      <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                        <span>✓</span> <span>Complaint email sent</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <span>○</span> <span>Complaint pending</span>
                      </div>
                    )}
                    {report.emailTrace?.status === 'AUTHORITY_RESPONSE_RECEIVED' ? (
                      <div className="flex items-center gap-1.5 text-indigo-900 font-bold">
                        <span>✓</span>{' '}
                        <span>
                          {report.emailTrace.provider === 'demo-email-provider'
                            ? 'Demo response received'
                            : 'Authority response received'}
                        </span>
                      </div>
                    ) : report.emailTrace?.status === 'EMAIL_SENT' ? (
                      <div className="flex items-center gap-1.5 text-amber-800 font-semibold">
                        <span>○</span> <span>Awaiting response</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Location indicator & Toggle */}
                <div className="text-xs text-slate-500 flex items-center justify-between pt-1">
                  <span>
                    Location:{' '}
                    {report.location
                      ? `${report.location.latitude.toFixed(4)}°, ${report.location.longitude.toFixed(4)}°${
                          report.location.source === 'manual' || (report.location.source as string) === 'MANUAL_MAP_PIN'
                            ? ' (User-selected map pin)'
                            : report.location.accuracyMeters && report.location.accuracyMeters > 0
                              ? ` (±${Math.round(report.location.accuracyMeters)}m)`
                              : ''
                        }`
                      : 'No GPS attached (Unrouted)'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleExpand(report.reportId)}
                    className="text-blue-600 hover:text-blue-800 font-semibold text-xs focus:outline-none"
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? 'Hide details ▲' : 'Show details ▼'}
                  </button>
                </div>

                {/* Expanded Details Accordion */}
                {isExpanded && (
                  <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-3 bg-slate-50/70 -mx-5 -mb-5 p-5 rounded-b-2xl">
                    <div>
                      <span className="font-bold text-slate-900 block">AI Vision Description:</span>
                      <p className="mt-0.5 leading-relaxed">{report.ai.description}</p>
                    </div>

                    {report.complaint?.body && (
                      <div>
                        <span className="font-bold text-slate-900 block">Full Complaint Body:</span>
                        <p className="mt-1 font-mono text-[11px] leading-relaxed whitespace-pre-wrap bg-white p-3 rounded-xl border border-slate-200">
                          {report.complaint.body}
                        </p>
                      </div>
                    )}

                    {/* Email Trace Details */}
                    {report.emailTrace && (
                      <div className="space-y-2.5 bg-white p-3.5 rounded-xl border border-slate-200">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 block">Email Grievance Dispatch</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            Provider: {report.emailTrace.provider || 'default'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-500">Authority Recipient:</span>{' '}
                            <span className="font-mono text-slate-900 font-bold">
                              {report.emailTrace.recipient || 'N/A'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500">Dispatch Status:</span>{' '}
                            <span className="font-semibold text-slate-900">{report.emailTrace.status}</span>
                          </div>
                          {report.emailTrace.emailThreadId && (
                            <div className="sm:col-span-2">
                              <span className="text-slate-500">Thread Reference:</span>{' '}
                              <span className="font-mono text-slate-900">{report.emailTrace.emailThreadId}</span>
                            </div>
                          )}
                          {report.emailTrace.sendReporterCopy && (report.emailTrace.reporterBcc || report.emailTrace.reporterEmail) && (
                            <div className="sm:col-span-2">
                              <span className="text-slate-500">Citizen Copy:</span>{' '}
                              <span className="font-mono text-slate-900">{report.emailTrace.reporterBcc || report.emailTrace.reporterEmail} (BCC Protected)</span>
                            </div>
                          )}
                        </div>

                        {/* Authority Response if present */}
                        {report.emailTrace.authorityResponse && (
                          <div className="mt-3 p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                                <span>📨</span>{' '}
                                {report.emailTrace.provider === 'demo-email-provider' ||
                                report.emailTrace.authorityResponse.sender?.toLowerCase().includes('demo')
                                  ? 'Demo Authority Response'
                                  : 'Official Authority Response'}
                              </span>
                              <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 font-bold px-2 py-0.5 rounded-full">
                                DEMO RESPONSE
                              </span>
                            </div>
                            <div className="text-[11px] text-indigo-950 font-semibold">
                              From: {report.emailTrace.authorityResponse.sender}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Subject: {report.emailTrace.authorityResponse.subject}
                            </div>
                            <div className="mt-1 bg-white p-2.5 rounded border border-indigo-100 font-mono text-[11px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                              {report.emailTrace.authorityResponse.body}
                            </div>
                            {report.emailTrace.sendReporterCopy && (report.emailTrace.reporterBcc || report.emailTrace.reporterEmail) && (
                              <div className="mt-2 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                                  <span>✓</span>
                                  <span>Official Government Response Forwarded to Citizen</span>
                                </div>
                                <div className="text-[10px] text-slate-600">
                                  Forwarded from <span className="font-mono font-semibold text-slate-800">RoadSense Mohali &lt;pangelenepangelene@gmail.com&gt;</span> to <span className="font-mono font-semibold text-slate-800">{report.emailTrace.reporterBcc || report.emailTrace.reporterEmail}</span> (Citizen BCC Address)
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Interactive Simulation / Sync Buttons for Demonstration */}
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-medium">
                            Live Demo Testing:
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSimulateReply(report.reportId)}
                              disabled={actionLoading === report.reportId}
                              className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-semibold px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                              title="Simulate official government authority response"
                            >
                              <span>{actionLoading === report.reportId ? 'Simulating…' : '📨 Simulate Government Reply'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSyncReplies()}
                              disabled={actionLoading === 'sync'}
                              className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold px-2.5 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                              title="Check authority inbox for incoming replies"
                            >
                              <span>{actionLoading === 'sync' ? 'Syncing…' : '🔄 Sync Replies'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {report.submission && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white p-3 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-500">Citizen Submission:</span>{' '}
                          <span className="font-bold text-slate-900">
                            {report.submission.submissionConfirmedByUser ? 'Confirmed submitted' : 'Pending submission'}
                          </span>
                        </div>
                        {report.submission.submissionMethod && (
                          <div>
                            <span className="text-slate-500">Channel Method:</span>{' '}
                            <span className="font-bold capitalize text-slate-900">
                              {report.submission.submissionMethod}
                            </span>
                          </div>
                        )}
                        {report.submission.referenceId && (
                          <div className="sm:col-span-2">
                            <span className="text-slate-500">Official Tracking ID:</span>{' '}
                            <span className="font-mono font-bold text-purple-700">
                              {report.submission.referenceId}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <span className="font-bold text-slate-900 block">Routing Limitation:</span>
                      <p className="mt-0.5 text-slate-500 italic">
                        This suggestion does not prove exact road ownership. Road responsibility may belong to Municipal Corporation, PWD, GMADA, NHAI, or private entities.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
