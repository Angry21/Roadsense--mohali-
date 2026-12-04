/**
 * HistoryPage (Public Pothole Library) – Anonymized public road damage & repair tracker for Mohali.
 *
 * PRIVACY & ACCOUNTABILITY INVARIANTS:
 * - 100% Anonymous Public Feed: Never displays reporter emails or device installation IDs.
 * - Citizen/public users CANNOT close or mark a pothole fixed from the UI.
 * - Reports transition to `resolved` ONLY after an official municipal authority email reply passes
 *   all 4 server-side gates (unique SHA-256, mandatory EXIF GPS <= 20m, 0 YOLOv8 cavities).
 * - Before & After repair photographs render side-by-side for verified resolved reports.
 * - Duplicate warnings are explicitly labeled "Possible duplicate", NEVER "Confirmed duplicate".
 * - Route information is labeled "Suggested complaint channel", NEVER "Road owner".
 */

import { FormEvent, useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import type { ReportHistoryItem, RejectedResolutionAttempt } from '@roadsense/shared';

const MOHALI_AREA_CHIPS = [
  { label: 'All Areas', value: '' },
  { label: 'Sector 70', value: 'Sector 70' },
  { label: 'Phase 7', value: 'Phase 7' },
  { label: 'Airport Road PR-7', value: 'Airport Road' },
] as const;

function EvidenceImage({
  imageId,
  alt,
  className,
  fallbackText,
  fallbackClassName,
}: {
  imageId?: string;
  alt: string;
  className: string;
  fallbackText: string;
  fallbackClassName: string;
}) {
  const [hasError, setHasError] = useState(false);

  if (!imageId || hasError) {
    return (
      <div className={fallbackClassName}>
        <span>{fallbackText}</span>
      </div>
    );
  }

  return (
    <img
      src={`/api/images/${imageId}`}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setHasError(true)}
    />
  );
}

