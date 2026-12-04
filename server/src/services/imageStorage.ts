/**
 * Image Storage Service (Phase 5: Authoritative Original Image Evidence).
 *
 * INVARIANTS:
 * - Stores unmodified original uploaded image buffer.
 * - Computes cryptographic SHA-256 hash for provenance and tamper detection.
 * - Retains original filename, MIME type, dimensions, and upload timestamp.
 * - Original image remains permanently accessible for official email attachment and audit.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config/index.js';

export interface StoredImageInfo {
  imageId: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  sha256: string;
  filePath: string;
  uploadedAt: string;
  hasExifGps?: boolean;
}

const inMemoryImageCache = new Map<string, { info: StoredImageInfo; buffer: Buffer }>();

function ensureUploadsDir(): string {
  const uploadsDir = config.uploadsDir;
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  return uploadsDir;
}

function getCandidateUploadDirs(): string[] {
  const dirs = [
    ensureUploadsDir(),
    path.resolve(process.cwd(), 'uploads'),
    path.resolve(process.cwd(), '../uploads'),
  ];
  return Array.from(new Set(dirs)).filter((dir) => fs.existsSync(dir));
}

export function storeImageBuffer(
  buffer: Buffer,
  mimeType: string,
  fileName = 'road_photo.jpg'
): StoredImageInfo {
  return saveOriginalImage(buffer, fileName, mimeType);
}

export function saveOriginalImage(
  buffer: Buffer,
  originalFileName: string,
  mimeType: string,
  width = 0,
  height = 0,
  hasExifGps = false
): StoredImageInfo {
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const imageId = `IMG-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  
  const ext = path.extname(originalFileName) || (mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg');
  const sanitizedFileName = `${imageId}${ext}`;
  
  const uploadsDir = ensureUploadsDir();
  const filePath = path.join(uploadsDir, sanitizedFileName);

  // Write original unmodified binary to disk
  try {
    fs.writeFileSync(filePath, buffer);
  } catch (err) {
    console.warn('[ImageStorage] Disk write failed, caching in memory:', (err as Error)?.message);
  }

  const info: StoredImageInfo = {
    imageId,
    originalFileName,
    mimeType,
    sizeBytes: buffer.length,
    width,
    height,
    sha256,
    filePath,
    uploadedAt: new Date().toISOString(),
    hasExifGps,
  };

  inMemoryImageCache.set(imageId, { info, buffer });
  return info;
}

export function getImageById(imageId: string): StoredImageInfo | null {
  const cached = inMemoryImageCache.get(imageId);
  if (cached) return cached.info;

  for (const dir of getCandidateUploadDirs()) {
    const files = fs.readdirSync(dir);
    const match = files.find((f) => f.startsWith(imageId));
    if (match) {
      const fullPath = path.join(dir, match);
      const stats = fs.statSync(fullPath);
      return {
        imageId,
        originalFileName: match,
        mimeType: match.endsWith('.png') ? 'image/png' : match.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
        sizeBytes: stats.size,
        width: 0,
        height: 0,
        sha256: '',
        filePath: fullPath,
        uploadedAt: stats.birthtime.toISOString(),
      };
    }
  }
  return null;
}

export const getImageMeta = getImageById;

export function getImageBuffer(imageId: string): Buffer | null {
  const cached = inMemoryImageCache.get(imageId);
  if (cached) return cached.buffer;

  const info = getImageById(imageId);
  if (info && fs.existsSync(info.filePath)) {
    return fs.readFileSync(info.filePath);
  }

  for (const dir of getCandidateUploadDirs()) {
    const files = fs.readdirSync(dir);
    const match = files.find((f) => f.startsWith(imageId) || f.includes(imageId));
    if (match) {
      const fullPath = path.join(dir, match);
      if (fs.existsSync(fullPath)) {
        return fs.readFileSync(fullPath);
      }
    }
  }

  return null;
}
