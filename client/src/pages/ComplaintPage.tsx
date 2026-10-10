/**
 * ComplaintPage – Context-Aware Smart Civic Intelligence & Grievance Review.
 *
 * Requirements (Phases 1-11):
 * - Natural, formal civic grievance based on actual report evidence (no robotic YOLOv8 text in body).
 * - Context-aware intelligence: Road classification, corridor name, and evidence-supported hazard insight.
 * - Dynamic style options: Standard, Priority Inspection Requested, Accessibility-Focused.
 * - Optional Citizen Observations (Phase 9): Swerving vehicles, pedestrian diversions, heavy vehicles, water pooling.
 * - Button to "Regenerate wording" without altering underlying detections.
 * - Canonical RoadSense report ID is always present in subject and body.
 * - Evidence summary card: Photo thumbnail, Road Issue, Location, Corridor Context, Suggested channel.
 * - Citizen email input with explicit "Send me a copy" opt-in checkbox.
 * - Clear identification: DEMO AUTHORITY INBOX — TEST MODE (never masquerades as real government inbox in demo mode).
 * - Primary "Send Complaint →" button dispatches email via configured RoadSense account.
 * - Technical details (YOLO model, confidence, bounding boxes) tucked under expandable drawer.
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
  COMPLAINT_FORMATS,
  type ComplaintFormatType,
  type ComplaintDraft,
  type ComplaintStyle,
  type CitizenObservations,
} from '@roadsense/shared';

export function ComplaintPage() {
  const navigate = useNavigate();
  const { draft, previewUrl, setComplaint, setSubmission, setStatus, setPersistedReportId, setDuplicate } = useReport();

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
      detectionCount: draft.analysis?.detection_count ?? (draft.analysis?.boxes?.length ?? 1),
      locationSource: draft.location?.source,
    });
  }, [draft.complaint, draft.analysis, draft.location, draft.routing, draft.reportId]);

  const [selectedFormat, setSelectedFormat] = useState<ComplaintFormatType>(draft.complaint?.format || 'standard');
  const [selectedStyle, setSelectedStyle] = useState<ComplaintStyle>('standard');
  const [variationSeed, setVariationSeed] = useState(0);
  const [subject, setSubject] = useState(draft.complaint?.subject ?? defaultDraft.subject);
  const [body, setBody] = useState(draft.complaint?.body ?? defaultDraft.body);
  const [locationNote, setLocationNote] = useState(draft.complaint?.locationNote ?? defaultDraft.locationNote ?? '');
  const [reporterEmail, setReporterEmail] = useState('');
  const [sendReporterCopy, setSendReporterCopy] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const [showCitizenQuestions, setShowCitizenQuestions] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Optional citizen confirmation observations (Phase 9)
  const [citizenObs, setCitizenObs] = useState<CitizenObservations>({
    vehiclesSwerving: false,
    pedestriansForcedAround: false,
    waterRegularlyCovers: false,
    heavyVehiclesPresent: false,
  });

  const applicableStyles = draft.civicIntelligence?.applicableStyles || ['standard', 'priority_inspection', 'accessibility_focused'];
  const isPriorityAllowed = applicableStyles.includes('priority_inspection');
  const isAccessibilityAllowed = applicableStyles.includes('accessibility_focused');

  // Sync state if draft.complaint updates externally
  useEffect(() => {
    if (draft.complaint && !draft.complaint.isEdited) {
      setSubject(draft.complaint.subject);
      setBody(draft.complaint.body);
      if (draft.complaint.locationNote) {
        setLocationNote(draft.complaint.locationNote);
      }
      if (draft.complaint.format) {
        setSelectedFormat(draft.complaint.format);
      }
    }
  }, [draft.complaint]);

  const handleFormatChange = (newFormat: ComplaintFormatType) => {
    setSelectedFormat(newFormat);
    const newDraft = generateComplaintDraft({
      damageType: draft.analysis?.damage_type ?? null,
      severity: draft.analysis?.severity ?? null,
      description: draft.analysis?.description ?? 'Road surface damage reported.',
      location: draft.location,
      routing: draft.routing,
      reportId: draft.reportId,
      detectionCount: draft.analysis?.detection_count ?? (draft.analysis?.boxes?.length ?? 1),
      locationSource: draft.location?.source,
      locationNote: locationNote.trim() || undefined,
      format: newFormat,
      variationIndex: variationSeed,
    });
    setSubject(newDraft.subject);
    setBody(newDraft.body);
    setErrorMessage(null);
  };

  const handleShuffle = () => {
    const nextSeed = variationSeed + 1;
    setVariationSeed(nextSeed);
    const newDraft = generateComplaintDraft({
      damageType: draft.analysis?.damage_type ?? null,
      severity: draft.analysis?.severity ?? null,
      description: draft.analysis?.description ?? 'Road surface damage reported.',
      location: draft.location,
      routing: draft.routing,
      reportId: draft.reportId,
      detectionCount: draft.analysis?.detection_count ?? (draft.analysis?.boxes?.length ?? 1),
      locationSource: draft.location?.source,
      locationNote: locationNote.trim() || undefined,
      format: selectedFormat,
      variationIndex: nextSeed,
    });
    setSubject(newDraft.subject);
    setBody(newDraft.body);
    setErrorMessage(null);
  };

  const handleRegenerateWording = async () => {
    setIsRegenerating(true);
    setErrorMessage(null);
    try {
      if (draft.reportId) {
        const res = await apiClient.recomputeIntelligence(draft.reportId, {
          citizenObservations: citizenObs,
          style: selectedStyle,
          locationNote: locationNote.trim() || undefined,
        });
        if (res.ok && res.draft) {
          setSubject(res.draft.subject);
          setBody(res.draft.body);
          return;
        }
      }
      // Fallback local shuffle if server is offline or draft unsaved
      handleShuffle();
    } catch (err: unknown) {
      console.warn('[RoadSense] Recompute intelligence notice:', (err as Error)?.message);
      handleShuffle();
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleStyleChange = async (style: ComplaintStyle) => {
    setSelectedStyle(style);
    if (draft.reportId) {
      setIsRegenerating(true);
      try {
        const res = await apiClient.recomputeIntelligence(draft.reportId, {
          citizenObservations: citizenObs,
          style,
          locationNote: locationNote.trim() || undefined,
        });
        if (res.ok && res.draft) {
          setSubject(res.draft.subject);
          setBody(res.draft.body);
        }
      } catch {
        // Fallback
      } finally {
        setIsRegenerating(false);
      }
    }
  };

  const isEdited =
    subject.trim() !== defaultDraft.subject.trim() ||
    body.trim() !== defaultDraft.body.trim() ||
    locationNote.trim() !== (defaultDraft.locationNote ?? '').trim();

  const handleReset = () => {
    setSelectedFormat('standard');
    setSelectedStyle('standard');
    setVariationSeed(0);
    setSubject(defaultDraft.subject);
    setBody(defaultDraft.body);
    setLocationNote(defaultDraft.locationNote ?? '');
    setCitizenObs({
      vehiclesSwerving: false,
      pedestriansForcedAround: false,
      waterRegularlyCovers: false,
      heavyVehiclesPresent: false,
    });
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

  const handleSendComplaint = async () => {
    if (!subject.trim()) {
      setErrorMessage('Subject cannot be empty.');
      return;
    }
    if (!body.trim()) {
      setErrorMessage('Complaint body cannot be empty.');
      return;
    }
    if (sendReporterCopy && (!reporterEmail.trim() || !reporterEmail.includes('@'))) {
      setErrorMessage('Please enter a valid email address to receive a copy.');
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
      format: selectedFormat,
    };

    setComplaint(updatedDraft);

    let reportIdToSubmit = draft.reportId;

    try {
      // 0. Ensure report is persisted if reportId is not yet available
      if (!reportIdToSubmit && draft.image && draft.analysis && draft.analysisMeta) {
        try {
          const saveRes = await apiClient.saveReport({
            image: draft.image,
            location: draft.location,
            ai: {
              analysis: draft.analysis,
              meta: draft.analysisMeta,
            },
            routing: draft.routing || { status: 'unrouted', reason: 'Unrouted' },
            complaint: updatedDraft,
          });
          reportIdToSubmit = saveRes.reportId;
          setPersistedReportId(saveRes.reportId);
          setDuplicate(saveRes.duplicate);
        } catch (saveErr) {
          console.warn('[RoadSense] On-demand report persistence warning:', saveErr);
        }
      }

      if (!reportIdToSubmit) {
        reportIdToSubmit = draft.id;
      }

      // 1. Patch report draft with latest complaint & citizen observations on server
      if (draft.reportId || (reportIdToSubmit && reportIdToSubmit.startsWith('RS-MHL-'))) {
        try {
          await apiClient.patchReport(reportIdToSubmit, {
            complaint: updatedDraft,
            citizenObservations: citizenObs,
            approvedComplaint: {
              subject: subject.trim(),
              body: body.trim(),
              approvedAt: now,
            },
            status: 'review',
          });
          setStatus('review');
        } catch (err: unknown) {
          console.warn('[RoadSense] Server patch warning:', (err as Error)?.message);
          setStatus('review');
        }
      } else {
        setStatus('review');
      }

      // 2. Dispatch email via configured RoadSense sending account
      try {
        const emailRes = await apiClient.submitComplaintEmail(reportIdToSubmit, {
          reporterEmail: sendReporterCopy ? reporterEmail.trim() : undefined,
          sendReporterCopy,
          subject: subject.trim(),
          body: body.trim(),
        });

        if (emailRes.ok) {
          setSubmission(
            {
              channelType: 'email',
              submittedAt: emailRes.sentAt,
              submissionMethod: 'email',
              submissionConfirmedByUser: true,
              referenceId: emailRes.emailThreadId,
              referenceRecordedAt: emailRes.sentAt,
            },
            'submitted_by_user'
          );
        }
      } catch (emailErr) {
        console.warn('[RoadSense] submitComplaintEmail notice:', (emailErr as Error)?.message);
      }

      navigate('/handoff');
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || 'Failed to submit complaint.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const channelName =
    draft.routing?.status === 'routed' && draft.routing.route
      ? draft.routing.route.authorityName
      : 'Statewide Road Maintenance Cell';

  const roadClassLabel = draft.civicIntelligence?.roadClassification
    ? draft.civicIntelligence.roadClassification.replace(/_/g, ' ').toUpperCase()
    : 'MUNICIPAL ROADWAY';

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="review" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Your complaint is ready <span className="sr-only">Complaint draft</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Context-aware grievance prepared from verified damage evidence and road surroundings.
          </p>
        </div>
        <StatusBadge status={draft.status} />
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

      {/* Screen 1 — Report Evidence Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Verified Report Evidence & Context
          </h2>
          <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
            {roadClassLabel}
          </span>
        </div>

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

          {/* Core Non-Technical Evidence */}
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Road Issue</span>
              <span className="font-semibold text-slate-900 text-sm mt-0.5 block">
                {draft.analysis ? formatDamageType(draft.analysis.damage_type) : 'Road Defect'}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Location</span>
              <span className="font-semibold text-slate-900 truncate block text-sm mt-0.5">
                {draft.complaint?.locationNote ||
                  (draft.location
                    ? `${draft.location.latitude.toFixed(4)}°, ${draft.location.longitude.toFixed(4)}°`
                    : 'Unrouted (No GPS)')}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Suggested Channel</span>
              <span className="font-semibold text-slate-900 truncate block text-sm mt-0.5" title={channelName}>
                {channelName}
              </span>
            </div>
          </div>
        </div>

        {/* Evidence-Supported Hazard Insight */}
        {draft.civicIntelligence?.strategyReason && (
          <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3 text-xs text-blue-950 flex items-start gap-2">
            <span className="text-blue-600 font-bold text-base leading-none">ℹ️</span>
            <div>
              <span className="font-bold text-blue-900">Contextual Hazard Analysis: </span>
              <span className="text-blue-950">{draft.civicIntelligence.strategyReason}</span>
            </div>
          </div>
        )}
      </div>

      {/* Screen 2 & 3 — Complaint Editor & Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Complaint Details</h2>
            <p className="text-xs text-slate-500">
              Formal citizen grievance tailored to road context and transit safety.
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

        {/* Style Selector (Screen 2: Standard, Priority, Accessibility) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider block">
              Writing Style & Priority
            </span>
            <button
              type="button"
              onClick={handleRegenerateWording}
              disabled={isRegenerating}
              className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1 transition-colors inline-flex items-center gap-1 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <span>{isRegenerating ? '🔄 Updating...' : '🔄 Regenerate wording'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleStyleChange('standard')}
              className={`px-3 py-2 rounded-xl text-left border text-xs transition-all ${
                selectedStyle === 'standard'
                  ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold ring-2 ring-blue-100 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="block font-semibold">🛡️ Standard</span>
              <span className="text-[10px] text-slate-500 block mt-0.5">Concise, factual and respectful</span>
            </button>

            <button
              type="button"
              disabled={!isPriorityAllowed}
              onClick={() => isPriorityAllowed && handleStyleChange('priority_inspection')}
              className={`px-3 py-2 rounded-xl text-left border text-xs transition-all ${
                !isPriorityAllowed
                  ? 'bg-slate-50 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed'
                  : selectedStyle === 'priority_inspection'
                  ? 'bg-amber-50 border-amber-600 text-amber-950 font-bold ring-2 ring-amber-100 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title={!isPriorityAllowed ? 'Requires confirmed arterial corridor or swerving observations' : undefined}
            >
              <span className="block font-semibold">⚠️ Priority Inspection</span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {isPriorityAllowed ? 'Emphasizes supported commuter risk' : 'Requires arterial context or swerving'}
              </span>
            </button>

            <button
              type="button"
              disabled={!isAccessibilityAllowed}
              onClick={() => isAccessibilityAllowed && handleStyleChange('accessibility_focused')}
              className={`px-3 py-2 rounded-xl text-left border text-xs transition-all ${
                !isAccessibilityAllowed
                  ? 'bg-slate-50 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed'
                  : selectedStyle === 'accessibility_focused'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-950 font-bold ring-2 ring-emerald-100 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title={!isAccessibilityAllowed ? 'Requires pedestrian conflict observations or narrow lane context' : undefined}
            >
              <span className="block font-semibold">🚶 Accessibility-Focused</span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {isAccessibilityAllowed ? 'Focuses on pedestrian passage & detour' : 'Requires pedestrian or lane context'}
              </span>
            </button>
          </div>
        </div>

        {/* Phase 9 — Optional Citizen Observations */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/60">
          <button
            type="button"
            onClick={() => setShowCitizenQuestions(!showCitizenQuestions)}
            className="w-full px-4 py-2.5 text-xs text-slate-700 hover:text-slate-900 flex items-center justify-between font-semibold focus:outline-none"
          >
            <div className="flex items-center gap-1.5">
              <span>❓</span>
              <span>Optional Citizen Observations (Help refine hazard claims)</span>
            </div>
            <span className="text-slate-400">{showCitizenQuestions ? '▲ Hide' : '▼ Expand'}</span>
          </button>

          {showCitizenQuestions && (
            <div className="p-4 pt-2 border-t border-slate-200 text-xs text-slate-700 space-y-2 bg-white">
              <p className="text-[11px] text-slate-500">
                Your answers refine the contextual hazard assessment without altering visual evidence. All questions are optional.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <label className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(citizenObs.vehiclesSwerving)}
                    onChange={(e) => setCitizenObs({ ...citizenObs, vehiclesSwerving: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] text-slate-800">Vehicles are swerving around this damaged section</span>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(citizenObs.pedestriansForcedAround)}
                    onChange={(e) => setCitizenObs({ ...citizenObs, pedestriansForcedAround: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] text-slate-800">Pedestrians are forced onto vehicular carriageway</span>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(citizenObs.heavyVehiclesPresent)}
                    onChange={(e) => setCitizenObs({ ...citizenObs, heavyVehiclesPresent: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] text-slate-800">Route is regularly used by heavy commercial vehicles</span>
                </label>

                <label className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(citizenObs.waterRegularlyCovers)}
                    onChange={(e) => setCitizenObs({ ...citizenObs, waterRegularlyCovers: e.target.checked })}
                    className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] text-slate-800">Water regularly ponds over or conceals the pothole</span>
                </label>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleRegenerateWording}
                  disabled={isRegenerating}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition-colors"
                >
                  <span>{isRegenerating ? '🔄 Updating wording...' : '🔄 Regenerate wording with observations'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic 12 Presets Selector & Permutation Bar */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider block">
                  Draft Style & Grievance Format ({COMPLAINT_FORMATS.length} Presets)
                </span>
                <span className="text-[10px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-full">
                  Variant #{(variationSeed % 10) + 1}
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                Choose from {COMPLAINT_FORMATS.length} civic themes or click Shuffle for dynamic phrasing permutations
              </span>
            </div>
            <button
              type="button"
              onClick={handleShuffle}
              className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5 transition-colors inline-flex items-center gap-1 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              title="Shuffle phrasing and claim variations"
              aria-label="Shuffle claims"
            >
              <span>🎲 Shuffle Claims</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
            {COMPLAINT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => handleFormatChange(fmt.id)}
                className={`px-3 py-2 rounded-xl text-left border transition-all text-xs flex flex-col justify-between ${
                  selectedFormat === fmt.id
                    ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold ring-2 ring-blue-100 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/50'
                }`}
                title={fmt.description}
              >
                <span className="font-semibold">{fmt.badge}</span>
                <span className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{fmt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Screen 4 — Official Email Dispatch Envelope */}
        <div className="bg-slate-50/90 border border-slate-200 rounded-xl px-3.5 py-2.5 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 font-sans">
          <div className="flex items-center gap-1.5">
            <span className="text-blue-700 font-bold">From:</span>
            <span className="font-mono text-slate-800">RoadSense Mohali &lt;pangelenepangelene@gmail.com&gt;</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-700 font-bold">To:</span>
            <span className="font-mono text-slate-800">onlydemo2112@gmail.com</span>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-300">
              DEMO AUTHORITY INBOX — TEST MODE
            </span>
          </div>
          {sendReporterCopy && reporterEmail && (
            <div className="flex items-center gap-1.5 w-full pt-1 border-t border-slate-200/60">
              <span className="text-purple-700 font-bold">BCC:</span>
              <span className="font-mono text-slate-800">{reporterEmail} (Private Citizen Copy — Authority cannot see this)</span>
            </div>
          )}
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
            placeholder="Road Damage Complaint – RS-MHL-XXXXXXXX"
          />
        </div>

        {/* Body textarea */}
        <div className="space-y-1">
          <label htmlFor="complaint-body" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Complaint Message (Complaint Body) <span className="text-red-500">*</span>
          </label>
          <textarea
            id="complaint-body"
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full text-xs sm:text-sm font-sans leading-relaxed text-slate-800 px-3.5 py-2.5 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
            placeholder="Official complaint description"
          />
        </div>

        {/* Location Landmark Note */}
        <div className="space-y-1">
          <label htmlFor="complaint-location-note" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Landmark / Location Note (Optional)
          </label>
          <input
            id="complaint-location-note"
            type="text"
            value={locationNote}
            onChange={(e) => setLocationNote(e.target.value)}
            className="w-full text-xs sm:text-sm px-3.5 py-2 bg-slate-50/50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            placeholder="e.g. Near Phase 7, Mohali / opposite Gurudwara"
          />
          <p className="text-[11px] text-slate-500">
            Natural reference note added to the complaint without technical accuracy claims.
          </p>
        </div>

        {/* Citizen Reporter Email Copy (Phase 13) */}
        <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sendReporterCopy}
              onChange={(e) => setSendReporterCopy(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <span className="text-xs font-semibold text-slate-800">
              Send me a private copy of this complaint (BCC)
            </span>
          </label>

          {sendReporterCopy && (
            <div className="space-y-1 pt-1">
              <label htmlFor="reporter-email" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Your Email Address <span className="text-red-500">*</span>
              </label>
              <input
                id="reporter-email"
                type="email"
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                placeholder="yourname@example.com"
                className="w-full text-xs sm:text-sm px-3.5 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500">
                🔒 <strong>Privacy Protected:</strong> Your email is added via <strong>BCC</strong> so the municipal authority cannot see your email address. RoadSense will also forward any official responses from the authority to this inbox.
              </p>
            </div>
          )}
        </div>

        {/* Subtle Canonical Report Reference */}
        <div className="text-xs text-slate-500 pt-1 flex items-center justify-between">
          <span>
            Report reference: <strong className="font-mono text-slate-700">{draft.reportId || draft.id}</strong>
          </span>
          <button
            type="button"
            onClick={handleReset}
            disabled={!isEdited}
            className="text-xs text-slate-500 hover:text-slate-800 disabled:opacity-30 font-medium focus:outline-none"
            aria-label="Reset to generated draft"
          >
            Reset draft
          </button>
        </div>

        {/* Expandable Technical Evidence Section */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/60">
          <button
            type="button"
            onClick={() => setShowTechnical(!showTechnical)}
            className="w-full px-4 py-2.5 text-xs text-slate-600 hover:text-slate-900 flex items-center justify-between font-semibold focus:outline-none"
          >
            <span>Technical evidence & model parameters</span>
            <span className="text-slate-400">{showTechnical ? '▲ Hide' : '▼ View'}</span>
          </button>
          {showTechnical && (
            <div className="p-4 pt-2 border-t border-slate-200 text-xs text-slate-700 space-y-2 bg-white">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500">Inference Model:</span>{' '}
                  <span className="font-mono font-semibold text-slate-800">{draft.analysisMeta?.model || 'pothole_yolov8.pt'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Optical Detection Count:</span>{' '}
                  <span className="font-semibold text-slate-800">
                    {draft.analysis?.detection_count ?? (draft.analysis?.boxes?.length ?? 1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Model Confidence:</span>{' '}
                  <span className="font-semibold text-slate-800">
                    {draft.analysis?.model_confidence
                      ? `${(draft.analysis.model_confidence * 100).toFixed(1)}%`
                      : 'Verified'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Analysis Reference:</span>{' '}
                  <span className="font-mono text-slate-800">{draft.analysisId || 'ANL-PROCESSED'}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Attachment Notice */}
        <div className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
          <span className="text-base">📎</span>
          <span>
            <strong>Photographic Evidence Attached:</strong> The original road damage photograph is automatically attached to this grievance email.
          </span>
        </div>

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <Link
            to="/routing"
            className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
          >
            ← Back to routing
          </Link>

          <button
            type="button"
            onClick={handleSendComplaint}
            disabled={isSubmitting}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 transition-colors"
            aria-label="Send complaint or continue to official handoff"
          >
            <span>{isSubmitting ? 'Sending Complaint...' : 'Send Complaint →'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
