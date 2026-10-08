/**
 * ReferencePage – Milestone 6.
 *
 * Recording citizen complaint reference / tracking ID.
 *
 * CRITICAL CIVIC INVARIANTS:
 * - RoadSense NEVER invents or generates fake government reference IDs.
 * - Reference ID is provided solely by the user from external acknowledgement (SMS, email, portal screen).
 * - User may skip recording if they did not receive a reference ID.
 */

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import type { SubmissionMethod } from '@roadsense/shared';

const SUBMISSION_METHODS: { value: SubmissionMethod; label: string }[] = [
  { value: 'portal', label: 'Government Web Portal' },
  { value: 'email', label: 'Official Email' },
  { value: 'phone', label: 'Helpline Call' },
  { value: 'whatsapp', label: 'Official WhatsApp' },
  { value: 'other', label: 'Other Channel' },
];

export function ReferencePage() {
  const navigate = useNavigate();
  const { draft, setSubmission, setStatus } = useReport();

  const [referenceId, setReferenceId] = useState(draft.submission?.referenceId || '');
  const [method, setMethod] = useState<SubmissionMethod>(
    draft.submission?.submissionMethod || 'portal'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = referenceId.trim();

    if (!cleanId) {
      setErrorMessage('Please enter a valid reference or complaint ID, or choose Skip.');
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);

    const now = new Date().toISOString();
    const submissionUpdate = {
      referenceId: cleanId,
      referenceRecordedAt: now,
      submissionMethod: method,
    };

    setSubmission(submissionUpdate, 'reference_recorded');

    if (draft.reportId) {
      try {
        await apiClient.patchReport(draft.reportId, {
          status: 'reference_recorded',
          submission: submissionUpdate,
        });
        setStatus('reference_recorded');
      } catch (err: unknown) {
        console.warn('[RoadSense] Server patch reference_recorded failed:', (err as Error)?.message);
        setStatus('reference_recorded');
      }
    } else {
      setStatus('reference_recorded');
    }

    setIsSaving(false);
    navigate('/history');
  };

  const handleSkip = () => {
    navigate('/history');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Record reference ID</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Keep track of the official government tracking number
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Guidance Note */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 space-y-1">
        <div className="flex items-center gap-1.5 font-bold">
          <span aria-hidden="true">🔖</span>
          <span>Official Tracking Number</span>
        </div>
        <p>
          Most government portals and helplines provide a ticket, grievance, or reference number (via SMS, confirmation page, or email). Storing this ID allows you to follow up on the status later.
        </p>
      </div>

      {/* Form Card */}
      <form onSubmit={handleSave} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800">
            ⚠ {errorMessage}
          </div>
        )}

        {/* Reference ID input */}
        <div className="space-y-1">
          <label htmlFor="reference-id" className="block text-xs font-semibold text-gray-700 uppercase">
            Official Reference / Complaint ID <span className="text-red-500">*</span>
          </label>
          <input
            id="reference-id"
            type="text"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            className="w-full text-base font-mono font-medium px-3.5 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="e.g. MC-MHL-2026-8941 or PB-LG-2026-58213"
            autoFocus
          />
          <p className="text-[11px] text-gray-400">
            Enter the exact reference code provided by the portal or SMS.
          </p>
        </div>

        {/* Submission method selector */}
        <div className="space-y-1">
          <label htmlFor="submission-method" className="block text-xs font-semibold text-gray-700 uppercase">
            Submission Method Used
          </label>
          <select
            id="submission-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as SubmissionMethod)}
            className="w-full text-sm px-3.5 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
          >
            {SUBMISSION_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs text-gray-600 hover:text-gray-900 font-medium py-2 px-2 focus:outline-none"
          >
            Skip for now (No ID received)
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50"
            aria-label="Save reference ID"
          >
            <span>Save reference ID →</span>
          </button>
        </div>
      </form>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/handoff"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to official handoff
        </Link>
      </div>
    </div>
  );
}
