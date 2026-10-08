/**
 * ReferencePage – Redesigned for official tracking ID recording.
 *
 * CRITICAL CIVIC INVARIANTS:
 * - RoadSense NEVER invents or generates fake government reference IDs.
 * - Reference ID is entered solely by the user from external acknowledgement (SMS, email, portal screen).
 * - User may skip recording if they did not receive a reference ID.
 */

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';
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
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="submit" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Report recorded <span className="sr-only">Record reference ID</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add your official complaint or reference ID to keep track of government action
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Submission Confirmation Pill */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs sm:text-sm text-emerald-950 flex items-center gap-3 shadow-xs">
        <span className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-base" aria-hidden="true">
          ✓
        </span>
        <div>
          <p className="font-bold text-emerald-900">Complaint submitted by you</p>
          <p className="text-emerald-800 text-xs mt-0.5">
            Your grievance has been handed off to the responsible municipal or state authority.
          </p>
        </div>
      </div>

      {/* Form Card */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900">
            ⚠ {errorMessage}
          </div>
        )}

        {/* Reference ID input */}
        <div className="space-y-1">
          <label htmlFor="reference-id" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Official Reference / Complaint ID <span className="text-red-500">*</span>
          </label>
          <input
            id="reference-id"
            type="text"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            className="w-full text-base font-mono font-bold text-slate-900 px-4 py-3 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
            placeholder="e.g. MC-MHL-2026-8941 or PB-LG-2026-58213"
            autoFocus
          />
          <p className="text-[11px] text-slate-400">
            Enter the exact reference code provided on the confirmation screen or via SMS.
          </p>
        </div>

        {/* Submission method selector */}
        <div className="space-y-1">
          <label htmlFor="submission-method" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Submission Method Used
          </label>
          <select
            id="submission-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as SubmissionMethod)}
            className="w-full text-xs sm:text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white text-slate-800"
          >
            {SUBMISSION_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs text-slate-600 hover:text-slate-900 font-semibold py-2 px-2 focus:outline-none"
          >
            Skip for now (No ID received)
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 transition-colors"
            aria-label="Save reference ID"
          >
            <span>Save Reference ID →</span>
          </button>
        </div>
      </form>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/handoff"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to official handoff
        </Link>
      </div>
    </div>
  );
}
