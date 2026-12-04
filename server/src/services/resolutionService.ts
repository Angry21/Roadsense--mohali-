/**
 * Resolution & Accountable Complaint Closure Service.
 *
 * Implements:
 * - Mandatory after-repair photographic evidence submission.
 * - Association of resolution photos with report records without deleting original evidence.
 * - Anti-manipulation fraud checks (rejection of identical before/after images).
 * - Location proximity validation against initial complaint GPS coordinates.
 * - Local YOLOv8 optical post-repair analysis (surface defect detection check).
 * - Human verification review step (honest demarcation: AI assists, human verifies).
 * - Immutable resolution audit trail tracking roles, timestamps, and decision notes.
 */

import crypto from 'crypto';
import {
  parseExifGps,
  type ResolutionEvidence,
  type ResolutionOpticalInspection,
  type ResolutionAuditEntry,
  type LocationEvidence,
  type ReportStatus,
  type DamageType,
} from '@roadsense/shared';
import { ReportModel, IReportDocument } from '../models/Report.js';
import { saveOriginalImage } from './imageStorage.js';
import { haversineDistanceMeters } from './duplicateDetection.js';
import { LocalYOLOProvider } from './ai/LocalYOLOProvider.js';
import { createAppError } from '../middleware/errorHandler.js';

export interface SubmitResolutionOptions {
  reportId: string;
  installationId: string;
  imageBuffer: Buffer;
  fileName: string;
  mimeType: string;
  location?: LocationEvidence | null;
  submittedByRole?: 'citizen' | 'official' | 'inspector';
  submittedByEmail?: string;
  source?: 'web_upload' | 'email_reply';
  notes: string;
}

export interface VerifyResolutionOptions {
  reportId: string;
  installationId: string;
  action: 'verify' | 'reject';
  verifiedBy: string;
  performedByRole: string;
  verificationNotes?: string;
  rejectionReason?: string;
}

export class ResolutionService {
  private yoloProvider: LocalYOLOProvider;

  constructor() {
    this.yoloProvider = new LocalYOLOProvider();
  }

