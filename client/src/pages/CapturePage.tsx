/**
 * CapturePage – Milestone 2.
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

    // Reset input value so selecting the same file again triggers onChange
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
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Capture road photo</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Step 1 · Full camera frame is preserved for evidence
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Validation Error banner */}
      {validationError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-lg p-4 text-sm text-red-800 flex items-start gap-2"
        >
          <span className="text-red-600 font-bold" aria-hidden="true">
            ✕
          </span>
          <div>
            <p className="font-semibold">Unable to use photo</p>
            <p className="mt-0.5">{validationError}</p>
          </div>
        </div>
      )}

      {/* Hidden file inputs: one for standard picker, one with camera capture attribute */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
        id="file-upload-input"
        aria-label="Upload road damage image from device"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        id="camera-capture-input"
        aria-label="Take road damage photo with device camera"
      />

      {/* Main capture area / preview */}
      {!previewUrl ? (
        <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center bg-white space-y-5 hover:border-blue-400 transition-colors">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center text-3xl mx-auto">
            📷
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-800">
              Provide a clear photo of the road damage
            </h2>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              Please include the surrounding road surface for context. The complete
              camera frame is sent to ensure accurate assessment.
            </p>
          </div>

          {/* Action buttons for mobile camera vs gallery upload */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              disabled={isValidating}
              onClick={() => cameraInputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-5 py-2.5 rounded-lg text-sm shadow-sm flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              aria-label="Take photo using camera"
            >
              <span>📸</span>
              <span>Take photo</span>
            </button>

            <button
              type="button"
              disabled={isValidating}
              onClick={() => fileInputRef.current?.click()}
              className="bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-800 font-medium px-5 py-2.5 rounded-lg text-sm border border-gray-300 flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              aria-label="Upload photo from device gallery or files"
            >
              <span>📁</span>
              <span>Choose from files</span>
            </button>
          </div>

          <p className="text-xs text-gray-400 pt-2">
            Supported: JPEG, PNG, WebP · Up to 10 MB
          </p>

          {isValidating && (
            <p className="text-sm text-blue-600 font-medium animate-pulse">
              Validating image integrity…
            </p>
          )}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 shadow-sm">
          {/* Complete Full-Frame Preview */}
          <div className="relative bg-gray-950 rounded-lg overflow-hidden flex items-center justify-center min-h-[260px] max-h-[460px]">
            <img
              src={previewUrl}
              alt="Captured road photo full-frame preview"
              className="w-full h-auto max-h-[460px] object-contain"
              data-testid="evidence-image-preview"
            />
            <div className="absolute top-2 left-2 bg-black/70 backdrop-blur text-white text-xs px-2.5 py-1 rounded">
              Full-frame evidence
            </div>
          </div>

          {/* Evidence metadata */}
          {draft.image && (
            <div
              className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-gray-50 rounded-lg p-3 text-xs text-gray-600"
              aria-label="Image metadata"
            >
              <div>
                <span className="font-semibold text-gray-700 block">Dimensions</span>
                <span>
                  {draft.image.width} × {draft.image.height} px
                </span>
              </div>
              <div>
                <span className="font-semibold text-gray-700 block">File size</span>
                <span>{formatBytes(draft.image.sizeBytes)}</span>
              </div>
              <div>
                <span className="font-semibold text-gray-700 block">Format</span>
                <span className="uppercase">{draft.image.mimeType.replace('image/', '')}</span>
              </div>
            </div>
          )}

          {/* EXIF GPS status indicator */}
          {draft.image && (
            draft.location?.source === 'exif' ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs text-emerald-800 flex items-center gap-2">
                <span className="text-sm">📍</span>
                <span>
                  <strong>Photo GPS detected:</strong> {draft.location.latitude.toFixed(4)}°, {draft.location.longitude.toFixed(4)}°
                  {draft.location.altitudeMeters ? ` · Alt: ${draft.location.altitudeMeters}m` : ''}
                </span>
              </div>
            ) : (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-2.5 text-xs text-blue-800 flex items-center gap-2">
                <span className="text-sm">ℹ️</span>
                <span>No GPS metadata in photo · Location will be resolved in next step</span>
              </div>
            )
          )}

          {/* Retake / Remove buttons */}
          <div className="flex items-center justify-between pt-1 border-t border-gray-100">
            <button
              type="button"
              onClick={handleRemove}
              className="text-red-600 hover:text-red-800 text-sm font-medium py-1.5 px-3 rounded hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              aria-label="Remove selected photo"
            >
              ✕ Remove photo
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-gray-700 hover:text-gray-900 text-sm font-medium py-1.5 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Replace photo with a different one"
            >
              🔄 Change photo
            </button>
          </div>
        </div>
      )}

      {/* Navigation buttons */}
      <div className="flex items-center justify-between pt-4">
        <Link
          to="/"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to home
        </Link>

        <button
          type="button"
          disabled={!previewUrl || !draft.image}
          onClick={handleContinue}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          aria-label="Continue to location step"
        >
          Analyze road damage →
        </button>
      </div>
    </div>
  );
}
