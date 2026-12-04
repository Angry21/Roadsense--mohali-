/**
 * AnalysisPage – Redesigned for production civic AI defect inspection.
 *
 * Implements real-time AI road damage classification:
 * - Runs real local YOLOv8 pothole detection model.
 * - Displays uncropped full-frame image with SVG bounding box overlays.
 * - Shows detection count, class label, and model detection confidence.
 * - Academic disclaimer clarifies confidence vs civil structural severity.
 * - Stepper indicator shows progress.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';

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

  // Redirect to capture if accessed directly without an image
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
      setAnalysis(response.analysis, response.meta, response.imageId);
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

  // Reset auto-trigger guard whenever the underlying image file changes
  useEffect(() => {
    hasAutoTriggeredRef.current = false;
  }, [imageFile]);

  // Auto-trigger analysis once on arrival if not yet analysed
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

  const detectionCount = draft.analysis?.detection_count ?? (draft.analysis?.boxes?.length ?? 0);
  const rawConfidence = draft.analysis?.model_confidence ?? draft.analysis?.boxes?.[0]?.confidence;
  const detectionConfidencePct = rawConfidence !== undefined && rawConfidence !== null
    ? Math.round(rawConfidence * 100)
    : null;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="analysis" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {isLoading
              ? 'Analyzing road condition…'
              : draft.analysis?.assessment === 'damaged'
                ? detectionCount > 1
                  ? `${detectionCount} potholes detected`
                  : 'Pothole detected'
                : 'AI damage assessment'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Visible road surface evaluation · Analyzed on complete uncropped camera frame
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Full-Frame Evidence with YOLO Bounding Box Overlay */}
      {previewUrl && draft.image && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="relative bg-slate-950 flex items-center justify-center max-h-[480px] overflow-hidden">
            <div className="relative inline-block max-w-full max-h-[480px]">
              <img
                src={previewUrl}
                alt="Road damage evidence with detections"
                className="w-full h-auto max-h-[480px] object-contain block"
                data-testid="analysis-evidence-preview"
              />
              {/* Responsive SVG Bounding Box Overlay */}
              {draft.analysis?.boxes && draft.analysis.boxes.length > 0 && draft.image.width > 0 && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox={`0 0 ${draft.image.width} ${draft.image.height}`}
                  preserveAspectRatio="none"
                >
                  {draft.analysis.boxes.map((box, i) => {
                    const bw = Math.max(12, box.x2 - box.x1);
                    const bh = Math.max(12, box.y2 - box.y1);
                    const badgeWidth = Math.min(bw, Math.round(draft.image!.width * 0.28));
                    const badgeHeight = Math.max(20, Math.round(draft.image!.height * 0.038));
                    const fontSize = Math.max(12, Math.round(draft.image!.height * 0.024));
                    return (
                      <g key={i}>
                        <rect
                          x={box.x1}
                          y={box.y1}
                          width={bw}
                          height={bh}
                          fill="rgba(239, 68, 68, 0.18)"
                          stroke="#ef4444"
                          strokeWidth={Math.max(3, Math.round(draft.image!.width / 240))}
                          rx="4"
                        />
                        <rect
                          x={box.x1}
                          y={Math.max(0, box.y1 - badgeHeight)}
                          width={badgeWidth}
                          height={badgeHeight}
                          fill="#ef4444"
                          rx="4"
                        />
                        <text
                          x={box.x1 + 6}
                          y={Math.max(badgeHeight - 5, box.y1 - 5)}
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

          {/* Evidence Meta and Detection Pill Bar */}
          <div className="p-3.5 bg-slate-50 border-t border-slate-200 text-xs flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2.5 text-slate-600 font-medium font-mono">
              <span className="font-sans font-semibold text-slate-800">{draft.image.fileName}</span>
              <span>·</span>
              <span>{draft.image.width} × {draft.image.height} px</span>
              <span>·</span>
              <span className="uppercase">{draft.image.mimeType.replace('image/', '')}</span>
            </div>

            {draft.analysis?.assessment === 'damaged' && (
              <div className="flex items-center gap-2">
                <span className="bg-red-100 text-red-800 font-bold px-2.5 py-0.5 rounded-full text-xs border border-red-200">
                  🎯 {detectionCount} {detectionCount === 1 ? 'pothole' : 'potholes'} detected
                </span>
                <span className="text-slate-600 font-semibold text-xs">
                  {detectionConfidencePct}% detection confidence
                </span>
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
          className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4 shadow-xs"
        >
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-800">
              Analysing road condition…
            </h2>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Running local YOLOv8 neural network. The uncropped camera frame is evaluated for surface distress.
            </p>
          </div>
        </div>
      )}

      {/* Error state */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-4 text-sm"
        >
          <div className="flex items-start gap-3">
            <span className="text-red-600 text-xl font-bold" aria-hidden="true">
              ⚠️
            </span>
            <div className="space-y-1">
              <h2 className="font-bold text-red-900 text-base">
                Analysis could not be completed
              </h2>
              <p className="text-xs text-red-800">{errorMessage}</p>
              {errorCode && (
                <p className="text-[11px] text-red-600 font-mono">Reference code: {errorCode}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-2.5 rounded-xl text-xs shadow-xs focus:outline-none"
              aria-label="Retry AI analysis"
            >
              🔄 Try again
            </button>
            <button
              type="button"
              onClick={handleRetake}
              className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300"
              aria-label="Retake road photo"
            >
              Retake photo
            </button>
          </div>
        </div>
      )}

      {/* Simplified Validated Results Card (Phase 17) */}
      {!isLoading && draft.analysis && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                {draft.analysis.assessment === 'damaged' ? '⚠️' : '✅'}
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                {draft.analysis.assessment === 'damaged'
                  ? 'Road damage detected – Pothole'
                  : 'No significant damage detected'}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {draft.analysis.severity && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  Severity: {draft.analysis.severity}
                </span>
              )}
              {detectionConfidencePct !== null && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                  {detectionConfidencePct}% detection confidence
                </span>
              )}
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap gap-3 items-center">
            <Link
              to="/location"
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Continue to routing and location"
            >
              <span>Continue to routing & location →</span>
            </Link>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 shadow-xs focus:outline-none"
              aria-label="Re-analyze image"
            >
              Re-analyze
            </button>

            <button
              type="button"
              onClick={handleRetake}
              className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-3 py-2.5 rounded-xl hover:bg-slate-100"
              aria-label="Retake photo"
            >
              Retake photo
            </button>
          </div>

          {/* Detection & Assessment Details */}
          <div className="space-y-3 pt-1">
            {draft.analysis.description && (
              <div>
                <span className="text-[11px] font-bold text-slate-700 block">Assessment Observation</span>
                <p className="text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs mt-1 leading-relaxed">
                  {draft.analysis.description}
                </p>
              </div>
            )}

            {draft.analysis.reason && (
              <div>
                <span className="text-[11px] font-bold text-slate-700 block">Identified Condition</span>
                <p className="text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs mt-1 leading-relaxed">
                  {draft.analysis.reason}
                </p>
              </div>
            )}
          </div>

          {/* Collapsible Technical Details (Phase 17) */}
          <details className="group border border-slate-200 rounded-xl overflow-hidden bg-slate-50/70 text-xs">
            <summary className="p-3 font-semibold text-slate-700 cursor-pointer select-none flex items-center justify-between hover:bg-slate-100 transition-colors">
              <span className="flex items-center gap-1.5">
                <span>⚙️</span> Technical detection details
              </span>
              <span className="text-slate-400 group-open:rotate-180 transition-transform">▼</span>
            </summary>

            <div className="p-4 pt-2 border-t border-slate-200 space-y-3 text-slate-600">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Model</span>
                  <span className="font-mono text-slate-800 font-semibold text-xs">
                    {draft.analysisMeta?.model || 'pothole_yolov8.pt'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Task</span>
                  <span className="font-semibold text-slate-800 text-xs">Object Detection</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Detected Class</span>
                  <span className="font-semibold text-slate-800 text-xs capitalize">
                    {draft.analysis.damage_type || 'pothole'}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 italic leading-relaxed">
                Detection confidence indicates how strongly the model identifies an optical pothole. It is not a measure of civil structural severity.
              </p>
            </div>
          </details>
        </div>
      )}

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/capture"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to photo capture
        </Link>
      </div>
    </div>
  );
}
