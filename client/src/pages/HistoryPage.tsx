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
 *
 * SECTION 4 ACCOUNTABLE COMPLAINT CLOSURE CONTROLS:
 * - Mandatory after-repair photograph before marking complaint resolved.
 * - Server anti-manipulation checks (identical photo rejection & proximity check).
 * - Honest demarcation: AI detection of cavities + required human verification.
 * - Live demonstration controls: Submit Resolution Evidence, Verify Closure, and Test Guardrail.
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

  // ─── Accountable Closure State ──────────────────────────────────────────────
  const [closureModalReportId, setClosureModalReportId] = useState<string | null>(null);
  const [closureFile, setClosureFile] = useState<File | null>(null);
  const [closureNotes, setClosureNotes] = useState('');
  const [closureRole, setClosureRole] = useState<'official' | 'citizen' | 'inspector'>('official');
  const [closureEmail, setClosureEmail] = useState('');
  const [closureError, setClosureError] = useState<string | null>(null);

  // ─── Verification Review Modal State ───────────────────────────────────────
  const [verifyModalReportId, setVerifyModalReportId] = useState<string | null>(null);
  const [verifyAction, setVerifyAction] = useState<'verify' | 'reject'>('verify');
  const [verifyBy, setVerifyBy] = useState('Executive Engineer SAS Nagar');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // ─── Guardrail Feedback Banner State ────────────────────────────────────────
  const [guardrailFeedback, setGuardrailFeedback] = useState<{
    reportId: string;
    message: string;
    isError: boolean;
  } | null>(null);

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

  // Guardrail Test: Intentionally attempt direct patch to resolved without after-photo
  const handleTestGuardrail = async (reportId: string) => {
    setActionLoading(`guardrail-${reportId}`);
    setGuardrailFeedback(null);
    try {
      await apiClient.patchReport(reportId, { status: 'resolved' as any });
      setGuardrailFeedback({
        reportId,
        message: 'Unexpected: Server permitted transition to resolved without verified evidence!',
        isError: true,
      });
      await fetchReports();
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Transition blocked by server anti-manipulation rules.';
      setGuardrailFeedback({
        reportId,
        message: `🛡 Anti-Manipulation Guardrail Active: ${msg}`,
        isError: false,
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleSubmitClosure = async (reportId: string) => {
    if (!closureFile) {
      setClosureError('Please select a valid after-repair photograph.');
      return;
    }
    setActionLoading(`submit-closure-${reportId}`);
    setClosureError(null);
    try {
      await apiClient.submitResolution(
        reportId,
        closureFile,
        closureNotes,
        undefined,
        closureRole,
        closureEmail || undefined
      );
      setClosureModalReportId(null);
      setClosureFile(null);
      setClosureNotes('');
      setClosureEmail('');
      await fetchReports();
    } catch (err: unknown) {
      setClosureError((err as Error)?.message || 'Failed to submit resolution evidence.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleVerifyResolution = async (reportId: string) => {
    setActionLoading(`verify-${reportId}`);
    setVerifyError(null);
    try {
      await apiClient.verifyResolution(reportId, {
        action: verifyAction,
        verifiedBy: verifyBy.trim() || (verifyAction === 'verify' ? 'Executive Engineer SAS Nagar' : 'Citizen Auditor'),
        performedByRole: 'official',
        verificationNotes: verifyAction === 'verify' ? (verifyNotes.trim() || 'Physical patch confirmed smooth and flush with road surface.') : undefined,
        rejectionReason: verifyAction === 'reject' ? (verifyNotes.trim() || 'Repairs incomplete: uneven surface or loose gravel.') : undefined,
      });
      setVerifyModalReportId(null);
      setVerifyNotes('');
      await fetchReports();
    } catch (err: unknown) {
      setVerifyError((err as Error)?.message || 'Failed to execute verification review.');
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

            const hasResolution = Boolean(report.resolution);
            const canSubmitResolution = ['submitted_by_user', 'reference_recorded', 'acknowledged', 'in_progress', 'rejected_closure'].includes(report.status);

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

                {/* Guardrail Live Feedback Banner */}
                {guardrailFeedback && guardrailFeedback.reportId === report.reportId && (
                  <div
                    className={`rounded-xl p-3 text-xs flex items-start justify-between gap-2 border ${
                      guardrailFeedback.isError
                        ? 'bg-red-50 text-red-900 border-red-200'
                        : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    }`}
                  >
                    <div>
                      <p className="font-bold">{guardrailFeedback.message}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        RoadSense strictly rejects status updates to &quot;resolved&quot; without distinct after-repair photographic proof and verification.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuardrailFeedback(null)}
                      className="text-slate-400 hover:text-slate-700 text-sm font-bold leading-none"
                      aria-label="Dismiss message"
                    >
                      ×
                    </button>
                  </div>
                )}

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

                {/* ─── SECTION 4: ACCOUNTABLE COMPLAINT CLOSURE EVIDENCE CARD ─── */}
                {hasResolution && report.resolution && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 text-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/60 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base" aria-hidden="true">🛠</span>
                        <div>
                          <span className="font-bold text-slate-900 text-xs block">
                            Accountable Closure Evidence Attached
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {report.resolution.resolutionId} • {report.resolution.submittedByRole.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      <div>
                        {report.resolution.verificationStatus === 'verified' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-xs bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-300">
                            <span>✓</span> Closure Verified &amp; Resolved
                          </span>
                        ) : report.resolution.verificationStatus === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-xs bg-rose-100 text-rose-900 px-2.5 py-0.5 rounded-full border border-rose-300">
                            <span>✕</span> Closure Rejected (Repairs Incomplete)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-xs bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-300">
                            <span>⏳</span> Verification Review Pending
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Before & After Photo Integrity Comparison */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3 rounded-lg border border-emerald-200/50">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          Before-Repair Evidence (Damage)
                        </span>
                        <p className="font-medium text-slate-900 text-[11px] truncate">
                          {report.ai.damageType ? report.ai.damageType.replace(/_/g, ' ') : 'Pothole'}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Original Photo Preserved in Archival Storage
                        </p>
                      </div>

                      <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-slate-100 pt-2 sm:pt-0 sm:pl-3">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          After-Repair Evidence (Photographic Proof)
                        </span>
                        <p className="font-medium text-slate-900 text-[11px] truncate">
                          {report.resolution.afterPhoto.fileName}
                        </p>
                        {report.resolution.afterPhoto.sha256 && (
                          <p className="font-mono text-[9px] text-slate-500 truncate" title={report.resolution.afterPhoto.sha256}>
                            SHA-256: {report.resolution.afterPhoto.sha256.slice(0, 16)}…
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Distance & Optical Defect Analysis */}
                    <div className="space-y-1.5 text-[11px] text-slate-700 bg-white/70 p-2.5 rounded-lg border border-emerald-100">
                      {report.resolution.location?.distanceFromOriginalMeters !== undefined && (
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900">GPS Proximity Check:</span>
                          <span className={report.resolution.location.distanceFromOriginalMeters > 150 ? 'text-amber-700 font-bold' : 'text-emerald-800 font-medium'}>
                            {report.resolution.location.distanceFromOriginalMeters.toFixed(1)}m from original reported incident
                          </span>
                        </div>
                      )}

                      {report.resolution.opticalInspection && (
                        <div>
                          <span className="font-semibold text-slate-900 block">AI Optical Defect Check:</span>
                          <p className="mt-0.5 text-slate-600 leading-relaxed">
                            {report.resolution.opticalInspection.summary}
                          </p>
                          <p className="text-[10px] text-slate-500 italic mt-0.5">
                            * Honest Demarcation: AI vision checks for residual surface cavities but does NOT certify physical asphalt compaction. Official human verification is mandatory.
                          </p>
                        </div>
                      )}

                      {report.resolution.notes && (
                        <div>
                          <span className="font-semibold text-slate-900">Repair Notes:</span>{' '}
                          <span>{report.resolution.notes}</span>
                        </div>
                      )}

                      {/* Verified or Rejected Details */}
                      {report.resolution.verificationStatus === 'verified' && (
                        <div className="mt-1 pt-1.5 border-t border-emerald-200/50 text-emerald-950">
                          <span className="font-bold">Verified By:</span> {report.resolution.verifiedBy} •{' '}
                          <span>{report.resolution.verificationNotes || 'Approved closure after physical/visual verification.'}</span>
                        </div>
                      )}
                      {report.resolution.verificationStatus === 'rejected' && (
                        <div className="mt-1 pt-1.5 border-t border-rose-200 text-rose-950">
                          <span className="font-bold">Rejected By:</span> {report.resolution.verifiedBy} •{' '}
                          <span>Reason: {report.resolution.rejectionReason}</span>
                        </div>
                      )}
                    </div>

                    {/* Verification Review Trigger Buttons (Official / Inspector Viva Demo) */}
                    {(report.resolution.verificationStatus === 'pending_review' || report.status === 'resolution_submitted') && (
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/50">
                        <span className="text-[11px] text-slate-600 font-medium">
                          Civic Review Step:
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyModalReportId(report.reportId);
                              setVerifyAction('verify');
                              setVerifyBy('Executive Engineer SAS Nagar');
                              setVerifyNotes('Physical patch confirmed smooth and flush with road surface.');
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3 py-1.5 rounded-lg text-xs shadow-2xs transition-colors"
                          >
                            ✓ Verify &amp; Close Complaint
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyModalReportId(report.reportId);
                              setVerifyAction('reject');
                              setVerifyBy('Citizen Auditor');
                              setVerifyNotes('Pothole filled with loose gravel only; surface is still uneven.');
                            }}
                            className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-semibold px-3 py-1.5 rounded-lg text-xs transition-colors"
                          >
                            ✕ Reject Closure
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Accountable Closure Action Buttons for In-Progress Reports */}
                {!hasResolution && canSubmitResolution && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 block">Accountable Closure Controls</span>
                      <p className="text-[11px] text-slate-500">
                        Resolution requires mandatory after-repair photographic proof.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setClosureModalReportId(report.reportId);
                          setClosureError(null);
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3 py-1.5 rounded-lg text-xs shadow-2xs transition-colors inline-flex items-center gap-1.5"
                      >
                        <span>📷</span>
                        <span>Submit After-Repair Evidence</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTestGuardrail(report.reportId)}
                        disabled={actionLoading === `guardrail-${report.reportId}`}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-medium px-2.5 py-1.5 rounded-lg text-xs transition-colors disabled:opacity-50"
                        title="Simulate attempt to close report without evidence to demonstrate server-side guardrail"
                      >
                        {actionLoading === `guardrail-${report.reportId}` ? 'Testing…' : '🛡 Test Guardrail'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Civic Audit Timeline */}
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
                    {hasResolution && (
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold col-span-2 sm:col-span-1">
                        <span>✓</span> <span>After-repair evidence submitted</span>
                      </div>
                    )}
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
                          {report.emailTrace.sendReporterCopy && report.emailTrace.reporterEmail && (
                            <div className="sm:col-span-2">
                              <span className="text-slate-500">Citizen Private Copy (BCC):</span>{' '}
                              <span className="font-mono text-slate-900">{report.emailTrace.reporterEmail}</span>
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
                            {report.emailTrace.sendReporterCopy && report.emailTrace.reporterEmail && (
                              <div className="mt-2 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                                  <span>✓</span>
                                  <span>Official Government Response Forwarded to Citizen</span>
                                </div>
                                <div className="text-[10px] text-slate-600">
                                  Forwarded from <span className="font-mono font-semibold text-slate-800">RoadSense Mohali &lt;pangelenepangelene@gmail.com&gt;</span> to <span className="font-mono font-semibold text-slate-800">{report.emailTrace.reporterEmail}</span>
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

                    {/* Resolution Audit Trail (Section 4) */}
                    {report.resolutionAuditTrail && report.resolutionAuditTrail.length > 0 && (
                      <div className="space-y-2 bg-white p-3.5 rounded-xl border border-slate-200">
                        <span className="font-bold text-slate-900 block text-xs">
                          Immutable Resolution Audit Trail
                        </span>
                        <div className="space-y-2">
                          {report.resolutionAuditTrail.map((entry, idx) => (
                            <div key={entry.auditId || idx} className="text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-0.5">
                              <div className="flex items-center justify-between text-slate-500 font-mono text-[10px]">
                                <span>{entry.auditId}</span>
                                <span>{new Date(entry.timestamp).toLocaleString()}</span>
                              </div>
                              <div className="font-semibold text-slate-800">
                                {entry.action} ({entry.performedByRole})
                              </div>
                              {entry.notes && <p className="text-slate-600">{entry.notes}</p>}
                            </div>
                          ))}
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

      {/* ─── MODAL: SUBMIT AFTER-REPAIR RESOLUTION EVIDENCE ─── */}
      {closureModalReportId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Submit After-Repair Evidence
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Report: {closureModalReportId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClosureModalReportId(null)}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none font-bold"
              >
                ✕
              </button>
            </div>

            {closureError && (
              <div className="bg-red-50 border border-red-200 text-red-900 p-3 rounded-xl text-xs font-medium">
                {closureError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  After-Repair Photograph (Mandatory) <span className="text-red-500">*</span>
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setClosureFile(f);
                  }}
                  className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Must be a new photograph showing the repaired road surface. Identical reuse of before-photo is strictly rejected by server fraud detection.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Submitted By Role
                  </label>
                  <select
                    value={closureRole}
                    onChange={(e) => setClosureRole(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs bg-white focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="official">Municipal Authority / PWD</option>
                    <option value="inspector">Contractor / Inspector</option>
                    <option value="citizen">Citizen Reporter</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Submitter Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={closureEmail}
                    onChange={(e) => setClosureEmail(e.target.value)}
                    placeholder="official@mohali.gov.in"
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Repair &amp; Material Notes
                </label>
                <textarea
                  value={closureNotes}
                  onChange={(e) => setClosureNotes(e.target.value)}
                  placeholder="e.g. Cavity cleared, tack coat applied, hot-mix asphalt filled and roller compacted."
                  rows={3}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setClosureModalReportId(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!closureFile || actionLoading?.startsWith('submit-closure')}
                onClick={() => handleSubmitClosure(closureModalReportId)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
              >
                {actionLoading?.startsWith('submit-closure') ? 'Submitting & Analyzing…' : 'Submit Evidence for Verification'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: VERIFY OR REJECT AFTER-REPAIR RESOLUTION ─── */}
      {verifyModalReportId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {verifyAction === 'verify' ? 'Approve & Verify Closure' : 'Reject Incomplete Closure'}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Report: {verifyModalReportId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyModalReportId(null)}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none font-bold"
              >
                ✕
              </button>
            </div>

            {verifyError && (
              <div className="bg-red-50 border border-red-200 text-red-900 p-3 rounded-xl text-xs font-medium">
                {verifyError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Decision
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVerifyAction('verify')}
                    className={`py-2 px-3 rounded-xl font-bold border transition-colors ${
                      verifyAction === 'verify'
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    ✓ Approve Closure
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerifyAction('reject')}
                    className={`py-2 px-3 rounded-xl font-bold border transition-colors ${
                      verifyAction === 'reject'
                        ? 'bg-rose-50 text-rose-900 border-rose-300'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    ✕ Reject Closure
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Reviewer Name / Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={verifyBy}
                  onChange={(e) => setVerifyBy(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  {verifyAction === 'verify' ? 'Verification Notes' : 'Rejection Reason (Required)'}
                </label>
                <textarea
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  rows={3}
                  placeholder={
                    verifyAction === 'verify'
                      ? 'e.g. Visual and tactile review confirmed road surface is flush and fully restored.'
                      : 'e.g. Repairs unacceptable: pothole filled with loose gravel only; surface remains hazardous.'
                  }
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVerifyModalReportId(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading?.startsWith('verify')}
                onClick={() => handleVerifyResolution(verifyModalReportId)}
                className={`px-4 py-2 text-white rounded-xl text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors ${
                  verifyAction === 'verify'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {actionLoading?.startsWith('verify') ? 'Processing…' : verifyAction === 'verify' ? 'Confirm Resolution' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
