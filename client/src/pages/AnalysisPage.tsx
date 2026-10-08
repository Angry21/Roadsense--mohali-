/**
 * AnalysisPage – Milestone 3 & Demonstration Hardening.
 *
 * Implements real-time AI road damage classification:
 * - Runs real local YOLOv8 pothole detection model.
 * - Displays uncropped image with bounding box overlay for detected potholes.
 * - Shows detection count and model confidence clearly differentiated from damage severity.
 * - Steps: Image -> Immediate Damage Analysis -> Location Resolution.
 * - Transitions report state:
 *     (image_ready | location_ready | unrouted) -> analysing -> analysed
 *     or on failure: analysing -> needs_review
 * - Prevents duplicate requests.
 * - Next step continues to /location for GPS / Map pin / unrouted resolution.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';

export function AnalysisPage() {
  const navigate = useNavigate();
  const {
    draft,
    imageFile,
    previewUrl,
    startAnalysis,
    setAnalysis,
    markAnalysisFailed,
  } = useReport();

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const requestInFlightRef = useRef(false);

  // If accessed directly without an image, return to capture
  useEffect(() => {
    if (!imageFile && !draft.image) {
      navigate('/capture', { replace: true });
    }
  }, [imageFile, draft.image, navigate]);

  const executeAnalysis = useCallback(async () => {
    if (!imageFile || requestInFlightRef.current) return;

    requestInFlightRef.current = true;
    setIsLoading(true);
    setErrorMessage(null);
    setErrorCode(null);

    startAnalysis();

    try {
      const response = await apiClient.analyze(imageFile, draft.id);
      setAnalysis(response.analysis, response.meta);
      setIsLoading(false);
      requestInFlightRef.current = false;
    } catch (err: unknown) {
      setIsLoading(false);
      requestInFlightRef.current = false;
      markAnalysisFailed();

      if (err instanceof ApiClientError) {
        setErrorCode(err.code);
        setErrorMessage(err.message);
      } else {
        setErrorCode('AI_UNAVAILABLE');
        setErrorMessage((err as Error)?.message || 'AI vision analysis failed.');
      }
    }
  }, [imageFile, draft.id, startAnalysis, setAnalysis, markAnalysisFailed]);

  const hasAutoTriggeredRef = useRef(false);

  // Trigger analysis once on initial arrival if not yet analysed
  useEffect(() => {
    if (
      imageFile &&
      !draft.analysis &&
      !hasAutoTriggeredRef.current &&
      (draft.status === 'image_ready' || draft.status === 'location_ready' || draft.status === 'unrouted')
    ) {
      hasAutoTriggeredRef.current = true;
      void executeAnalysis();
    }
  }, [imageFile, draft.analysis, draft.status, executeAnalysis]);

  const handleRetry = () => {
    void executeAnalysis();
  };

  const handleRetake = () => {
    navigate('/capture');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI damage assessment</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Visible road surface evaluation · Analyzed on complete camera frame
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Full-Frame Evidence with Bounding Box Overlay */}
      {previewUrl && draft.image && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <div className="relative bg-gray-950 flex items-center justify-center max-h-[480px] overflow-hidden">
            <div className="relative inline-block max-w-full max-h-[480px]">
              <img
                src={previewUrl}
                alt="Road damage evidence with detections"
                className="w-full h-auto max-h-[480px] object-contain block"
                data-testid="analysis-evidence-preview"
              />
              {/* SVG Bounding Box Overlay */}
              {draft.analysis?.boxes && draft.analysis.boxes.length > 0 && draft.image.width > 0 && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox={`0 0 ${draft.image.width} ${draft.image.height}`}
                  preserveAspectRatio="none"
                >
                  {draft.analysis.boxes.map((box, i) => {
                    const bw = Math.max(10, box.x2 - box.x1);
                    const bh = Math.max(10, box.y2 - box.y1);
                    const badgeWidth = Math.min(bw, Math.round(draft.image!.width * 0.28));
                    const badgeHeight = Math.max(18, Math.round(draft.image!.height * 0.038));
                    const fontSize = Math.max(11, Math.round(draft.image!.height * 0.024));
                    return (
                      <g key={i}>
                        <rect
                          x={box.x1}
                          y={box.y1}
                          width={bw}
                          height={bh}
                          fill="rgba(239, 68, 68, 0.2)"
                          stroke="#ef4444"
                          strokeWidth={Math.max(3, Math.round(draft.image!.width / 250))}
                          rx="4"
                        />
                        <rect
                          x={box.x1}
                          y={Math.max(0, box.y1 - badgeHeight)}
                          width={badgeWidth}
                          height={badgeHeight}
                          fill="#ef4444"
                          rx="3"
                        />
                        <text
                          x={box.x1 + 6}
                          y={Math.max(badgeHeight - 4, box.y1 - 4)}
                          fill="#ffffff"
                          fontSize={fontSize}
                          fontWeight="bold"
                          fontFamily="system-ui, sans-serif"
                        >
                          {box.class} {Math.round(box.confidence * 100)}%
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>

          {/* Evidence Metadata & Detection Summary Bar */}
          <div className="p-3 bg-gray-50 border-t border-gray-200 text-xs flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-gray-800">{draft.image.fileName}</span>
              <span className="text-gray-500">{draft.image.width} × {draft.image.height} px</span>
              <span className="text-gray-500 uppercase">{draft.image.mimeType.replace('image/', '')}</span>
            </div>
            {draft.analysis?.detection_count !== undefined && (
              <div className="flex items-center gap-2">
                <span className="bg-red-100 text-red-800 font-bold px-2.5 py-0.5 rounded-full">
                  🎯 {draft.analysis.detection_count} {draft.analysis.detection_count === 1 ? 'pothole' : 'potholes'} detected
                </span>
                {draft.analysis.model_confidence !== undefined && (
                  <span className="text-gray-600 font-medium">
                    ({Math.round(draft.analysis.model_confidence * 100)}% confidence)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white border border-gray-200 rounded-xl p-8 text-center space-y-4 shadow-sm"
        >
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-800">
              Analysing road condition…
            </h2>
            <p className="text-sm text-gray-500">
              Running local YOLOv8 road defect detection. The full uncropped frame is evaluated.
            </p>
          </div>
        </div>
      )}

      {/* Error state */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-xl p-6 space-y-4 text-sm"
        >
          <div className="flex items-start gap-3">
            <span className="text-red-600 text-xl font-bold" aria-hidden="true">
              ⚠️
            </span>
            <div className="space-y-1">
              <h2 className="font-semibold text-red-900 text-base">
                Analysis could not be completed
              </h2>
              <p className="text-red-800">{errorMessage}</p>
              {errorCode && (
                <p className="text-xs text-red-600 font-mono">Error code: {errorCode}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-red-600 hover:bg-red-700 text-white font-medium px-5 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              aria-label="Retry AI analysis"
            >
              🔄 Try again
            </button>
            <button
              type="button"
              onClick={handleRetake}
              className="bg-white hover:bg-gray-100 text-gray-800 font-medium px-4 py-2.5 rounded-lg text-sm border border-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Retake road photo"
            >
              Retake photo
            </button>
          </div>
        </div>
      )}

      {/* Validated Analysis Result */}
      {!isLoading && draft.analysis && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                {draft.analysis.assessment === 'damaged'
                  ? '⚠️'
                  : draft.analysis.assessment === 'undamaged'
                    ? '✅'
                    : '🔍'}
              </span>
              <h2 className="text-lg font-bold text-gray-900 capitalize">
                {draft.analysis.assessment === 'damaged'
                  ? 'Road damage detected'
                  : draft.analysis.assessment === 'undamaged'
                    ? 'No significant damage detected'
                    : 'Assessment needs review'}
              </h2>
            </div>
            {draft.analysis.severity && (
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full uppercase ${
                  draft.analysis.severity === 'high'
                    ? 'bg-red-100 text-red-800'
                    : draft.analysis.severity === 'medium'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-100 text-blue-800'
                }`}
              >
                Severity: {draft.analysis.severity}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-gray-500 block uppercase font-medium">Damage Type</span>
              <span className="text-gray-900 font-medium capitalize">
                {draft.analysis.damage_type ? draft.analysis.damage_type.replace('_', ' ') : 'None'}
              </span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block uppercase font-medium">Image Quality</span>
              <span className="text-gray-900 font-medium capitalize">
                {draft.analysis.image_quality}
              </span>
            </div>
          </div>

          <div className="space-y-1 text-sm">
            <span className="text-xs text-gray-500 block uppercase font-medium">Description</span>
            <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
              {draft.analysis.description}
            </p>
          </div>

          <div className="space-y-1 text-sm">
            <span className="text-xs text-gray-500 block uppercase font-medium">Visible Reason</span>
            <p className="text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs">
              {draft.analysis.reason}
            </p>
          </div>

          {/* Honest Confidence vs Severity Disclaimer Banner */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-start gap-2">
            <span className="text-blue-600 font-bold text-sm">ℹ️</span>
            <div>
              <strong>Academic note on model confidence:</strong>
              <p className="mt-0.5 text-blue-800">
                Detection confidence reflects the model’s visual certainty that a pothole is present in the uncropped frame. It is distinct from physical road damage severity.
              </p>
            </div>
          </div>

          {/* Model and schema metadata */}
          {draft.analysisMeta && (
            <div className="text-xs border-t border-gray-100 pt-3 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded font-medium ${
                    draft.analysisMeta.provider === 'local-yolo'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : draft.analysisMeta.provider === 'mock'
                        ? 'bg-purple-100 text-purple-800 border border-purple-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'
                  }`}
                >
                  {draft.analysisMeta.provider === 'local-yolo'
                    ? '🎯 Real Local YOLOv8 Pothole Detection'
                    : draft.analysisMeta.provider === 'mock'
                      ? '⚡ Demo Mode (Mock Vision)'
                      : `☁ Live Vision API (${draft.analysisMeta.provider})`}
                </span>
                <span className="text-gray-600 font-mono">
                  {draft.analysisMeta.model}
                </span>
              </div>
              <div className="text-gray-400 space-x-2">
                <span>Schema v{draft.analysisMeta.schemaVersion}</span>
                <span>·</span>
                <span>Prompt v{draft.analysisMeta.promptVersion}</span>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/location"
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              aria-label="Continue to location and routing"
            >
              <span>Continue to location & routing →</span>
              <span className="sr-only">Continue to routing</span>
            </Link>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2.5 rounded-lg text-sm border border-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Re-analyze image"
            >
              Re-analyze
            </button>

            <button
              type="button"
              onClick={handleRetake}
              className="text-gray-600 hover:text-gray-900 text-sm font-medium px-3 py-2.5 rounded hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Retake photo"
            >
              Retake photo
            </button>
          </div>
        </div>
      )}

      {/* Back navigation */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/capture"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to photo capture
        </Link>
      </div>
    </div>
  );
}
