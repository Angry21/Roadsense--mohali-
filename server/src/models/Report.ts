/**
 * Mongoose Schema and Model for RoadSense Reports.
 *
 * INVARIANTS:
 * - GeoJSON coordinate order is STRICTLY [longitude, latitude].
 * - 2dsphere index enabled on location field for proximity queries.
 * - Application-level unique reportId format: RS-MHL-<id>.
 * - Lifecycle status strictly aligns with shared ReportStatus state machine.
 * - Stores image and provenance metadata; does NOT store binary image files.
 */

import mongoose, { Schema, Document, Model } from 'mongoose';
import type {
  ReportStatus,
  CivicIntelligenceRecord,
  CitizenObservations,
  ResolutionEvidence,
  ResolutionAuditEntry,
} from '@roadsense/shared';

export interface IReportDocument extends Document {
  reportId: string;
  installationId: string;
  status: ReportStatus;
  imageId?: string;
  analysisId?: string;
  locationId?: string;
  routingId?: string;
  complaintId?: string;
  submissionId?: string;
  duplicateCheckId?: string;
  emailMessageId?: string;
  emailThreadId?: string;
  image: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    width: number;
    height: number;
    sha256?: string;
    filePath?: string;
    uploadedAt?: Date;
    hasExifGps?: boolean;
  };
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  locationAccuracyMeters?: number;
  locationCapturedAt?: Date;
  locationSource?: 'EXIF_GPS' | 'MANUAL_MAP_PIN' | 'CURRENT_DEVICE_GPS' | 'UNROUTED' | 'exif' | 'manual' | 'browser' | 'none';
  locationAltitudeMeters?: number;
  ai: {
    imageQuality: string;
    assessment: string;
    damageType: string | null;
    severity: string | null;
    description: string;
    reason: string;
    provider: string;
    model: string;
    schemaVersion: string;
    promptVersion: string;
    detectionCount?: number;
    boxes?: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      confidence: number;
      class: string;
    }>;
    modelConfidence?: number;
  };
  routing: {
    status: 'routed' | 'unrouted';
    authorityId?: string;
    authorityName?: string;
    channel?: {
      type: string;
      label: string;
      url?: string;
      value?: string;
    };
    source?: {
      sourceId: string;
      sourceUrl: string;
      verifiedAt: string;
      registryVersion: string;
    };
    reason?: string;
    limitations?: string[];
  };
  duplicate: {
    isPossibleDuplicate: boolean;
    matchedReportId: string | null;
    distanceMeters: number | null;
    reason: string;
  };
  complaint?: {
    subject: string;
    body: string;
    locationNote?: string;
    generatedAt: Date;
    generatedByAI: boolean;
    templateVersion?: string;
    isEdited?: boolean;
    editedAt?: Date;
  };
  submission?: {
    channelType?: string;
    handoffOpenedAt?: Date;
    submittedAt?: Date;
    submissionMethod?: string;
    submissionConfirmedByUser?: boolean;
    referenceId?: string;
    referenceRecordedAt?: Date;
  };
  emailTrace?: {
    emailMessageId?: string;
    emailThreadId?: string;
    recipient?: string;
    reporterEmail?: string;
    sendReporterCopy?: boolean;
    reporterBcc?: string;
    sentAt?: Date;
    provider?: string;
    status: 'EMAIL_PENDING' | 'EMAIL_SENT' | 'AWAITING_RESPONSE' | 'AUTHORITY_RESPONSE_RECEIVED' | 'EMAIL_FAILED';
    authorityResponse?: {
      sender: string;
      subject: string;
      body: string;
      receivedAt: Date;
      messageId: string;
    };
    processedMessageIds?: string[];
    inboundReplies?: Array<{
      messageId: string;
      sender: string;
      subject: string;
      body: string;
      receivedAt: Date;
      hasAttachment?: boolean;
    }>;
  };
  civicIntelligence?: CivicIntelligenceRecord;
  citizenObservations?: CitizenObservations;
  approvedComplaint?: {
    subject: string;
    body: string;
    approvedAt: Date;
  };
  resolution?: ResolutionEvidence;
  rejectedResolution?: import('@roadsense/shared').RejectedResolutionAttempt;
  resolutionAuditTrail?: ResolutionAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const geoJsonPointSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
      required: true,
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: function (val: number[]) {
          if (!Array.isArray(val) || val.length !== 2) return false;
          const [lon, lat] = val;
          return (
            typeof lon === 'number' &&
            typeof lat === 'number' &&
            Number.isFinite(lon) &&
            Number.isFinite(lat) &&
            lon >= -180 &&
            lon <= 180 &&
            lat >= -90 &&
            lat <= 90
          );
        },
        message: 'Coordinates must be [longitude, latitude] within valid WGS-84 ranges.',
      },
    },
  },
  { _id: false }
);