  /**
   * Submit mandatory after-repair photographic evidence for an active report.
   */
  async submitResolutionEvidence(options: SubmitResolutionOptions): Promise<IReportDocument> {
    const {
      reportId,
      imageBuffer,
      fileName,
      mimeType,
      location,
      submittedByRole = 'citizen',
      submittedByEmail,
      source = 'web_upload',
      notes,
    } = options;

    const doc = await ReportModel.findOne({ reportId });
    if (!doc) {
      throw createAppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    // 1. Eligible status validation: report must have been submitted or in progress
    const eligibleStatuses: ReportStatus[] = [
      'submitted_by_user',
      'reference_recorded',
      'acknowledged',
      'in_progress',
      'resolution_submitted',
      'rejected_closure',
    ];

    if (!eligibleStatuses.includes(doc.status)) {
      throw createAppError(
        `Cannot submit resolution evidence: report is in state '${doc.status}'. Reports must be submitted to authorities before closure.`,
        400,
        'INVALID_REPORT_STATE'
      );
    }

    // 2. Validate after-photo buffer
    if (!imageBuffer || imageBuffer.length < 16) {
      throw createAppError('After-repair image evidence is empty or invalid.', 400, 'IMG_INVALID');
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(mimeType)) {
      throw createAppError('After-repair photograph must be a JPEG, PNG, or WebP image.', 400, 'IMG_UNSUPPORTED');
    }

    if (imageBuffer.length > 15 * 1024 * 1024) {
      throw createAppError('After-repair photograph exceeds 15 MB limit.', 400, 'IMG_TOO_LARGE');
    }

    // 3. Compute SHA-256 for tamper detection and anti-manipulation check
    const afterSha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');

    // Anti-Fraud Safeguard 1: Reject identical before-and-after photo
    if (doc.image?.sha256 && doc.image.sha256.toLowerCase() === afterSha256.toLowerCase()) {
      throw createAppError(
        'Invalid resolution evidence: submitted after-repair photograph is identical to the original damage photograph. Distinct post-repair photographic evidence is required.',
        400,
        'IDENTICAL_EVIDENCE_REJECTED'
      );
    }

    // 4. Save after-photo to storage
    const storedImage = saveOriginalImage(
      imageBuffer,
      fileName || 'after_repair_photo.jpg',
      mimeType
    );

    // 5. Geospatial proximity check (explicit coordinates or embedded EXIF GPS)
    let resolvedLocation: LocationEvidence | null = location || null;
    if (!resolvedLocation) {
      const parsedExif = parseExifGps(imageBuffer);
      if (parsedExif.hasGps && parsedExif.latitude !== null && parsedExif.longitude !== null) {
        resolvedLocation = {
          latitude: parsedExif.latitude,
          longitude: parsedExif.longitude,
          accuracyMeters: 10,
          capturedAt: parsedExif.capturedAt || new Date().toISOString(),
          source: 'exif',
          altitudeMeters: parsedExif.altitudeMeters ?? undefined,
        };
      }
    }

    let distanceFromOriginalMeters: number | undefined = undefined;
    if (resolvedLocation && Number.isFinite(resolvedLocation.latitude) && Number.isFinite(resolvedLocation.longitude)) {
      if (doc.location?.coordinates && doc.location.coordinates.length === 2) {
        const origLon = doc.location.coordinates[0];
        const origLat = doc.location.coordinates[1];
        distanceFromOriginalMeters = Math.round(
          haversineDistanceMeters(origLat, origLon, resolvedLocation.latitude, resolvedLocation.longitude)
        );
      }
    }

    // 6. Run local YOLOv8 optical defect inspection on after-repair photo
    let opticalInspection: ResolutionOpticalInspection = {
      assessment: 'undamaged',
      damageType: null,
      potholesDetected: 0,
      confidence: 0,
      summary:
        'Optical check found 0 visible surface cavities (optical check only; does not certify asphalt compaction or structural integrity) — awaiting human verification before final closure.',
    };

    try {
      const aiResult = await this.yoloProvider.analyzeRoadImage({
        imageBuffer,
        mimeType,
      });

      const count =
        (aiResult.analysis as any).detection_count ??
        (aiResult.analysis as any).detectionCount ??
        (aiResult.analysis as any).boxes?.length ??
        0;
      const conf =
        (aiResult.analysis as any).model_confidence ??
        (aiResult.analysis as any).modelConfidence ??
        (aiResult.analysis as any).boxes?.[0]?.confidence ??
        0;

      if (count > 0) {
        opticalInspection = {
          assessment: 'damaged',
          damageType: (aiResult.analysis.damage_type as DamageType) || 'pothole',
          potholesDetected: count,
          confidence: Number(conf.toFixed(3)),
          summary: `Caution: Optical damage detector identified ${count} potential surface defect(s) (confidence: ${(conf * 100).toFixed(1)}%). Optical check only; does not certify asphalt compaction or structural integrity — requires rigorous human inspection before final closure.`,
        };
      } else {
        opticalInspection = {
          assessment: 'undamaged',
          damageType: null,
          potholesDetected: 0,
          confidence: 0,
          summary:
            'Optical check found 0 visible surface cavities (optical check only; does not certify asphalt compaction or structural integrity) — awaiting human verification before final closure.',
        };
      }
    } catch (aiErr) {
      console.warn('[ResolutionService] Optical inspection warning:', (aiErr as Error)?.message);
      opticalInspection.summary =
        'Optical inspection skipped or unavailable (optical check only; does not certify asphalt compaction or structural integrity). Manual human review required.';
    }

    // Append distance notice if location is noticeably far (> 150m) or missing EXIF GPS
    if (distanceFromOriginalMeters !== undefined && distanceFromOriginalMeters > 150) {
      opticalInspection.summary += ` | Warning: Resolution photo location is ${distanceFromOriginalMeters}m away from original reported coordinates.`;
    } else if (!resolvedLocation) {
      opticalInspection.summary += ' | Manual review required: no EXIF GPS coordinates present on after-repair photo.';
    }

    // 7. Assemble Resolution Evidence record
    const resolutionId = `RES-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const resolutionRecord: ResolutionEvidence = {
      resolutionId,
      afterPhoto: {
        fileName: storedImage.originalFileName,
        mimeType: storedImage.mimeType,
        sizeBytes: storedImage.sizeBytes,
        width: storedImage.width,
        height: storedImage.height,
        sha256: storedImage.sha256,
        filePath: storedImage.filePath,
        uploadedAt: storedImage.uploadedAt,
      },
      location: resolvedLocation
        ? {
            latitude: resolvedLocation.latitude,
            longitude: resolvedLocation.longitude,
            accuracyMeters: resolvedLocation.accuracyMeters,
            source: resolvedLocation.source,
            distanceFromOriginalMeters,
          }
        : undefined,
      submittedByRole,
      submittedByEmail,
      notes: notes?.trim() || 'After-repair photographic evidence submitted for review.',
      submittedAt: new Date().toISOString(),
      opticalInspection,
      verificationStatus: 'pending_review',
    };

    const previousStatus = doc.status;
    doc.resolution = resolutionRecord;
    doc.status = 'resolution_submitted';

    // 8. Log to auditable history
    if (!doc.resolutionAuditTrail) {
      doc.resolutionAuditTrail = [];
    }

    const auditEntry: ResolutionAuditEntry = {
      auditId: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      action: 'RESOLUTION_SUBMITTED',
      previousStatus,
      newStatus: 'resolution_submitted',
      timestamp: new Date().toISOString(),
      performedByRole: submittedByRole,
      performedByEmail: submittedByEmail,
      source,
      notes: notes?.trim() || 'Submitted after-repair photograph evidence.',
    };
    doc.resolutionAuditTrail.push(auditEntry);

    await doc.save();
    return doc;
  }

  /**
   * Review, verify, or reject resolution evidence.
   */
  async verifyResolution(options: VerifyResolutionOptions): Promise<IReportDocument> {
    const {
      reportId,
      action,
      verifiedBy,
      performedByRole,
      verificationNotes,
      rejectionReason,
    } = options;

    const doc = await ReportModel.findOne({ reportId });
    if (!doc) {
      throw createAppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    if (!doc.resolution || !doc.resolution.afterPhoto) {
      throw createAppError(
        'No resolution evidence submitted for this report. Cannot verify closure without after-repair photograph.',
        400,
        'NO_RESOLUTION_EVIDENCE'
      );
    }

    if (doc.status !== 'resolution_submitted' && doc.status !== 'rejected_closure') {
      throw createAppError(
        `Cannot verify resolution in status '${doc.status}'. Report must be in 'resolution_submitted'.`,
        400,
        'INVALID_REPORT_STATE'
      );
    }

    const previousStatus = doc.status;

    if (action === 'verify') {
      doc.resolution.verificationStatus = 'verified';
      doc.resolution.verifiedBy = verifiedBy || 'Civic Reviewer';
      doc.resolution.verifiedAt = new Date().toISOString();
      doc.resolution.verificationNotes =
        verificationNotes || 'Post-repair photographic evidence inspected and confirmed resolved.';
      doc.status = 'resolved';

      if (!doc.resolutionAuditTrail) {
        doc.resolutionAuditTrail = [];
      }
      doc.resolutionAuditTrail.push({
        auditId: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        action: 'RESOLUTION_VERIFIED',
        previousStatus,
        newStatus: 'resolved',
        timestamp: new Date().toISOString(),
        performedByRole,
        notes: doc.resolution.verificationNotes,
      });
    } else {
      const reason =
        rejectionReason || 'After-repair evidence rejected: repairs incomplete or photo evidence insufficient.';
      doc.resolution.verificationStatus = 'rejected';
      doc.resolution.rejectionReason = reason;
      doc.resolution.verifiedBy = verifiedBy || 'Civic Reviewer';
      doc.resolution.verifiedAt = new Date().toISOString();
      doc.status = 'rejected_closure';

      if (!doc.resolutionAuditTrail) {
        doc.resolutionAuditTrail = [];
      }
      doc.resolutionAuditTrail.push({
        auditId: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        action: 'RESOLUTION_REJECTED',
        previousStatus,
        newStatus: 'rejected_closure',
        timestamp: new Date().toISOString(),
        performedByRole,
        notes: reason,
      });
    }

    await doc.save();
    return doc;
  }
}

let activeResolutionService = new ResolutionService();

export function getResolutionService(): ResolutionService {
  return activeResolutionService;
}
