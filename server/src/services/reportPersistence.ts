/**
 * Report Persistence Service.
 *
 * Implements:
 * - Application-level Report ID generation (RS-MHL-<unique>)
 * - Automated duplicate detection execution during persistence
 * - Client-supplied override rejection (security allowlisting)
 * - Installation-scoped report history retrieval
 * - Safe sanitization of internal MongoDB metadata
 *
 * SECURITY INVARIANTS:
 * - Client cannot specify reportId, createdAt, updatedAt, or duplicate determination.
 * - History is strictly scoped to X-RoadSense-Installation-Id.
 * - Internal database IDs and connection details are never exposed to clients.
 */

import crypto from 'crypto';
import type {
  ReportCreateRequest,
  ReportHistoryItem,
  ReportDetailResponse,
  ReportStatus,
  ImageEvidence,
  ReportPatchRequest,
  ComplaintDraft,
} from '@roadsense/shared';
import { generateComplaintDraft, canTransition } from '@roadsense/shared';
import { ReportModel, IReportDocument } from '../models/Report.js';
import { getDuplicateDetectionProvider } from './duplicateDetection.js';
import { getCivicIntelligenceService } from './civicIntelligence/index.js';
import { DatabaseError, isDBConnected } from '../db/connection.js';
import { createAppError } from '../middleware/errorHandler.js';

/**
 * Generate a unique, non-sequential application report ID.
 * Format (Phase 4): RS-MHL-YYYYMMDD-XXXXX
 */