const reportSchema = new Schema<IReportDocument>(
  {
    reportId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^RS-MHL-[A-Za-z0-9-]+$/,
    },
    installationId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      required: true,
      enum: [
        'created',
        'image_ready',
        'location_ready',
        'analysing',
        'analysed',
        'routing',
        'routed',
        'duplicate_check',
        'complaint_ready',
        'review',
        'handoff_opened',
        'submitted_by_user',
        'reference_recorded',
        'acknowledged',
        'in_progress',
        'resolution_submitted',
        'resolved',
        'rejected_closure',
        'needs_review',
        'unrouted',
        'duplicate',
        'cancelled',
        'failed',
      ],
    },
    imageId: { type: String, trim: true, index: true },
    analysisId: { type: String, trim: true },
    locationId: { type: String, trim: true },
    routingId: { type: String, trim: true },
    complaintId: { type: String, trim: true },
    submissionId: { type: String, trim: true },
    duplicateCheckId: { type: String, trim: true },
    emailMessageId: { type: String, trim: true, index: true },
    emailThreadId: { type: String, trim: true, index: true },
    image: {
      fileName: { type: String, required: true },
      mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
      sizeBytes: { type: Number, required: true, min: 1 },
      width: { type: Number, required: true, min: 1 },
      height: { type: Number, required: true, min: 1 },
      sha256: { type: String },
      filePath: { type: String },
      uploadedAt: { type: Date },
      hasExifGps: { type: Boolean, default: false },
    },
    location: {
      type: geoJsonPointSchema,
      required: false,
    },
    locationAccuracyMeters: {
      type: Number,
      required: false,
      min: 0,
    },
    locationCapturedAt: {
      type: Date,
      required: false,
    },
    locationSource: {
      type: String,
      required: false,
      enum: [
        'EXIF_GPS',
        'MANUAL_MAP_PIN',
        'CURRENT_DEVICE_GPS',
        'UNROUTED',
        'exif',
        'manual',
        'browser',
        'none',
      ],
      default: 'none',
    },
    locationAltitudeMeters: {
      type: Number,
      required: false,
    },
    ai: {
      imageQuality: { type: String, required: true, enum: ['acceptable', 'rejected'] },
      assessment: { type: String, required: true, enum: ['damaged', 'undamaged', 'review'] },
      damageType: {
        type: String,
        default: null,
        enum: [
          'pothole',
          'surface_breakup',
          'rut_or_depression',
          'failed_patch',
          'crack',
          'other',
          null,
        ],
      },
      severity: {
        type: String,
        default: null,
        enum: ['low', 'medium', 'high', 'unknown', null],
      },
      description: { type: String, required: true, maxlength: 500 },
      reason: { type: String, required: true, maxlength: 500 },
      provider: { type: String, required: true },
      model: { type: String, required: true },
      schemaVersion: { type: String, required: true },
      promptVersion: { type: String, required: true },
      detectionCount: { type: Number, required: false },
      boxes: { type: [Schema.Types.Mixed], required: false },
      modelConfidence: { type: Number, required: false },
    },
    routing: {
      status: { type: String, required: true, enum: ['routed', 'unrouted'] },
      authorityId: { type: String },
      authorityName: { type: String },
      channel: {
        type: { type: String },
        label: { type: String },
        url: { type: String },
        value: { type: String },
      },
      source: {
        sourceId: { type: String },
        sourceUrl: { type: String },
        verifiedAt: { type: String },
        registryVersion: { type: String },
      },
      reason: { type: String },
      limitations: [{ type: String }],
    },
    duplicate: {
      isPossibleDuplicate: { type: Boolean, required: true, default: false },
      matchedReportId: { type: String, default: null },
      distanceMeters: { type: Number, default: null },
      reason: { type: String, required: true },
    },
    complaint: {
      subject: { type: String, maxlength: 500 },
      body: { type: String, maxlength: 4000 },
      locationNote: { type: String, maxlength: 500 },
      generatedAt: { type: Date },
      generatedByAI: { type: Boolean, default: true },
      templateVersion: { type: String, default: '1.0' },
      isEdited: { type: Boolean, default: false },
      editedAt: { type: Date },
    },
    submission: {
      channelType: { type: String, enum: ['portal', 'email', 'phone', 'whatsapp', 'other', null] },
      handoffOpenedAt: { type: Date },
      submittedAt: { type: Date },
      submissionMethod: { type: String, enum: ['portal', 'email', 'phone', 'whatsapp', 'other', null] },
      submissionConfirmedByUser: { type: Boolean, default: false },
      referenceId: { type: String, maxlength: 100 },
      referenceRecordedAt: { type: Date },
    },
    emailTrace: {
      emailMessageId: { type: String },
      emailThreadId: { type: String },
      recipient: { type: String },
      reporterEmail: { type: String },
      sendReporterCopy: { type: Boolean, default: false },
      reporterBcc: { type: String },
      sentAt: { type: Date },
      provider: { type: String },
      status: {
        type: String,
        enum: [
          'EMAIL_PENDING',
          'EMAIL_SENT',
          'AWAITING_RESPONSE',
          'AUTHORITY_RESPONSE_RECEIVED',
          'EMAIL_FAILED',
        ],
        default: 'EMAIL_PENDING',
      },
      authorityResponse: {
        sender: { type: String },
        subject: { type: String },
        body: { type: String },
        receivedAt: { type: Date },
        messageId: { type: String },
      },
      processedMessageIds: [{ type: String }],
      inboundReplies: [
        {
          messageId: { type: String },
          sender: { type: String },
          subject: { type: String },
          body: { type: String },
          receivedAt: { type: Date },
          hasAttachment: { type: Boolean, default: false },
        },
      ],
    },
    civicIntelligence: {
      type: Schema.Types.Mixed,
    },
    citizenObservations: {
      vehiclesSwerving: { type: Boolean },
      pedestriansForcedAround: { type: Boolean },
      waterRegularlyCovers: { type: Boolean },
      heavyVehiclesPresent: { type: Boolean },
      obstructsEntrance: { type: Boolean },
      additionalNotes: { type: String },
    },
    approvedComplaint: {
      subject: { type: String },
      body: { type: String },
      approvedAt: { type: Date },
    },
    resolution: {
      resolutionId: { type: String },
      afterPhoto: {
        imageId: { type: String },
        fileName: { type: String },
        mimeType: { type: String },
        sizeBytes: { type: Number },
        width: { type: Number },
        height: { type: Number },
        sha256: { type: String },
        filePath: { type: String },
        uploadedAt: { type: String },
      },
      location: {
        latitude: { type: Number },
        longitude: { type: Number },
        accuracyMeters: { type: Number },
        source: { type: String },
        distanceFromOriginalMeters: { type: Number },
      },
      submittedByRole: {
        type: String,
        enum: ['citizen', 'official', 'inspector'],
        default: 'citizen',
      },
      submittedByEmail: { type: String },
      source: { type: String },
      notes: { type: String },
      submittedAt: { type: String },
      opticalInspection: {
        assessment: { type: String },
        damageType: { type: String },
        potholesDetected: { type: Number },
        confidence: { type: Number },
        summary: { type: String },
      },
      verificationStatus: {
        type: String,
        enum: ['pending_review', 'verified', 'rejected'],
        default: 'pending_review',
      },
      verifiedBy: { type: String },
      verifiedAt: { type: String },
      verificationNotes: { type: String },
      rejectionReason: { type: String },
    },
    rejectedResolution: {
      imageId: { type: String },
      fileName: { type: String },
      rejectedCode: { type: String },
      rejectedReason: { type: String },
      potholesDetected: { type: Number },
      confidence: { type: Number },
      width: { type: Number },
      height: { type: Number },
      boxes: { type: [Schema.Types.Mixed], required: false },
      distanceMeters: { type: Number },
      inspectedAt: { type: String },
    },
    resolutionAuditTrail: [
      {
        auditId: { type: String },
        action: { type: String },
        previousStatus: { type: String },
        newStatus: { type: String },
        timestamp: { type: String },
        performedByRole: { type: String },
        performedByEmail: { type: String },
        source: { type: String },
        notes: { type: String },
      },
    ],
  },
  {
    timestamps: true,
    bufferCommands: false,
  }
);

// Indexes (reportId is already indexed with unique: true on the schema definition)
reportSchema.index({ location: '2dsphere' }, { sparse: true });
reportSchema.index({ installationId: 1, createdAt: -1 });
reportSchema.index({ 'ai.damageType': 1, createdAt: -1, status: 1 });
reportSchema.index({ 'emailTrace.emailMessageId': 1 }, { sparse: true });
reportSchema.index({ 'emailTrace.emailThreadId': 1 }, { sparse: true });

export const ReportModel: Model<IReportDocument> =
  mongoose.models.Report || mongoose.model<IReportDocument>('Report', reportSchema);
