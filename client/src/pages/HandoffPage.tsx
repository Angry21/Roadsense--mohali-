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
  const { draft, setSubmission, setStatus } = useReport();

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

  const route = draft.routing?.status === 'routed' ? draft.routing.route : null;
  const authorityName = route?.authorityName || 'Punjab Local Government (Statewide fallback)';
  const channel = route?.channel;

  const complaintSubject = draft.complaint?.subject || 'Civic road grievance';
  const complaintBody = draft.complaint?.body || 'Civic road damage report.';
  const emailRecipient =
    channel?.type === 'email' && channel.value ? channel.value : 'pgrs.lg@punjab.gov.in';
  const mailtoUrl = `mailto:${encodeURIComponent(emailRecipient)}?subject=${encodeURIComponent(
    complaintSubject
  )}&body=${encodeURIComponent(complaintBody)}`;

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
            Submit through the official channel <span className="sr-only">Official channel handoff</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            RoadSense prepares your complaint but does not submit it on your behalf.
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
          <strong>RoadSense does not submit complaints on your behalf.</strong> To formally file your grievance, open the verified official channel below and submit the generated complaint details.
        </p>
      </div>

      {/* Primary Channel Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Suggested Official Destination
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5">{authorityName}</h2>
          {draft.routing?.status === 'unrouted' && (
            <p className="text-xs text-slate-500 mt-1">
              General grievance helpline for areas outside the municipal boundary.
            </p>
          )}
        </div>

        {/* Action based on channel type */}
        <div className="space-y-4">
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

          {/* Case: Email */}
          {channel?.type === 'email' && (
            <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold uppercase text-blue-800">Official Email Grievance</span>
                <p className="text-sm font-bold text-blue-950">{channel.label}</p>
                <p className="text-xs text-blue-700 font-mono">{channel.value}</p>
              </div>
              <a
                href={mailtoUrl}
                onClick={() => handleOpenChannel('email')}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-xl text-xs shadow-xs inline-flex items-center gap-2 flex-shrink-0 self-start sm:self-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span>Compose email ↗</span>
              </a>
            </div>
          )}

          {/* Case: Phone */}
          {channel?.type === 'phone' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold uppercase text-slate-600">Official Helpline</span>
                <p className="text-sm font-bold text-slate-900">{channel.label}</p>
                <p className="text-sm font-mono font-bold text-slate-900">{channel.value}</p>
              </div>
              <a
                href={`tel:${channel.value}`}
                onClick={() => handleOpenChannel('phone')}
                className="bg-slate-800 hover:bg-slate-900 text-white font-semibold px-5 py-2.5 rounded-xl text-xs shadow-xs inline-flex items-center gap-2 flex-shrink-0 self-start sm:self-auto"
              >
                <span>Call helpline 📞</span>
              </a>
            </div>
          )}

          {/* Generic fallback / unrouted options */}
          {draft.routing?.status === 'unrouted' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <p className="text-xs text-slate-700 font-semibold">
                Choose a verified statewide grievance channel:
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    handleOpenChannel('portal', 'https://e-nigam.punjab.gov.in/LGContact/ContactUs')
                  }
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
                >
                  mSewa Grievance Portal ↗
                </a>
                <a
                  href="tel:180018000172"
                  onClick={() => handleOpenChannel('phone')}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
                >
                  Punjab LG Helpline (1800-1800-0172) 📞
                </a>
                <a
                  href="https://wa.me/918750975975"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleOpenChannel('whatsapp', 'https://wa.me/918750975975')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
                >
                  WhatsApp Grievance (87509-75975) 💬
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Form Filling Helper Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Form Filling Helper</h3>
            <p className="text-xs text-slate-500">
              Quickly copy details to paste into the official submission form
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
          <h3 className="text-base font-bold text-slate-900">Did you submit your complaint?</h3>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            After submitting through the official channel, return here to record your submission.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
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