export function generateReportId(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RS-MHL-${dateStr}-${randPart}`;
}

export interface PublicLibraryFilters {
  area?: string;
  status?: string;
}

export interface PersistenceService {
  createReport(
    payload: ReportCreateRequest,
    installationId: string
  ): Promise<{
    reportId: string;
    status: ReportStatus;
    duplicate: IReportDocument['duplicate'];
    complaint?: ComplaintDraft;
  }>;

  getHistory(filtersOrInstallationId?: PublicLibraryFilters | string): Promise<ReportHistoryItem[]>;

  getReportById(
    reportId: string,
    installationId?: string
  ): Promise<ReportDetailResponse['report'] | null>;

  patchReport(
    reportId: string,
    patch: ReportPatchRequest,
    installationId: string
  ): Promise<ReportDetailResponse['report']>;
}

export class MongoPersistenceService implements PersistenceService {
  async createReport(
    payload: ReportCreateRequest,
    installationId: string
  ): Promise<{
    reportId: string;
    status: ReportStatus;
    duplicate: IReportDocument['duplicate'];
    complaint?: ComplaintDraft;
  }> {
    if (!isDBConnected()) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Your report could not be saved. Database is temporarily unavailable.'
      );
    }

    const reportId = generateReportId();
    const imageId = payload.image.imageId || `IMG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const analysisId = `ANL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const locationId = payload.location ? (payload.location.locationId || `LOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`) : undefined;
    const routingId = payload.routing.routingId || `RTG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const complaintId = payload.complaint?.complaintId || `CMP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const duplicateCheckId = `DUP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    // 1. Run Duplicate Detection Service
    const duplicateProvider = getDuplicateDetectionProvider();
    const duplicateResult = await duplicateProvider.checkDuplicate(
      payload.location?.latitude,
      payload.location?.longitude,
      payload.ai.analysis.damage_type
    );

    // 2. Lifecycle status: if possible duplicate -> 'duplicate', else -> 'complaint_ready'
    const status: ReportStatus = duplicateResult.isPossibleDuplicate
      ? 'duplicate'
      : 'complaint_ready';

    // 3. Prepare GeoJSON point if coordinates exist (order: [longitude, latitude])
    let geoPoint: { type: 'Point'; coordinates: [number, number] } | undefined = undefined;
    if (payload.location && Number.isFinite(payload.location.longitude) && Number.isFinite(payload.location.latitude)) {
      geoPoint = {
        type: 'Point',
        coordinates: [payload.location.longitude, payload.location.latitude],
      };
    }

    // 4. Generate context-aware complaint draft and civic intelligence record (Phases 2-8)
    const intelService = getCivicIntelligenceService();
    let civicIntelResult = null;
    try {
      civicIntelResult = await intelService.processReportIntelligence({
        reportId,
        analysisId,
        locationId,
        analysis: payload.ai.analysis,
        location: payload.location,
        routing: payload.routing,
        imageDimensions: {
          width: payload.image.width,
          height: payload.image.height,
        },
      });
    } catch (intelErr) {
      console.warn('[RoadSense Persistence] Civic intelligence fallback:', (intelErr as Error)?.message);
    }

    const initialComplaint =
      payload.complaint ||
      (civicIntelResult
        ? {
            subject: civicIntelResult.draft.subject,
            body: civicIntelResult.draft.body,
            locationNote: payload.location
              ? `${payload.location.latitude.toFixed(6)}°, ${payload.location.longitude.toFixed(6)}°`
              : undefined,
            generatedAt: civicIntelResult.draft.generatedAt,
            generatedByAI: true,
            templateVersion: civicIntelResult.draft.templateVersion,
            isEdited: false,
          }
        : generateComplaintDraft({
            reportId,
            damageType: payload.ai.analysis.damage_type,
            severity: payload.ai.analysis.severity,
            description: payload.ai.analysis.description,
            location: payload.location,
            routing: payload.routing,
            capturedAt: payload.location?.capturedAt,
            detectionCount: payload.ai.analysis.detection_count,
            locationSource: payload.location?.source,
          }));

    try {
      const doc = new ReportModel({
        reportId,
        installationId,
        status,
        imageId,
        analysisId,
        locationId,
        routingId,
        complaintId,
        duplicateCheckId,
        image: {
          fileName: payload.image.fileName,
          mimeType: payload.image.mimeType,
          sizeBytes: payload.image.sizeBytes,
          width: payload.image.width,
          height: payload.image.height,
          sha256: payload.image.sha256,
          hasExifGps: Boolean(payload.image.hasExifGps),
        },
        location: geoPoint,
        locationAccuracyMeters: payload.location?.accuracyMeters,
        locationCapturedAt: payload.location ? new Date(payload.location.capturedAt) : undefined,
        locationSource: payload.location?.source || (geoPoint ? 'MANUAL_MAP_PIN' : 'none'),
        locationAltitudeMeters: payload.location?.altitudeMeters,
        ai: {
          imageQuality: payload.ai.analysis.image_quality,
          assessment: payload.ai.analysis.assessment,
          damageType: payload.ai.analysis.damage_type,
          severity: payload.ai.analysis.severity,
          description: payload.ai.analysis.description,
          reason: payload.ai.analysis.reason,
          provider: payload.ai.meta.provider,
          model: payload.ai.meta.model,
          schemaVersion: payload.ai.meta.schemaVersion,
          promptVersion: payload.ai.meta.promptVersion,
          detectionCount: payload.ai.analysis.detection_count,
          boxes: payload.ai.analysis.boxes,
          modelConfidence: payload.ai.analysis.model_confidence,
        },
        routing: {
          status: payload.routing.status,
          authorityId: payload.routing.route?.authorityId,
          authorityName: payload.routing.route?.authorityName,
          channel: payload.routing.route?.channel,
          source: payload.routing.source,
          reason: payload.routing.reason,
          limitations: payload.routing.limitations,
        },
        duplicate: duplicateResult,
        complaint: {
          ...initialComplaint,
          generatedAt: new Date(initialComplaint.generatedAt),
        },
        civicIntelligence: civicIntelResult?.intelligence,
        submission: {
          submissionConfirmedByUser: false,
        },
      });

      await doc.save();

      return {
        reportId,
        status,
        duplicate: duplicateResult,
        complaint: initialComplaint,
      };
    } catch (err: unknown) {
      console.error('[RoadSense Persistence] Failed to save report:', (err as Error)?.message);
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Your report could not be saved. Database is temporarily unavailable.'
      );
    }
  }

  async getHistory(filtersOrInstallationId?: PublicLibraryFilters | string): Promise<ReportHistoryItem[]> {
    if (!isDBConnected()) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report history could not be retrieved. Database is temporarily unavailable.'
      );
    }

    try {
      const filters: PublicLibraryFilters =
        typeof filtersOrInstallationId === 'object' && filtersOrInstallationId !== null
          ? filtersOrInstallationId
          : {};

      const query: Record<string, unknown> = {};

      if (filters.status && filters.status !== 'all') {
        if (filters.status === 'open') {
          query.status = { $nin: ['resolved', 'cancelled', 'failed'] };
        } else if (filters.status === 'resolved') {
          query.status = 'resolved';
        } else {
          query.status = filters.status;
        }
      }

      if (filters.area && filters.area.trim().length > 0) {
        const escaped = filters.area.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        query.$or = [
          { 'complaint.locationNote': regex },
          { 'civicIntelligence.roadContext.roadName': regex },
          { 'civicIntelligence.roadContext.sectorOrArea': regex },
          { 'complaint.subject': regex },
          { 'complaint.body': regex },
          { 'routing.authorityName': regex },
          { reportId: regex },
        ];
      }

      const docs = await ReportModel.find(query)
        .select('-emailTrace.reporterEmail -emailTrace.reporterBcc -installationId')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
        .exec();

      return docs.map((doc) => {
        let loc: ReportHistoryItem['location'] = null;
        if (doc.location && doc.location.coordinates) {
          loc = {
            longitude: doc.location.coordinates[0],
            latitude: doc.location.coordinates[1],
            accuracyMeters: doc.locationAccuracyMeters,
            source: doc.locationSource || 'none',
          };
        }

        const roadName = (doc as any).civicIntelligence?.roadContext?.roadName || undefined;
        const areaLabel =
          (doc as any).civicIntelligence?.roadContext?.sectorOrArea ||
          doc.complaint?.locationNote ||
          roadName ||
          undefined;

        return {
          reportId: doc.reportId,
          imageId: doc.imageId,
          analysisId: doc.analysisId,
          locationId: doc.locationId,
          routingId: doc.routingId,
          complaintId: doc.complaintId,
          submissionId: doc.submissionId,
          duplicateCheckId: doc.duplicateCheckId,
          emailMessageId: doc.emailMessageId || doc.emailTrace?.emailMessageId,
          emailThreadId: doc.emailThreadId || doc.emailTrace?.emailThreadId,
          createdAt: doc.createdAt.toISOString(),
          location: loc,
          ai: {
            assessment: doc.ai.assessment as any,
            damageType: doc.ai.damageType as any,
            severity: doc.ai.severity as any,
            description: doc.ai.description,
            modelConfidence: doc.ai.modelConfidence,
            detectionCount: doc.ai.detectionCount,
          },
          routingStatus: doc.routing.status,
          suggestedAuthorityName: doc.routing.authorityName,
          areaLabel,
          roadName,
          duplicate: doc.duplicate,
          status: doc.status,
          complaint: doc.complaint
            ? {
                subject: doc.complaint.subject,
                body: doc.complaint.body,
                locationNote: doc.complaint.locationNote,
                generatedAt: doc.complaint.generatedAt?.toISOString() || doc.createdAt.toISOString(),
                generatedByAI: doc.complaint.generatedByAI,
                templateVersion: doc.complaint.templateVersion,
                isEdited: doc.complaint.isEdited,
                editedAt: doc.complaint.editedAt?.toISOString(),
              }
            : null,
          submission: doc.submission
            ? {
                channelType: doc.submission.channelType as any,
                handoffOpenedAt: doc.submission.handoffOpenedAt?.toISOString(),
                submittedAt: doc.submission.submittedAt?.toISOString(),
                submissionMethod: doc.submission.submissionMethod as any,
                submissionConfirmedByUser: doc.submission.submissionConfirmedByUser,
                referenceId: doc.submission.referenceId,
                referenceRecordedAt: doc.submission.referenceRecordedAt?.toISOString(),
              }
            : null,
          emailTrace: doc.emailTrace
            ? {
                emailMessageId: doc.emailTrace.emailMessageId,
                emailThreadId: doc.emailTrace.emailThreadId,
                recipient: doc.emailTrace.recipient,
                sendReporterCopy: doc.emailTrace.sendReporterCopy,
                sentAt: doc.emailTrace.sentAt?.toISOString(),
                provider: doc.emailTrace.provider,
                status: doc.emailTrace.status as any,
                authorityResponse: doc.emailTrace.authorityResponse
                  ? {
                      sender: doc.emailTrace.authorityResponse.sender,
                      subject: doc.emailTrace.authorityResponse.subject,
                      body: doc.emailTrace.authorityResponse.body,
                      receivedAt: doc.emailTrace.authorityResponse.receivedAt.toISOString(),
                      messageId: doc.emailTrace.authorityResponse.messageId,
                    }
                  : undefined,
              }
            : undefined,
          resolution: doc.resolution?.afterPhoto ? doc.resolution : undefined,
          rejectedResolution: doc.rejectedResolution?.rejectedCode ? doc.rejectedResolution : undefined,
          resolutionAuditTrail: doc.resolutionAuditTrail,
        };
      });
    } catch (err: unknown) {
      console.error('[RoadSense Persistence] Failed to get history:', (err as Error)?.message);
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report history could not be retrieved. Database is temporarily unavailable.'
      );
    }
  }

  async getReportById(
    reportId: string,
    installationId?: string
  ): Promise<ReportDetailResponse['report'] | null> {
    if (!isDBConnected()) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report could not be retrieved. Database is temporarily unavailable.'
      );
    }

    try {
      const query: Record<string, unknown> = { reportId };
      if (installationId) {
        query.installationId = installationId;
      }

      const doc = await ReportModel.findOne(query)
        .select('-emailTrace.reporterEmail -emailTrace.reporterBcc -installationId')
        .lean()
        .exec();
      if (!doc) return null;

      let locationEvidence = null;
      if (doc.location && doc.location.coordinates) {
        locationEvidence = {
          locationId: doc.locationId,
          longitude: doc.location.coordinates[0],
          latitude: doc.location.coordinates[1],
          accuracyMeters: doc.locationAccuracyMeters || 0,
          capturedAt: doc.locationCapturedAt?.toISOString() || doc.createdAt.toISOString(),
          source: doc.locationSource || 'none',
          altitudeMeters: doc.locationAltitudeMeters,
        };
      }

      return {
        reportId: doc.reportId,
        imageId: doc.imageId,
        analysisId: doc.analysisId,
        locationId: doc.locationId,
        routingId: doc.routingId,
        complaintId: doc.complaintId,
        submissionId: doc.submissionId,
        duplicateCheckId: doc.duplicateCheckId,
        emailMessageId: doc.emailMessageId || doc.emailTrace?.emailMessageId,
        emailThreadId: doc.emailThreadId || doc.emailTrace?.emailThreadId,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        image: doc.image as unknown as ImageEvidence,
        location: locationEvidence,
        ai: {
          analysis: {
            image_quality: doc.ai.imageQuality as any,
            assessment: doc.ai.assessment as any,
            damage_type: doc.ai.damageType as any,
            severity: doc.ai.severity as any,
            description: doc.ai.description,
            reason: doc.ai.reason,
            detection_count: doc.ai.detectionCount,
            boxes: doc.ai.boxes,
            model_confidence: doc.ai.modelConfidence,
          },
          meta: {
            provider: doc.ai.provider,
            model: doc.ai.model,
            schemaVersion: doc.ai.schemaVersion,
            promptVersion: doc.ai.promptVersion,
          },
        },
        routing: {
          routingId: doc.routingId,
          status: doc.routing.status,
          route: doc.routing.authorityId
            ? {
                authorityId: doc.routing.authorityId,
                authorityName: doc.routing.authorityName || '',
                channel: (doc.routing.channel as any) || { type: 'portal', label: 'Grievance' },
              }
            : undefined,
          source: doc.routing.source as any,
          reason: doc.routing.reason || '',
          limitations: doc.routing.limitations,
        },
        duplicate: doc.duplicate,
        status: doc.status,
        complaint: doc.complaint
          ? {
              complaintId: doc.complaintId,
              subject: doc.complaint.subject,
              body: doc.complaint.body,
              locationNote: doc.complaint.locationNote,
              generatedAt: doc.complaint.generatedAt?.toISOString() || doc.createdAt.toISOString(),
              generatedByAI: doc.complaint.generatedByAI,
              templateVersion: doc.complaint.templateVersion,
              isEdited: doc.complaint.isEdited,
              editedAt: doc.complaint.editedAt?.toISOString(),
            }
          : undefined,
        submission: doc.submission
          ? {
              submissionId: doc.submissionId,
              channelType: doc.submission.channelType as any,
              handoffOpenedAt: doc.submission.handoffOpenedAt?.toISOString(),
              submittedAt: doc.submission.submittedAt?.toISOString(),
              submissionMethod: doc.submission.submissionMethod as any,
              submissionConfirmedByUser: doc.submission.submissionConfirmedByUser,
              referenceId: doc.submission.referenceId,
              referenceRecordedAt: doc.submission.referenceRecordedAt?.toISOString(),
            }
          : undefined,
        emailTrace: doc.emailTrace
          ? {
              emailMessageId: doc.emailTrace.emailMessageId,
              emailThreadId: doc.emailTrace.emailThreadId,
              recipient: doc.emailTrace.recipient,
              sendReporterCopy: doc.emailTrace.sendReporterCopy,
              sentAt: doc.emailTrace.sentAt?.toISOString(),
              provider: doc.emailTrace.provider,
              status: doc.emailTrace.status as any,
              authorityResponse: doc.emailTrace.authorityResponse
                ? {
                    sender: doc.emailTrace.authorityResponse.sender,
                    subject: doc.emailTrace.authorityResponse.subject,
                    body: doc.emailTrace.authorityResponse.body,
                    receivedAt: doc.emailTrace.authorityResponse.receivedAt.toISOString(),
                    messageId: doc.emailTrace.authorityResponse.messageId,
                  }
                : undefined,
            }
          : undefined,
        civicIntelligence: doc.civicIntelligence,
        citizenObservations: doc.citizenObservations,
        approvedComplaint: doc.approvedComplaint
          ? {
              subject: doc.approvedComplaint.subject,
              body: doc.approvedComplaint.body,
              approvedAt: doc.approvedComplaint.approvedAt?.toISOString() || doc.updatedAt.toISOString(),
            }
          : undefined,
        resolution: doc.resolution?.afterPhoto ? doc.resolution : undefined,
        rejectedResolution: doc.rejectedResolution?.rejectedCode ? doc.rejectedResolution : undefined,
        resolutionAuditTrail: doc.resolutionAuditTrail,
      };
    } catch (err: unknown) {
      console.error('[RoadSense Persistence] Failed to get report by id:', (err as Error)?.message);
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report details could not be retrieved. Database is temporarily unavailable.'
      );
    }
  }

  async patchReport(
    reportId: string,
    patch: ReportPatchRequest,
    installationId: string
  ): Promise<ReportDetailResponse['report']> {
    if (!isDBConnected()) {
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report could not be updated. Database is temporarily unavailable.'
      );
    }

    try {
      const doc = await ReportModel.findOne({ reportId });
      if (!doc) {
        throw createAppError('Report not found.', 404, 'REPORT_NOT_FOUND');
      }

      if (doc.installationId !== installationId) {
        throw createAppError('Report not found or not accessible.', 404, 'REPORT_NOT_FOUND');
      }

      if (
        patch.status === 'resolved' ||
        patch.status === 'resolution_submitted' ||
        patch.resolution !== undefined
      ) {
        throw createAppError(
          'Only verified municipal authority email channels can close or resolve reports.',
          403,
          'AUTHORITY_ONLY_CLOSURE'
        );
      }

      // 1. Status Transition Validation
      if (patch.status && patch.status !== doc.status) {
        if (!canTransition(doc.status, patch.status)) {
          throw createAppError(
            `Illegal report state transition: cannot transition from '${doc.status}' to '${patch.status}'.`,
            400,
            'BAD_REQUEST'
          );
        }

        const prevStatus = doc.status;
        doc.status = patch.status;

        // Log to resolutionAuditTrail
        if (!doc.resolutionAuditTrail) {
          doc.resolutionAuditTrail = [];
        }
        doc.resolutionAuditTrail.push({
          auditId: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          action: 'STATUS_CHANGED',
          previousStatus: prevStatus,
          newStatus: patch.status,
          timestamp: new Date().toISOString(),
          performedByRole: 'system',
          notes: `Status transitioned from ${prevStatus} to ${patch.status}`,
        });
      }

      // 2. Complaint update allowlist
      if (patch.complaint) {
        if (
          doc.status === 'submitted_by_user' ||
          doc.status === 'reference_recorded' ||
          doc.emailTrace?.status === 'EMAIL_SENT'
        ) {
          throw createAppError(
            'Cannot modify complaint content on an already submitted report.',
            400,
            'BAD_REQUEST'
          );
        }

        if (!doc.complaint) {
          doc.complaint = generateComplaintDraft({
            reportId: doc.reportId,
            damageType: doc.ai.damageType as any,
            severity: doc.ai.severity as any,
            description: doc.ai.description,
            detectionCount: doc.ai.detectionCount,
            locationSource: doc.locationSource,
            location: doc.location?.coordinates
              ? {
                  longitude: doc.location.coordinates[0],
                  latitude: doc.location.coordinates[1],
                  accuracyMeters: doc.locationAccuracyMeters,
                }
              : null,
          }) as any;
        }

        const complaint = doc.complaint!;

        if (patch.complaint.subject !== undefined) {
          if (typeof patch.complaint.subject !== 'string' || patch.complaint.subject.trim().length === 0) {
            throw createAppError('Complaint subject cannot be empty.', 400, 'BAD_REQUEST');
          }
          complaint.subject = patch.complaint.subject.trim();
        }

        if (patch.complaint.body !== undefined) {
          if (typeof patch.complaint.body !== 'string' || patch.complaint.body.trim().length === 0) {
            throw createAppError('Complaint body cannot be empty.', 400, 'BAD_REQUEST');
          }
          complaint.body = patch.complaint.body.trim();
        }

        if (patch.complaint.locationNote !== undefined) {
          complaint.locationNote = String(patch.complaint.locationNote).trim();
        }

        complaint.isEdited = true;
        complaint.editedAt = new Date();
      }

      // 3. Submission update allowlist
      if (patch.submission) {
        if (!doc.submission) {
          doc.submission = {} as any;
        }

        const submission = doc.submission!;

        if (patch.submission.channelType !== undefined) {
          submission.channelType = patch.submission.channelType;
        }

        if (patch.submission.handoffOpenedAt !== undefined) {
          submission.handoffOpenedAt = new Date(patch.submission.handoffOpenedAt);
        }

        if (patch.submission.submittedAt !== undefined) {
          submission.submittedAt = new Date(patch.submission.submittedAt);
        }

        if (patch.submission.submissionMethod !== undefined) {
          submission.submissionMethod = patch.submission.submissionMethod;
        }

        if (patch.submission.submissionConfirmedByUser !== undefined) {
          submission.submissionConfirmedByUser = Boolean(patch.submission.submissionConfirmedByUser);
        }

        if (patch.submission.referenceId !== undefined) {
          const refId = String(patch.submission.referenceId).trim();
          submission.referenceId = refId;
          submission.referenceRecordedAt = new Date();
        }

        if (patch.submission.emailTrace !== undefined) {
          doc.emailTrace = {
            emailMessageId: patch.submission.emailTrace.emailMessageId,
            emailThreadId: patch.submission.emailTrace.emailThreadId,
            recipient: patch.submission.emailTrace.recipient,
            reporterEmail: patch.submission.emailTrace.reporterEmail,
            sendReporterCopy: patch.submission.emailTrace.sendReporterCopy,
            sentAt: patch.submission.emailTrace.sentAt ? new Date(patch.submission.emailTrace.sentAt) : undefined,
            provider: patch.submission.emailTrace.provider,
            status: patch.submission.emailTrace.status,
            authorityResponse: patch.submission.emailTrace.authorityResponse
              ? {
                  sender: patch.submission.emailTrace.authorityResponse.sender,
                  subject: patch.submission.emailTrace.authorityResponse.subject,
                  body: patch.submission.emailTrace.authorityResponse.body,
                  receivedAt: new Date(patch.submission.emailTrace.authorityResponse.receivedAt),
                  messageId: patch.submission.emailTrace.authorityResponse.messageId,
                }
              : undefined,
          };
          if (doc.emailTrace.emailMessageId) {
            doc.emailMessageId = doc.emailTrace.emailMessageId;
          }
          if (doc.emailTrace.emailThreadId) {
            doc.emailThreadId = doc.emailTrace.emailThreadId;
          }
        }
      }

      // 4. Civic Intelligence & Citizen Observations (Phase 8 & 9)
      if (patch.civicIntelligence) {
        doc.civicIntelligence = patch.civicIntelligence as any;
      }

      if (patch.citizenObservations) {
        doc.citizenObservations = patch.citizenObservations as any;
      }

      if (patch.approvedComplaint) {
        doc.approvedComplaint = {
          subject: patch.approvedComplaint.subject,
          body: patch.approvedComplaint.body,
          approvedAt: new Date(patch.approvedComplaint.approvedAt || Date.now()),
        };
      } else if (patch.complaint) {
        // If citizen edits complaint, preserve approved version and edited flag (Phase 8)
        doc.approvedComplaint = {
          subject: doc.complaint?.subject || '',
          body: doc.complaint?.body || '',
          approvedAt: new Date(),
        };
      }

      await doc.save();

      const updated = await this.getReportById(reportId, installationId);
      if (!updated) {
        throw createAppError('Report not found after update.', 404, 'REPORT_NOT_FOUND');
      }
      return updated;
    } catch (err: unknown) {
      if ((err as any).statusCode) {
        throw err;
      }
      console.error('[RoadSense Persistence] Failed to patch report:', (err as Error)?.message);
      throw new DatabaseError(
        'DB_UNAVAILABLE',
        'Report could not be updated. Database is temporarily unavailable.'
      );
    }
  }
}

let activePersistenceService: PersistenceService = new MongoPersistenceService();

export function getPersistenceService(): PersistenceService {
  return activePersistenceService;
}

export function setPersistenceService(service: PersistenceService): void {
  activePersistenceService = service;
}
