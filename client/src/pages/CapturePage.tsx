/**
 * CapturePage – Redesigned for mobile-first evidence capture.
 *
 * CRITICAL FULL-FRAME INVARIANT:
 * The image captured and selected here represents the COMPLETE camera frame.
 * NO crop (center-crop, boundary crop, ROI, or masked region) is performed
 * on the preview or on the underlying file data.
 * The preview explicitly employs `object-contain` to show the entire frame
 * without visual clipping or loss of contextual evidence.
 */

import React, { useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { parseExifGps, type LocationEvidence } from '@roadsense/shared';
import { useReport } from '../context/ReportContext';
import { validateImage, formatBytes } from '../utils/imageValidation';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';

export function CapturePage() {
  const navigate = useNavigate();
  const { draft, previewUrl, setImage, removeImage } = useReport();

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsValidating(true);
    setValidationError(null);

    const result = await validateImage(file);
    setIsValidating(false);

    if (result.valid) {
      let exifLocation: LocationEvidence | null = null;
      if (typeof file.arrayBuffer === 'function') {
        try {
          const buffer = await file.arrayBuffer();
          const parsed = parseExifGps(buffer);
          if (parsed.hasGps && parsed.latitude !== null && parsed.longitude !== null) {
            exifLocation = {
              latitude: parsed.latitude,
              longitude: parsed.longitude,
              accuracyMeters: 10,
              capturedAt: parsed.capturedAt || new Date().toISOString(),
              source: 'exif',
              altitudeMeters: parsed.altitudeMeters ?? undefined,
            };
          }
        } catch (err) {
          console.warn('EXIF GPS extraction error (non-fatal):', err);
        }
      }

      setImage(file, result.evidence, exifLocation);
      setValidationError(null);
    } else {
      setValidationError(result.message);
    }

    // Reset input value so re-selecting the same file triggers onChange
    event.target.value = '';
  };

  const handleRemove = () => {
    removeImage();
    setValidationError(null);
  };

  const handleContinue = () => {
    if (draft.image && previewUrl) {
      navigate('/analysis');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="photo" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Capture road photo: damage evidence
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Take or upload a clear photo showing the road and surrounding context.
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Validation Error Banner */}
      {validationError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-900 flex items-start gap-2.5"
        >
          <span className="text-red-600 font-bold text-base" aria-hidden="true">
            ✕
          </span>
          <div>
            <p className="font-semibold">Unable to use photo</p>
            <p className="mt-0.5 text-xs text-red-800">{validationError}</p>
          </div>
        </div>
      )}

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
        id="file-upload-input"
        aria-label="Upload photo from device gallery or files"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        id="camera-capture-input"
        aria-label="Take photo using camera"
      />

      {/* Upload State / Empty State */}
      {!previewUrl ? (
        <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 sm:p-12 text-center bg-white space-y-6 hover:border-blue-400 transition-colors shadow-xs">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center text-3xl mx-auto shadow-xs">
            📷
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">
              Provide a clear photo of the road damage
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Please include the surrounding road surface for context. The complete camera frame is preserved to provide admissible municipal evidence.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              disabled={isValidating}
              onClick={() => cameraInputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-xl text-sm shadow-xs flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
              aria-label="Take photo using camera"
            >
              <span>📸</span>
              <span>Take photo</span>
            </button>

            <button
              type="button"
              disabled={isValidating}
              onClick={() => fileInputRef.current?.click()}
              className="bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 font-semibold px-6 py-3 rounded-xl text-sm border border-slate-300 shadow-xs flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
              aria-label="Upload photo from device gallery or files"
            >
              <span>📁</span>
              <span>Choose from files</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 pt-1">
            JPEG, PNG, WebP · Up to 10 MB · Uncropped full-frame capture
          </p>

          {isValidating && (
            <p className="text-xs text-blue-600 font-semibold animate-pulse">
              Validating photo integrity…
            </p>
          )}
        </div>
      ) : (
        /* Image Selected State */
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
          {/* Visual Focus: Full-Frame Preview */}
          <div className="relative bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center min-h-[280px] max-h-[480px] border border-slate-900">
            <img
              src={previewUrl}
              alt="Captured road photo full-frame preview"
              className="w-full h-auto max-h-[480px] object-contain"
              data-testid="evidence-image-preview"
            />
            <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-sm text-white text-[11px] font-semibold px-2.5 py-1 rounded-md border border-white/10">
              Full-frame evidence (Uncropped)
            </div>
          </div>

          {/* Compact Evidence Metadata */}
          {draft.image && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-600 font-medium"
              aria-label="Image metadata"
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800">{draft.image.fileName}</span>
              </div>
              <div className="flex items-center gap-4 text-slate-500 font-mono">
                <span>{draft.image.width} × {draft.image.height} px</span>
                <span>{formatBytes(draft.image.sizeBytes)}</span>
                <span className="uppercase font-sans font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {draft.image.mimeType.replace('image/', '')}
                </span>
              </div>
            </div>
          )}

          {/* GPS Status Indicator */}
          {draft.image && (
            draft.location?.source === 'exif' ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-center gap-2">
                <span className="text-base" aria-hidden="true">✓</span>
                <span className="font-medium">
                  <strong>Location found in photo:</strong> {draft.location.latitude.toFixed(6)}°, {draft.location.longitude.toFixed(6)}°
                  {draft.location.altitudeMeters ? ` · Alt: ${draft.location.altitudeMeters}m` : ''}
                </span>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 flex items-center gap-2">
                <span className="text-base" aria-hidden="true">📍</span>
                <span>
                  <strong>Photo location not available.</strong> You can add the location after analyzing the image.
                </span>
              </div>
            )
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleRemove}
              className="text-red-600 hover:text-red-800 text-xs font-semibold py-1.5 px-2.5 rounded-lg hover:bg-red-50 focus:outline-none"
              aria-label="Remove selected photo"
            >
              ✕ Remove photo
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-1.5 px-2.5 rounded-lg hover:bg-slate-100 focus:outline-none"
              aria-label="Replace photo with a different one"
            >
              🔄 Change photo
            </button>
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100 focus:outline-none"
        >
          ← Back to home
        </Link>

        <button
          type="button"
          disabled={!previewUrl || !draft.image}
          onClick={handleContinue}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-label="Continue to location step"
        >
          Analyze Road Damage →
        </button>
      </div>
    </div>
  );
}
