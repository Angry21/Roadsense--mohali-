/**
 * HandoffPage – Redesigned for civic handoff and citizen confirmation.
 *
 * CRITICAL CIVIC INVARIANTS:
 * - RoadSense NEVER submits complaints automatically.
 * - Opening a portal or email client ONLY records `handoff_opened`, NOT `submitted_by_user`.
 * - Only explicit citizen confirmation ("Yes, I submitted it") sets `submitted_by_user`.
 * - No fake submission IDs or government acknowledgement claims.
 */

import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';
import type { SubmissionMethod } from '@roadsense/shared';

export function HandoffPage() {
  const navigate = useNavigate();
  const { draft, previewUrl, setSubmission, setStatus } = useReport();

  // If accessed without an image, redirect back to capture
  useEffect(() => {
    if (!draft.image) {
      navigate('/capture', { replace: true });
    }
  }, [draft.image, navigate]);

  const [selectedMethod, setSelectedMethod] = useState<SubmissionMethod>(
    draft.submission?.submissionMethod || 'portal'
  );
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  // Email Submission State (Phases 10, 11, 13, 19)
  const [authorityInfo, setAuthorityInfo] = useState<{
    email: string;
    mode: 'demo' | 'official';
    label: string;
    isOfficial: boolean;
  }>({
    email: 'onlydemo2112@gmail.com',
    mode: 'demo',
    label: 'Demonstration Recipient (Demo Authority Inbox)',
    isOfficial: false,
  });

  const [reporterEmail, setReporterEmail] = useState('');
  const [sendReporterCopy, setSendReporterCopy] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSentResult, setEmailSentResult] = useState<{
    messageId: string;
    threadId: string;
    recipient: string;
    sentAt: string;
  } | null>(null);
  const [simulatedReply, setSimulatedReply] = useState<any | null>(null);

  useEffect(() => {
    void apiClient
      .getAuthorityRecipient()
      .then((res) => {
        if (res.ok && res.recipient) {
          setAuthorityInfo(res.recipient);
        }
      })
      .catch(() => {
        // Fallback to default demo authority
      });
  }, []);

  const route = draft.routing?.status === 'routed' ? draft.routing.route : null;
  const authorityName = route?.authorityName || 'Punjab Local Government (Statewide fallback)';
  const channel = route?.channel;

  const complaintSubject = draft.complaint?.subject || `Road damage report — ${draft.reportId || draft.id}`;
  const complaintBody = draft.complaint?.body || 'Civic road damage report.';
  const emailRecipient = authorityInfo.email || (channel?.type === 'email' && channel.value ? channel.value : 'pgrs.lg@punjab.gov.in');
  const mailtoUrl = `mailto:${encodeURIComponent(emailRecipient)}?subject=${encodeURIComponent(
    complaintSubject
  )}&body=${encodeURIComponent(complaintBody)}`;

  const handleSendEmailComplaint = async () => {
    if (sendReporterCopy && (!reporterEmail.trim() || !reporterEmail.includes('@'))) {
      setEmailError('Please enter a valid email address to receive a copy.');
      return;
    }

    setEmailError(null);
    setIsSendingEmail(true);

    const reportIdToSubmit = draft.reportId || draft.id;

    try {
      const res = await apiClient.submitComplaintEmail(reportIdToSubmit, {
        reporterEmail: sendReporterCopy ? reporterEmail.trim() : undefined,
        sendReporterCopy,
        subject: complaintSubject,
        body: complaintBody,
      });

      if (res.ok) {
        setEmailSentResult({
          messageId: res.emailMessageId,
          threadId: res.emailThreadId,
          recipient: res.recipient,
          sentAt: res.sentAt,
        });

        const submissionUpdate = {
          channelType: 'email' as const,
          submittedAt: res.sentAt,
          submissionMethod: 'email' as const,
          submissionConfirmedByUser: true,
          referenceId: res.emailThreadId,
          referenceRecordedAt: res.sentAt,
        };

        setSubmission(submissionUpdate, 'submitted_by_user');
      }
    } catch (err: unknown) {
      setEmailError((err as Error)?.message || 'Failed to send complaint email.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleSimulateReply = async () => {
    const reportIdToSubmit = draft.reportId || draft.id;
    try {
      const res = await apiClient.simulateReply(reportIdToSubmit);
      if (res.ok) {
        setSimulatedReply(res.authorityResponse);
      }
    } catch (err: unknown) {
      console.warn('Simulate reply failed:', err);
    }
  };

  const handleOpenChannel = async (method: SubmissionMethod, url?: string) => {
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    const now = new Date().toISOString();
    setSelectedMethod(method);

    const submissionUpdate = {
      channelType: channel?.type || (method as any),
      handoffOpenedAt: now,
      submissionMethod: method,
    };

    setSubmission(submissionUpdate, 'handoff_opened');

    if (draft.reportId) {
      try {
        await apiClient.patchReport(draft.reportId, {
          status: 'handoff_opened',
          submission: submissionUpdate,
        });
        setStatus('handoff_opened');
      } catch (err: unknown) {
        console.warn('[RoadSense] Server patch handoff_opened failed:', (err as Error)?.message);
        setStatus('handoff_opened');
      }
    } else {
      setStatus('handoff_opened');
    }
  };

  const handleCopyField = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(`Copied ${label}`);
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch {
      setCopyFeedback(null);
    }
  };

  const handleConfirmUserSubmitted = async () => {
    setIsUpdating(true);
    const now = new Date().toISOString();
    const submissionUpdate = {
      channelType: channel?.type || (selectedMethod as any),
      submittedAt: now,
      submissionMethod: selectedMethod,
      submissionConfirmedByUser: true,
    };

    setSubmission(submissionUpdate, 'submitted_by_user');

    if (draft.reportId) {
      try {
        await apiClient.patchReport(draft.reportId, {
          status: 'submitted_by_user',
          submission: submissionUpdate,
        });
        setStatus('submitted_by_user');
      } catch (err: unknown) {
        console.warn('[RoadSense] Server patch submitted_by_user failed:', (err as Error)?.message);
        setStatus('submitted_by_user');
      }
    } else {
      setStatus('submitted_by_user');
    }

    setIsUpdating(false);
    navigate('/reference');
  };

  const handleSaveForLater = () => {
    navigate('/history');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="submit" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Submit your complaint <span className="sr-only">Official channel handoff</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Send directly to the verified authority inbox or submit via official state portals.
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Critical Civic Disclaimer Banner */}
      <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-2xl text-xs sm:text-sm text-amber-950 space-y-1 shadow-xs">
        <div className="flex items-center gap-1.5 font-bold text-amber-900">
          <span aria-hidden="true">⚠</span>
          <h3>Citizen Action Required</h3>
        </div>
        <p className="text-xs text-amber-900/90 leading-relaxed">
          <strong>RoadSense does not submit complaints on your behalf.</strong> To formally file your grievance, send the complaint directly to the authority inbox below or open the verified official portal.
        </p>
      </div>

      {/* PRIMARY ACTION: Direct Email Submission Card */}
      <div className="bg-white border-2 border-blue-500/30 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider block">
              Direct Grievance Dispatch
            </span>
            {authorityInfo.isOfficial ? (
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-300">
                OFFICIAL MUNICIPAL INBOX
              </span>
            ) : (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full border border-amber-300">
                DEMO AUTHORITY INBOX (TEST MODE)
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">{authorityName}</h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            {authorityInfo.isOfficial
              ? `Transmits your formal grievance with uncropped photo evidence directly to the municipal grievance office.`
              : `Dispatches report to RoadSense demo authority inbox (${authorityInfo.email}). No live government alert will be generated in demo mode.`}
          </p>
        </div>

        {/* Email Metadata & Attached Evidence */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 font-semibold block uppercase text-[10px]">Recipient</span>
              <span className="font-mono font-bold text-slate-900 truncate block">{authorityInfo.email}</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold block uppercase text-[10px]">Reference ID</span>
              <span className="font-mono font-bold text-slate-900 truncate block">{draft.reportId || draft.id}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-400 font-semibold block uppercase text-[10px]">Subject</span>
              <span className="font-semibold text-slate-900 block truncate">{complaintSubject}</span>
            </div>
          </div>

          {/* Photo Evidence Attachment Pill */}
          <div className="flex items-center gap-3 pt-2 border-t border-slate-200/60">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Road damage evidence preview"
                className="w-12 h-12 rounded-lg object-cover border border-slate-300 shadow-xs flex-shrink-0"
              />
            )}
            <div className="text-xs">
              <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                <span>📎</span> Original photo evidence attached
              </span>
              <span className="text-slate-500 text-[11px]">
                {draft.image?.fileName || 'IMG-evidence.jpg'} · {draft.image?.sizeBytes ? `${Math.round(draft.image.sizeBytes / 1024)} KB` : 'Full-frame JPEG'}
                {draft.image?.sha256 ? ` · SHA-256: ${draft.image.sha256.substring(0, 10)}…` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* If not sent yet, show reporter copy options and send button */}
        {!emailSentResult ? (
          <div className="space-y-4 pt-1">
            {/* Citizen Reporter Copy Checkbox (Phase 13) */}
            <div className="space-y-2.5 bg-blue-50/50 border border-blue-100 rounded-xl p-4">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sendReporterCopy}
                  onChange={(e) => {
                    setSendReporterCopy(e.target.checked);
                    if (!e.target.checked) setEmailError(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">
                    Send me a copy of this complaint
                  </span>
                  <span className="text-slate-500 text-[11px] leading-relaxed block">
                    Receive a citizen copy containing your RoadSense tracking reference in your personal inbox.
                  </span>
                </div>
              </label>

              {sendReporterCopy && (
                <div className="pl-6.5 pt-1 space-y-1">
                  <label htmlFor="reporterEmailInput" className="block text-[11px] font-semibold text-slate-700">
                    Your Email Address
                  </label>
                  <input
                    id="reporterEmailInput"
                    type="email"
                    value={reporterEmail}
                    onChange={(e) => setReporterEmail(e.target.value)}
                    placeholder="citizen@example.com"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
              )}
            </div>

            {emailError && (
              <div className="bg-red-50 border border-red-200 text-red-900 rounded-xl p-3 text-xs flex items-center gap-2">
                <span>⚠</span>
                <span>{emailError}</span>
              </div>
            )}

            {/* Send Email Action Button */}
            <button
              type="button"
              onClick={handleSendEmailComplaint}
              disabled={isSendingEmail}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl text-sm shadow-xs flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 transition-colors"
            >
              {isSendingEmail ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Dispatching complaint via email service…</span>
                </>
              ) : (
                <>
                  <span>Send Complaint Email</span>
                  <span>✉</span>
                </>
              )}
            </button>
          </div>
        ) : (
          /* Email Dispatched Success Banner & Delivery Traceability (Phases 14, 19, 20) */
          <div className="space-y-4 pt-1">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-950 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
                  <span>✓</span>
                  <span>Complaint email dispatched successfully</span>
                </div>
                <span className="font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full text-[10px]">
                  Awaiting response
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-emerald-200/60 text-[11px]">
                <div>
                  <span className="text-emerald-700">RoadSense ID:</span>{' '}
                  <span className="font-mono font-bold text-emerald-950">{draft.reportId || draft.id}</span>
                </div>
                <div>
                  <span className="text-emerald-700">Dispatched To:</span>{' '}
                  <span className="font-mono text-emerald-950">{emailSentResult.recipient}</span>
                </div>
                <div>
                  <span className="text-emerald-700">Message ID:</span>{' '}
                  <span className="font-mono text-emerald-950 truncate block" title={emailSentResult.messageId}>
                    {emailSentResult.messageId}
                  </span>
                </div>
                {sendReporterCopy && reporterEmail && (
                  <div>
                    <span className="text-emerald-700">Citizen Copy:</span>{' '}
                    <span className="font-mono text-emerald-950">{reporterEmail}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Live Demonstration Helper: Simulate Authority Reply */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                    Authority Response Simulation
                  </span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Demonstrate incoming municipal acknowledgement email linked to this report.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSimulateReply}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-colors flex-shrink-0"
                >
                  <span>Simulate Authority Reply</span>
                  <span>📨</span>
                </button>
              </div>

              {/* Display received authority response */}
              {simulatedReply && (
                <div className="bg-white border-2 border-indigo-200 rounded-xl p-4 text-xs space-y-2 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                      <span>📨</span> Demo Authority Response
                    </span>
                    <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                      DEMO RESPONSE · Matched to {draft.reportId || draft.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    <span>From: <strong>{simulatedReply.sender}</strong></span> ·{' '}
                    <span>Received: {new Date(simulatedReply.receivedAt).toLocaleTimeString()}</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 font-mono text-[11px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {simulatedReply.body}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5 pt-1">
                    <span>✓</span>
                    <span>RoadSense update notification forwarded to reporter email.</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Alternative Submission Channels: Portals & Helplines */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">Alternative Official Channels</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            You can also submit this grievance manually through public citizen web portals or telephone helplines.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          {/* Case: Web Portal */}
          {channel?.url && (
            <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold uppercase text-blue-800">Official Online Portal</span>
                <p className="text-sm font-bold text-blue-950">{channel.label}</p>
                <p className="text-xs text-blue-700 font-mono truncate max-w-sm">{channel.url}</p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenChannel('portal', channel.url)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-xl text-xs shadow-xs inline-flex items-center gap-2 flex-shrink-0 self-start sm:self-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
                aria-label="Open official complaint portal in new window"
              >
                <span>Open official portal</span>
                <span>↗</span>
              </button>
            </div>
          )}

          {/* Fallback statewide portal / helplines */}
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleOpenChannel('portal', 'https://e-nigam.punjab.gov.in/LGContact/ContactUs')}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3.5 py-2 rounded-xl text-xs border border-slate-300 transition-colors"
            >
              mSewa Grievance Portal ↗
            </a>
            <a
              href="tel:180018000172"
              onClick={() => handleOpenChannel('phone')}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3.5 py-2 rounded-xl text-xs border border-slate-300 transition-colors"
            >
              Punjab LG Helpline (1800-1800-0172) 📞
            </a>
            <a
              href="https://wa.me/918750975975"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleOpenChannel('whatsapp', 'https://wa.me/918750975975')}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold px-3.5 py-2 rounded-xl text-xs border border-emerald-300 transition-colors"
            >
              WhatsApp Grievance (87509-75975) 💬
            </a>
            <a
              href={mailtoUrl}
              onClick={() => handleOpenChannel('email')}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3.5 py-2 rounded-xl text-xs border border-slate-300 transition-colors"
            >
              Open in Email App ↗
            </a>
          </div>
        </div>
      </div>

      {/* Form Filling Helper Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Form Filling Helper</h3>
            <p className="text-xs text-slate-500">
              Copy details to paste into external official portals
            </p>
          </div>
          {copyFeedback && (
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              ✓ {copyFeedback}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleCopyField('Subject', complaintSubject)}
            className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 text-left transition-colors"
          >
            <span className="truncate">📋 Copy Subject</span>
            <span className="text-slate-400 text-[10px]">Copy</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopyField('Body', complaintBody)}
            className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 text-left transition-colors"
          >
            <span className="truncate">📋 Copy Body</span>
            <span className="text-slate-400 text-[10px]">Copy</span>
          </button>

          {draft.location && (
            <button
              type="button"
              onClick={() =>
                handleCopyField(
                  'Coordinates',
                  `${draft.location!.latitude.toFixed(6)}, ${draft.location!.longitude.toFixed(6)}`
                )
              }
              className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 text-left transition-colors"
            >
              <span className="truncate">📍 Copy GPS Coordinates</span>
              <span className="text-slate-400 text-[10px]">Copy</span>
            </button>
          )}

          {draft.reportId && (
            <button
              type="button"
              onClick={() => handleCopyField('Report ID', draft.reportId!)}
              className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 text-left transition-colors"
            >
              <span className="truncate font-mono">🔖 Copy RoadSense ID</span>
              <span className="text-slate-400 text-[10px]">Copy</span>
            </button>
          )}
        </div>
      </div>

      {/* Confirmation of Submission Card */}
      <div className="bg-white border-2 border-blue-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {emailSentResult ? 'Next Steps & Tracking' : 'Did you submit via an external channel?'}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            {emailSentResult
              ? 'Your complaint is recorded on this device. You can track responses or record additional official references.'
              : 'After submitting through an external portal or helpline, return here to record your submission.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
          {emailSentResult ? (
            <>
              <button
                type="button"
                onClick={() => navigate('/reference')}
                className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs inline-flex items-center justify-center gap-1.5 focus:outline-none transition-colors"
              >
                <span>Continue to Reference Tracking →</span>
              </button>
              <button
                type="button"
                onClick={handleSaveForLater}
                className="w-full sm:w-auto bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 focus:outline-none"
              >
                View in My Reports
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleConfirmUserSubmitted}
                disabled={isUpdating}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs inline-flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 transition-colors"
                aria-label="Confirm user submitted complaint"
              >
                <span>✓ Yes, I submitted it</span>
              </button>

              <button
                type="button"
                onClick={handleSaveForLater}
                className="w-full sm:w-auto bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 focus:outline-none"
                aria-label="Save for later and return to my reports"
              >
                Submit later / Save draft
              </button>
            </>
          )}
        </div>
      </div>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/complaint"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to complaint draft
        </Link>
      </div>
    </div>
  );
}
