/**
 * ComplaintPage – Milestone 6.
 *
 * Displays and allows user editing of the civic complaint draft.
 *
 * CRITICAL INVARIANTS:
 * - Deterministic, neutral wording: no claims of legal road ownership.
 * - Does NOT submit government complaints.
 * - Allows full editing by the user before handoff.
 * - Copy to clipboard helper for manual portal submission.
 */

import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  generateComplaintDraft,
  formatDamageType,
  formatSeverity,
  type ComplaintDraft,
} from '@roadsense/shared';

export function ComplaintPage() {
  const navigate = useNavigate();
  const { draft, setComplaint, setStatus } = useReport();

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
      // Fallback for clipboard failure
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

    // If report is persisted in database, sync to backend
    if (draft.reportId) {
      try {
        await apiClient.patchReport(draft.reportId, {
          complaint: updatedDraft,
          status: 'review',
        });
        setStatus('review');
      } catch (err: unknown) {
        console.warn('[RoadSense] Failed to patch complaint draft on server:', (err as Error)?.message);
        // Fail-safe: continue locally so student workflow does not block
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
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Complaint draft</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Review and edit the civic complaint before proceeding to official handoff
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Duplicate warning banner */}
      {draft.duplicate?.isPossibleDuplicate && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <span aria-hidden="true">⚠</span>
            <span>Possible duplicate report detected</span>
          </div>
          <p>{draft.duplicate.reason}</p>
          <p className="text-amber-800">
            A similar issue was already recorded nearby. You may still review and submit this complaint if you believe it is distinct.
          </p>
        </div>
      )}

      {/* Unrouted guidance banner */}
      {draft.routing?.status === 'unrouted' && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <span aria-hidden="true">ℹ</span>
            <span>Unrouted location template</span>
          </div>
          <p>
            This location falls outside the supported municipal boundary or has no GPS attached. This neutral complaint template is formatted for general citizen grievance portals or helpline calls.
          </p>
        </div>
      )}

      {/* Evidence Summary Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-3">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
          Report Evidence Summary
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <span className="text-xs text-gray-500 block">Damage Type</span>
            <span className="font-medium capitalize text-gray-900">
              {draft.analysis ? formatDamageType(draft.analysis.damage_type) : 'Pending'}
            </span>
          </div>
          <div>
            <span className="text-xs text-gray-500 block">Severity</span>
            <span className="font-medium capitalize text-gray-900">
              {draft.analysis ? formatSeverity(draft.analysis.severity) : 'Pending'}
            </span>
          </div>
          <div>
            <span className="text-xs text-gray-500 block">Suggested Channel</span>
            <span className="font-medium text-gray-900 truncate block">
              {draft.routing?.status === 'routed' && draft.routing.route
                ? draft.routing.route.authorityName
                : 'Statewide Helpline / Generic'}
            </span>
          </div>
        </div>

        {draft.location && (
          <div className="text-xs text-gray-500 pt-1 border-t border-gray-100 flex items-center justify-between">
            <span>
              GPS: {draft.location.latitude.toFixed(6)}°, {draft.location.longitude.toFixed(6)}°
            </span>
            <span>Accuracy: ±{Math.round(draft.location.accuracyMeters)}m</span>
          </div>
        )}
      </div>

      {/* Complaint Editor Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">Civic Complaint Text</h2>
            <p className="text-xs text-gray-500">
              You can edit any portion before copying or opening the official channel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isEdited && (
              <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Customized
              </span>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 transition-colors inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Copy complaint text to clipboard"
            >
              <span>{isCopied ? '✓ Copied!' : '📋 Copy text'}</span>
            </button>
          </div>
        </div>

        {/* Validation error */}
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800">
            ⚠ {errorMessage}
          </div>
        )}

        {/* Subject field */}
        <div className="space-y-1">
          <label htmlFor="complaint-subject" className="block text-xs font-semibold text-gray-700 uppercase">
            Complaint Subject <span className="text-red-500">*</span>
          </label>
          <input
            id="complaint-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full text-sm font-medium px-3.5 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="Grievance subject"
          />
        </div>

        {/* Body field */}
        <div className="space-y-1">
          <label htmlFor="complaint-body" className="block text-xs font-semibold text-gray-700 uppercase">
            Complaint Body <span className="text-red-500">*</span>
          </label>
          <textarea
            id="complaint-body"
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full text-sm font-mono leading-relaxed px-3.5 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="Official complaint description"
          />
        </div>

        {/* Optional Location Note */}
        <div className="space-y-1">
          <label htmlFor="complaint-location-note" className="block text-xs font-semibold text-gray-700 uppercase">
            Additional Landmark / Location Note (Optional)
          </label>
          <input
            id="complaint-location-note"
            type="text"
            value={locationNote}
            onChange={(e) => setLocationNote(e.target.value)}
            className="w-full text-sm px-3.5 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="e.g. Near Phase 7 market entry / opposite Gurudwara"
          />
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isEdited}
            className="text-xs text-gray-600 hover:text-gray-900 disabled:opacity-40 disabled:hover:text-gray-600 font-medium py-2 px-2 focus:outline-none"
          >
            Reset to generated draft
          </button>

          <button
            type="button"
            onClick={handleContinue}
            disabled={isSubmitting}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50"
            aria-label="Continue to official handoff"
          >
            <span>Continue to official handoff →</span>
          </button>
        </div>
      </div>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/routing"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to routing
        </Link>
      </div>
    </div>
  );
}
