/**
 * ComplaintPage – Redesigned for civic grievance preparation.
 *
 * Implements structured complaint review:
 * - Structured evidence summary (Issue, Location, Photo thumbnail).
 * - Fully editable subject and body.
 * - Prominent citizen control notice: "You control what is submitted. Review the details before continuing."
 * - Form copy helper.
 * - Stepper indicator shows progress.
 */

import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';
import {
  generateComplaintDraft,
  formatDamageType,
  type ComplaintDraft,
} from '@roadsense/shared';

export function ComplaintPage() {
  const navigate = useNavigate();
  const { draft, previewUrl, setComplaint, setStatus } = useReport();

  // If accessed without an image, redirect back to capture
  useEffect(() => {
    if (!draft.image) {
      navigate('/capture', { replace: true });
    }
  }, [draft.image, navigate]);

  // Compute default draft if none exists yet
  const defaultDraft = useMemo<ComplaintDraft>(() => {
    if (draft.complaint) {
      return draft.complaint;
    }
    return generateComplaintDraft({
      damageType: draft.analysis?.damage_type ?? null,
      severity: draft.analysis?.severity ?? null,
      description: draft.analysis?.description ?? 'Road surface damage reported.',
      location: draft.location,
      routing: draft.routing,
      reportId: draft.reportId,
    });
  }, [draft.complaint, draft.analysis, draft.location, draft.routing, draft.reportId]);

  const [subject, setSubject] = useState(draft.complaint?.subject ?? defaultDraft.subject);
  const [body, setBody] = useState(draft.complaint?.body ?? defaultDraft.body);
  const [locationNote, setLocationNote] = useState(draft.complaint?.locationNote ?? defaultDraft.locationNote ?? '');
  const [isCopied, setIsCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync state if draft.complaint updates externally
  useEffect(() => {
    if (draft.complaint && !draft.complaint.isEdited) {
      setSubject(draft.complaint.subject);
      setBody(draft.complaint.body);
      if (draft.complaint.locationNote) {
        setLocationNote(draft.complaint.locationNote);
      }
    }
  }, [draft.complaint]);

  const isEdited =
    subject.trim() !== defaultDraft.subject.trim() ||
    body.trim() !== defaultDraft.body.trim() ||
    locationNote.trim() !== (defaultDraft.locationNote ?? '').trim();

  const handleReset = () => {
    setSubject(defaultDraft.subject);
    setBody(defaultDraft.body);
    setLocationNote(defaultDraft.locationNote ?? '');
    setErrorMessage(null);
  };

  const handleCopy = async () => {
    try {
      const fullText = `Subject: ${subject}\n\n${body}${locationNote ? `\n\nLocation Note:\n${locationNote}` : ''}`;
      await navigator.clipboard.writeText(fullText);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      setIsCopied(false);
    }
  };

  const handleContinue = async () => {
    if (!subject.trim()) {
      setErrorMessage('Subject cannot be empty.');
      return;
    }
    if (!body.trim()) {
      setErrorMessage('Complaint body cannot be empty.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    const now = new Date().toISOString();
    const updatedDraft: ComplaintDraft = {
      subject: subject.trim(),
      body: body.trim(),
      locationNote: locationNote.trim() || undefined,
      templateVersion: defaultDraft.templateVersion,
      generatedAt: defaultDraft.generatedAt,
      generatedByAI: true,
      isEdited,
      editedAt: isEdited ? now : undefined,
    };

    setComplaint(updatedDraft);

    if (draft.reportId) {
      try {
        await apiClient.patchReport(draft.reportId, {
          complaint: updatedDraft,
          status: 'review',
        });
        setStatus('review');
      } catch (err: unknown) {
        console.warn('[RoadSense] Failed to patch complaint draft on server:', (err as Error)?.message);
        setStatus('review');
      }
    } else {
      setStatus('review');
    }

    setIsSubmitting(false);
    navigate('/handoff');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="review" />

      {/* Screen Heading (Phase 18) */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Your complaint is ready <span className="sr-only">Complaint draft</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review the structured grievance text and edit as needed before submission
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Citizen Control Notice */}
      <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 text-xs sm:text-sm text-blue-950 flex items-start gap-2.5">
        <span className="text-blue-600 font-bold text-base" aria-hidden="true">ℹ</span>
        <div className="space-y-0.5">
          <p className="font-bold text-blue-900">You control what is submitted</p>
          <p className="text-blue-800/90 text-xs leading-relaxed">
            Review all details before continuing. RoadSense prepares the structured text, but you have full authority to modify any part before official submission.
          </p>
        </div>
      </div>

      {/* Duplicate warning banner */}
      {draft.duplicate?.isPossibleDuplicate && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-950 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-amber-900">
            <span aria-hidden="true">⚠</span>
            <span>Possible duplicate report detected</span>
          </div>
          <p>{draft.duplicate.reason}</p>
          <p className="text-amber-800">
            A similar issue was already recorded nearby. You may still review and submit this complaint if you believe it is distinct.
          </p>
        </div>
      )}

      {/* Structured Evidence Card with Photo Thumbnail */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <h2 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          Report Evidence Summary
        </h2>

        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {/* Photo Thumbnail */}
          {previewUrl && (
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-slate-950 overflow-hidden flex-shrink-0 border border-slate-200 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Evidence thumbnail"
                className="w-full h-full object-contain"
              />
            </div>
          )}

          {/* Structured Fields (Phase 3 & 18: No false severity claims) */}
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Road Issue</span>
              <span className="font-semibold text-slate-900 capitalize text-sm">
                {draft.analysis ? formatDamageType(draft.analysis.damage_type) : 'Pending'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Detection Confidence</span>
              <span className="font-semibold text-slate-900 text-sm">
                {draft.analysis?.model_confidence
                  ? `${Math.round(draft.analysis.model_confidence * 100)}%`
                  : draft.analysis?.boxes?.[0]?.confidence
                    ? `${Math.round(draft.analysis.boxes[0].confidence * 100)}%`
                    : 'Verified'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Suggested Channel</span>
              <span className="font-semibold text-slate-900 truncate block">
                {draft.routing?.status === 'routed' && draft.routing.route
                  ? draft.routing.route.authorityName
                  : 'Statewide Helpline / Generic'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Location</span>
              <span className="font-semibold text-slate-900 truncate block font-mono">
                {draft.location
                  ? `${draft.location.latitude.toFixed(4)}°, ${draft.location.longitude.toFixed(4)}°`
                  : 'Unrouted (No GPS)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Complaint Editor Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Complaint Details</h2>
            <p className="text-xs text-slate-500">
              Editable formal complaint draft ready for official handoff.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isEdited && (
              <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                Customized
              </span>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 transition-colors inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Copy complaint text to clipboard"
            >
              <span>{isCopied ? '✓ Copied!' : '📋 Copy text'}</span>
            </button>
          </div>
        </div>

        {/* Validation error */}
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900">
            ⚠ {errorMessage}
          </div>
        )}

        {/* Subject input */}
        <div className="space-y-1">
          <label htmlFor="complaint-subject" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Complaint Subject <span className="text-red-500">*</span>
          </label>
          <input
            id="complaint-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full text-sm font-semibold text-slate-900 px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
            placeholder="Grievance subject"
          />
        </div>

        {/* Body textarea */}
        <div className="space-y-1">
          <label htmlFor="complaint-body" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Complaint Body <span className="text-red-500">*</span>
          </label>
          <textarea
            id="complaint-body"
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full text-xs sm:text-sm font-mono leading-relaxed text-slate-800 px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
            placeholder="Official complaint description"
          />
        </div>

        {/* Location Landmark Note */}
        <div className="space-y-1">
          <label htmlFor="complaint-location-note" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Additional Landmark / Location Note (Optional)
          </label>
          <input
            id="complaint-location-note"
            type="text"
            value={locationNote}
            onChange={(e) => setLocationNote(e.target.value)}
            className="w-full text-xs sm:text-sm px-3.5 py-2 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            placeholder="e.g. Near Phase 7 market entry / opposite Gurudwara"
          />
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isEdited}
            className="text-xs text-slate-600 hover:text-slate-900 disabled:opacity-40 font-medium py-2 px-2 focus:outline-none"
            aria-label="Reset to generated draft"
          >
            Reset to generated draft
          </button>

          <button
            type="button"
            onClick={handleContinue}
            disabled={isSubmitting}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 transition-colors"
            aria-label="Continue to official handoff"
          >
            <span>Continue to submission →</span>
          </button>
        </div>
      </div>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/routing"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to routing
        </Link>
      </div>
    </div>
  );
}
