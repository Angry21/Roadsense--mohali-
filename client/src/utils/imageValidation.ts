/**
 * Image Validation and Metadata Extraction.
 *
 * CRITICAL FULL-FRAME INVARIANT:
 * The image used by RoadSense's future AI pipeline must represent the complete
 * camera frame.
 * Under NO circumstances may the image be:
 * - cropped (centre-crop, edge crop, or road-only band)
 * - constrained to an ROI (Region of Interest)
 * - masked to suspected pothole/crack boundaries
 * - cropped via hidden CSS or canvas manipulations
 *
 * Allowed transformations:
 * - EXIF orientation correction
 * - normal image decoding for preview/transport
 * - safe downscaling/compression preserving the full aspect ratio and complete frame
 *
 * The original complete frame MUST remain available for analysis.
 */

import type { ImageEvidence } from '@roadsense/shared';

export const SUPPORTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB limit per backend config

export type ImageValidationSuccess = {
  valid: true;
  evidence: ImageEvidence;
};

export type ImageValidationFailure = {
  valid: false;
  code: 'IMG_REQUIRED' | 'IMG_INVALID' | 'IMG_TOO_LARGE';
  message: string;
};

export type ImageValidationResult = ImageValidationSuccess | ImageValidationFailure;

/**
 * Validates a road image file and extracts its metadata.
 * Returns structured validation result per docs/14_ERROR_CATALOG.md.
 */
export async function validateImage(file?: File | null): Promise<ImageValidationResult> {
  if (!file) {
    return {
      valid: false,
      code: 'IMG_REQUIRED',
      message: 'Please add a road photo.',
    };
  }

  // 1. Validate MIME type
  if (!SUPPORTED_MIME_TYPES.includes(file.type as SupportedMimeType)) {
    return {
      valid: false,
      code: 'IMG_INVALID',
      message: 'This image could not be read. Please provide a JPEG, PNG, or WebP photo.',
    };
  }

  // 2. Validate file size (max 10 MB)
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      code: 'IMG_TOO_LARGE',
      message: 'Image is too large. Maximum supported size is 10 MB.',
    };
  }

  // Check empty file
  if (file.size === 0) {
    return {
      valid: false,
      code: 'IMG_INVALID',
      message: 'This image could not be read. File is empty.',
    };
  }

  // 3. Attempt image decode to verify dimensions and integrity
  try {
    const { width, height } = await decodeImageDimensions(file);

    if (width <= 0 || height <= 0) {
      return {
        valid: false,
        code: 'IMG_INVALID',
        message: 'This image could not be read. Image dimensions are zero or invalid.',
      };
    }

    return {
      valid: true,
      evidence: {
        fileName: file.name,
        mimeType: file.type as SupportedMimeType,
        sizeBytes: file.size,
        width,
        height,
      },
    };
  } catch {
    return {
      valid: false,
      code: 'IMG_INVALID',
      message: 'This image could not be read. The file may be corrupt.',
    };
  }
}

/**
 * Decodes the image to read its natural width and height.
 * Guarantees NO cropping or pixel alterations occur during dimension extraction.
 */
export function decodeImageDimensions(
  file: File
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    // If URL.createObjectURL is supported (browser / jsdom with blob support)
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        URL.revokeObjectURL(url);
        resolve({ width, height });
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Image decoding failed.'));
      };

      img.src = url;
    } else {
      // Fallback using FileReader
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const width = img.naturalWidth || img.width;
          const height = img.naturalHeight || img.height;
          resolve({ width, height });
        };
        img.onerror = () => {
          reject(new Error('Image decoding failed.'));
        };
        img.src = reader.result as string;
      };
      reader.onerror = () => reject(new Error('File reading failed.'));
      reader.readAsDataURL(file);
    }
  });
}

/**
 * Format bytes into human-readable representation.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