function RejectedEvidencePhoto({
  attempt,
  reportId,
}: {
  attempt: RejectedResolutionAttempt;
  reportId: string;
}) {
  const [hasError, setHasError] = useState(false);
  const [dims, setDims] = useState<{ w: number; h: number }>({
    w: attempt.width || 0,
    h: attempt.height || 0,
  });

  const boxes = attempt.boxes || [];
  const hasBoxes = boxes.length > 0 && dims.w > 0 && dims.h > 0;

  let overlayLabel = `✕ REJECTED: ${attempt.rejectedCode}`;
  if (attempt.rejectedCode === 'RESIDUAL_DAMAGE_DETECTED' && attempt.potholesDetected) {
    const pct = attempt.confidence != null ? `${(attempt.confidence * 100).toFixed(1)}%` : '';
    overlayLabel = `✕ ${attempt.potholesDetected} Residual Pothole${attempt.potholesDetected > 1 ? 's' : ''} Still Visible${pct ? ` (${pct})` : ''}`;
  } else if (attempt.rejectedCode === 'AUTHORITY_LOCATION_MISMATCH' && attempt.distanceMeters != null) {
    overlayLabel = `✕ GPS Mismatch: ${attempt.distanceMeters}m away (max 20m)`;
  } else if (attempt.rejectedCode === 'AUTHORITY_EXIF_REQUIRED') {
    overlayLabel = '✕ Rejected: Missing EXIF GPS';
  } else if (attempt.rejectedCode === 'IDENTICAL_EVIDENCE_REJECTED') {
    overlayLabel = '✕ Rejected: Reused Before-Photo';
  }

  return (
    <div className="bg-rose-50/80 border-2 border-rose-300 rounded-xl p-4 text-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">🚨</span>
          <div>
            <span className="font-bold text-rose-950 block">
              Authority Closure Photo Rejected — Ticket Remains Open
            </span>
            <span className="font-mono text-[10px] text-rose-800">
              {attempt.rejectedCode} • {attempt.fileName}
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 font-bold text-[11px] bg-rose-600 text-white px-2.5 py-0.5 rounded-full">
          <span>✕</span> Verification Failed
        </span>
      </div>

      {/* Annotated Photo Itself with Error Overlay + YOLOv8 Bounding Boxes */}
      <div className="relative rounded-lg overflow-hidden border-2 border-rose-500 bg-slate-900/5">
        {attempt.imageId && !hasError ? (
          <div className="relative w-full">
            <img
              src={`/api/images/${attempt.imageId}`}
              alt={`Rejected after-repair evidence for ${reportId}`}
              className="w-full h-auto max-h-72 object-contain block mx-auto bg-slate-950/5"
              loading="lazy"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              onError={() => setHasError(true)}
            />
            {hasBoxes && (
              <svg
                data-testid={`rejected-boxes-svg-${reportId}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox={`0 0 ${dims.w} ${dims.h}`}
                preserveAspectRatio="xMidYMid meet"
              >
                {boxes.map((box, i) => {
                  const bw = Math.max(12, box.x2 - box.x1);
                  const bh = Math.max(12, box.y2 - box.y1);
                  const badgeW = Math.max(bw, Math.round(dims.w * 0.24));
                  const badgeH = Math.max(24, Math.round(dims.h * 0.045));
                  const fontSize = Math.max(14, Math.round(dims.h * 0.028));
                  return (
                    <g key={i}>
                      <rect
                        x={box.x1}
                        y={box.y1}
                        width={bw}
                        height={bh}
                        fill="rgba(239, 68, 68, 0.24)"
                        stroke="#ef4444"
                        strokeWidth={Math.max(4, Math.round(dims.w / 220))}
                        rx="6"
                      />
                      <rect
                        x={box.x1}
                        y={Math.max(0, box.y1 - badgeH)}
                        width={badgeW}
                        height={badgeH}
                        fill="#dc2626"
                        rx="4"
                      />
                      <text
                        x={box.x1 + 8}
                        y={Math.max(badgeH - 6, box.y1 - 6)}
                        fill="#ffffff"
                        fontSize={fontSize}
                        fontWeight="bold"
                        fontFamily="system-ui, sans-serif"
                      >
                        {box.class || 'pothole'} {Math.round(box.confidence * 1000) / 10}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        ) : (
          <div className="h-32 flex items-center justify-center text-rose-800 bg-rose-50 px-4 text-center">
            {attempt.fileName}
          </div>
        )}

        {/* Prominent Error Overlay Banner on the Photo Itself */}
        <div className="bg-rose-700/95 text-white px-3 py-2 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2">
          <span>{overlayLabel}</span>
          {attempt.inspectedAt && (
            <span className="font-mono text-[10px] opacity-90">
              {new Date(attempt.inspectedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          )}
        </div>
      </div>

      <p className="text-[11px] text-rose-950 font-medium bg-white/80 border border-rose-200 rounded-lg p-2.5">
        {attempt.rejectedReason}
      </p>
    </div>
  );
}

export function HistoryPage() {
  const [reports, setReports] = useState<ReportHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // ─── Public Library Filters ──────────────────────────────────────────────────
  const [areaInput, setAreaInput] = useState('');
  const [appliedArea, setAppliedArea] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');

  const fetchReports = useCallback(async (areaValue = appliedArea, statusValue = statusFilter) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiClient.getReports({
        area: areaValue || undefined,
        status: statusValue,
      });
      setReports(res.reports);
      setIsLoading(false);
    } catch (err: unknown) {
      setIsLoading(false);
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage((err as Error)?.message || 'Failed to load Public Pothole Library.');
      }
    }
  }, [appliedArea, statusFilter]);

  useEffect(() => {
    void fetchReports(appliedArea, statusFilter);
  }, [fetchReports, appliedArea, statusFilter]);

  const handleAreaSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedArea(areaInput.trim());
  };

  const handleAreaChipClick = (areaVal: string) => {
    setAreaInput(areaVal);
    setAppliedArea(areaVal);
  };

  const handleSyncReplies = async () => {
    setActionLoading('sync');
    try {
      await apiClient.syncReplies();
      await fetchReports(appliedArea, statusFilter);
    } catch (err) {
      console.error('Failed to sync replies:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedReportId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Public Pothole Library
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Verified road damage reports &amp; repairs across Mohali (100% anonymous, zero citizen PII)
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

      {/* Authority-Only Verification Notice */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-2xl px-4 py-3 text-xs text-blue-950 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span aria-hidden="true">🛡</span>
          <span>
            <strong>Authority-Only Verification:</strong> Public users cannot mark potholes fixed. Reports close strictly via authority email replies passing SHA-256, EXIF GPS (≤ 20m), and 0-cavity YOLOv8 inspection.
          </span>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
        <form onSubmit={handleAreaSearchSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
            placeholder="Filter by Mohali area, sector, road, or report ID (e.g. Sector 70, Phase 7, Airport Road)"
            aria-label="Filter reports by Mohali area"
            className="flex-1 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2 rounded-xl text-xs transition-colors"
            >
              Filter Area
            </button>
            {(appliedArea || areaInput || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setAreaInput('');
                  setAppliedArea('');
                  setStatusFilter('all');
                }}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-2 rounded-xl text-xs transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          {/* Quick Area Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick Mohali area filters">
            {MOHALI_AREA_CHIPS.map((chip) => {
              const active = appliedArea.toLowerCase() === chip.value.toLowerCase();
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleAreaChipClick(chip.value)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Open vs Fixed Status Filter */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl" role="group" aria-label="Filter by status">
            {([
              { id: 'all', label: 'All' },
              { id: 'open', label: 'Open' },
              { id: 'resolved', label: 'Fixed / Resolved' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-xs"
        >
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-semibold">Loading Public Pothole Library…</p>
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
              <p className="font-bold">Unable to load Public Pothole Library</p>
              <p className="mt-0.5 text-xs text-red-800">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchReports(appliedArea, statusFilter)}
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
              {appliedArea || statusFilter !== 'all'
                ? 'No public road damage reports match your current Mohali area or status filter.'
                : 'No public road damage reports have been submitted to Mohali RoadSense yet.'}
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

            const hasResolution = Boolean(report.resolution?.afterPhoto);
            const areaDisplay =
              report.areaLabel || report.roadName || report.complaint?.locationNote;

            return (
              <div
                key={report.reportId}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 hover:border-slate-300 transition-colors"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {report.reportId}
                      </span>
                      {areaDisplay && (
                        <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-semibold border border-slate-200">
                          📍 {areaDisplay}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 block mt-0.5">
                      {createdDateFormatted}
                    </span>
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
                      {report.ai.damageType
                        ? report.ai.damageType.replace(/_/g, ' ')
                        : report.ai.assessment === 'damaged'
                          ? 'Pothole / Road Damage'
                          : 'None detected'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-500 block uppercase font-bold">Detection Confidence</span>
                    <span className="font-semibold capitalize text-slate-900 text-sm mt-0.5 block">
                      {report.ai.modelConfidence != null
                        ? `${(report.ai.modelConfidence * 100).toFixed(1)}%`
                        : report.ai.detectionCount && report.ai.detectionCount > 0
                          ? `${report.ai.detectionCount} detected`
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

                {/* Photographic Evidence: Side-by-Side Before & After for Resolved Reports, or Before Photo */}
                {(hasResolution && report.resolution) ? (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 text-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/60 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base" aria-hidden="true">🛠</span>
                        <div>
                          <span className="font-bold text-slate-900 text-xs block">
                            Verified Before &amp; After Repair Proof
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {report.resolution.resolutionId} • Authority Email Verified
                          </span>
                        </div>
                      </div>

                      <div>
                        {report.resolution.verificationStatus === 'verified' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-xs bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-300">
                            <span>✓</span> Fixed / Verified Resolved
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

                    {/* Side-by-side Before & After Photos */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3 rounded-lg border border-emerald-200/50">
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                          Before Repair (Citizen Damage Report)
                        </span>
                        <EvidenceImage
                          imageId={report.imageId}
                          alt={`Before repair road damage for ${report.reportId}`}
                          className="w-full h-40 object-cover rounded-lg border border-slate-200 bg-slate-100"
                          fallbackText="Original damage photo preview unavailable (text-only seed or archived file)"
                          fallbackClassName="h-24 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-[11px] text-slate-500 px-3 text-center"
                        />
                        <p className="text-[10px] text-slate-500 capitalize">
                          Detected: {report.ai.damageType ? report.ai.damageType.replace(/_/g, ' ') : 'Pothole'}
                        </p>
                      </div>

                      <div className="space-y-1.5 border-t sm:border-t-0 sm:border-l border-slate-100 pt-2 sm:pt-0 sm:pl-3">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          After Repair (Verified Authority Photo)
                        </span>
                        <EvidenceImage
                          imageId={report.resolution.afterPhoto?.imageId}
                          alt={`Verified after repair photo for ${report.reportId}`}
                          className="w-full h-40 object-cover rounded-lg border border-emerald-200 bg-slate-100"
                          fallbackText={report.resolution.afterPhoto?.fileName || 'After-repair photo archived'}
                          fallbackClassName="h-24 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[11px] text-emerald-800 px-3 text-center"
                        />
                        {report.resolution.afterPhoto?.fileName && (
                          <p className="font-medium text-slate-900 text-[11px] truncate">
                            {report.resolution.afterPhoto.fileName}
                          </p>
                        )}
                        {report.resolution.afterPhoto?.sha256 && (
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
                          <span className="font-semibold text-slate-900">EXIF GPS Proximity Gate:</span>
                          <span
                            className={
                              report.resolution.location.distanceFromOriginalMeters > 20
                                ? 'text-rose-700 font-bold'
                                : 'text-emerald-800 font-bold'
                            }
                          >
                            {report.resolution.location.distanceFromOriginalMeters.toFixed(1)}m from original report (≤ 20m verified)
                          </span>
                        </div>
                      )}

                      {report.resolution.opticalInspection && (
                        <div>
                          <span className="font-semibold text-slate-900 block">YOLOv8 Post-Repair Check:</span>
                          <p className="mt-0.5 text-slate-600 leading-relaxed">
                            {report.resolution.opticalInspection.summary}
                          </p>
                        </div>
                      )}

                      {report.resolution.notes && (
                        <div>
                          <span className="font-semibold text-slate-900">Repair Notes:</span>{' '}
                          <span>{report.resolution.notes}</span>
                        </div>
                      )}

                      {report.resolution.verificationStatus === 'verified' && (
                        <div className="mt-1 pt-1.5 border-t border-emerald-200/50 text-emerald-950">
                          <span className="font-bold">Verified By:</span> {report.resolution.verifiedBy} •{' '}
                          <span>{report.resolution.verificationNotes}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (report.imageId || report.rejectedResolution) ? (
                  <div className="space-y-3">
                    {report.imageId && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3">
                        <EvidenceImage
                          imageId={report.imageId}
                          alt={`Reported road damage photo for ${report.reportId}`}
                          className="w-24 h-18 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-100"
                          fallbackText="Photo archived"
                          fallbackClassName="w-24 h-18 rounded-lg bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center text-[10px] text-slate-500 text-center px-1"
                        />
                        <div className="text-xs text-slate-600 space-y-0.5">
                          <span className="font-bold text-slate-900 block">Before-Repair Damage Photo</span>
                          <span>
                            {report.rejectedResolution
                              ? 'Ticket remains open — latest authority repair photo failed automated verification below.'
                              : 'Awaiting verified municipal repair & after-repair photo via authority email.'}
                          </span>
                        </div>
                      </div>
                    )}
                    {report.rejectedResolution && (
                      <RejectedEvidencePhoto
                        attempt={report.rejectedResolution}
                        reportId={report.reportId}
                      />
                    )}
                  </div>
                ) : null}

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
                        <span>✓</span> <span>Authority response received</span>
                      </div>
                    ) : report.emailTrace?.status === 'EMAIL_SENT' ? (
                      <div className="flex items-center gap-1.5 text-amber-800 font-semibold">
                        <span>○</span> <span>Awaiting response</span>
                      </div>
                    ) : null}
                    {report.status === 'resolved' && (
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold col-span-2 sm:col-span-1">
                        <span>✓</span> <span>Verified Fixed (PII purged)</span>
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

                    {/* Anonymous Email Trace Details (Zero PII) */}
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
                          <div className="sm:col-span-2 text-slate-500">
                            Reporter Identity:{' '}
                            <span className="font-semibold text-emerald-800">
                              {report.status === 'resolved'
                                ? 'Anonymous (reporter email permanently purged on closure)'
                                : 'Protected (citizen email hidden from public library)'}
                            </span>
                          </div>
                        </div>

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
                            {report.emailTrace.sendReporterCopy && (
                              <div className="mt-2 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-2.5">
                                <span className="font-bold text-emerald-800">
                                  ✓ Notification privately forwarded to anonymous reporter
                                </span>
                                {report.status === 'resolved' && (
                                  <span className="block text-[10px] text-emerald-700 mt-0.5">
                                    Reporter email PII has been purged from the stored database record.
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 font-medium">
                            Authority Inbox Sync:
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleSyncReplies()}
                            disabled={actionLoading === 'sync'}
                            className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-semibold px-2.5 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1 disabled:opacity-50"
                            title="Check authority inbox for incoming replies"
                          >
                            <span>{actionLoading === 'sync' ? 'Syncing…' : '🔄 Sync Replies'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Resolution Audit Trail */}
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
    </div>
  );
}
