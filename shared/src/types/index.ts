// ─── Report lifecycle status ──────────────────────────────────────────────────
export type ReportStatus =
  | 'created'
  | 'image_ready'
  | 'location_ready'
  | 'analysing'
  | 'analysed'
  | 'routing'
  | 'routed'
  | 'duplicate_check'
  | 'complaint_ready'
  | 'review'
  | 'handoff_opened'
  | 'submitted_by_user'
  | 'reference_recorded'
  | 'needs_review'
  | 'unrouted'
  | 'duplicate'
  | 'cancelled'
  | 'failed';

// ─── AI analysis output ───────────────────────────────────────────────────────
export type ImageQuality = 'acceptable' | 'rejected';
export type DamageAssessment = 'damaged' | 'undamaged' | 'review';
export type DamageType =
  | 'pothole'
  | 'surface_breakup'
  | 'rut_or_depression'
  | 'failed_patch'
  | 'crack'
  | 'other';
export type DamageSeverity = 'low' | 'medium' | 'high' | 'unknown';

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence: number;
  class: string;
}

export interface RoadAnalysis {
  image_quality: ImageQuality;
  assessment: DamageAssessment;
  damage_type: DamageType | null;
  severity: DamageSeverity | null;
  description: string;
  reason: string;
  detection_count?: number;
  boxes?: BoundingBox[];
  model_confidence?: number;
  inference_time_ms?: number;
}

export interface AnalysisMeta {
  provider: string;
  model: string;
  schemaVersion: string;
  promptVersion: string;
}

// ─── Location ─────────────────────────────────────────────────────────────────
export interface LocationData {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string; // ISO-8601
}

// ─── Authority / routing registry ────────────────────────────────────────────
export type ChannelType = 'portal' | 'email' | 'phone' | 'whatsapp' | 'other';

export interface AuthorityChannel {
  type: ChannelType;
  label: string;
  url?: string;
  value?: string;
  sourceId?: string;
  sourceUrl: string;
  verifiedAt: string; // YYYY-MM-DD
}

export interface AuthorityScope {
  city: string;
  state: string;
  country: string;
}

export interface Authority {
  id: string;
  name: string;
  scope: AuthorityScope;
  channels: AuthorityChannel[];
  notes: string;
}

// ─── Routing result ───────────────────────────────────────────────────────────
export type RouteStatus = 'routed' | 'unrouted';

export interface RouteSource {
  sourceId: string;
  sourceUrl: string;
  verifiedAt: string;
  registryVersion: string;
}

export interface RouteChannel {
  type: ChannelType;
  label: string;
  url?: string;
  value?: string;
}

export interface RouteDetails {
  authorityId: string;
  authorityName: string;
  channel: RouteChannel;
}

export interface RouteFallbackChannel {
  authorityId: string;
  authorityName: string;
  channel: RouteChannel;
  sourceUrl: string;
  verifiedAt: string;
}

export interface RouteResult {
  status: RouteStatus;
  route?: RouteDetails;
  reason: string;
  source?: RouteSource;
  limitations?: string[];
  fallbackChannels?: RouteFallbackChannel[];
}

export interface RouteResponseSuccess {
  ok: true;
  status: 'routed';
  route: RouteDetails;
  reason: string;
  source: RouteSource;
  limitations: string[];
  requestId: string;
}

export interface RouteResponseUnrouted {
  ok: true;
  status: 'unrouted';
  reason: string;
  fallbackChannels: RouteFallbackChannel[];
  requestId: string;
}

export type RouteResponse = RouteResponseSuccess | RouteResponseUnrouted;

// ─── Complaint ────────────────────────────────────────────────────────────────
export interface ComplaintDraft {
  subject: string;
  body: string;
  locationNote?: string;
  generatedAt: string; // ISO-8601
  generatedByAI: boolean;
  templateVersion?: string;
  isEdited?: boolean;
  editedAt?: string; // ISO-8601
}

export type SubmissionMethod = 'portal' | 'email' | 'phone' | 'whatsapp' | 'other';

export interface SubmissionData {
  channelType?: ChannelType;
  handoffOpenedAt?: string; // ISO-8601
  submittedAt?: string; // ISO-8601
  submissionMethod?: SubmissionMethod;
  submissionConfirmedByUser?: boolean;
  referenceId?: string;
  referenceRecordedAt?: string; // ISO-8601
}

// ─── API standard response shapes ────────────────────────────────────────────
export interface HealthResponse {
  ok: true;
  service: 'roadsense-api';
  version: string;
  environment: string;
}

export interface ApiError {
  ok: false;
  error: {
    code: string;
    message: string;
  };
  requestId: string;
}

export interface AnalyzeResponse {
  ok: true;
  analysis: RoadAnalysis;
  meta: AnalysisMeta;
  requestId: string;
}

// ─── Image Evidence (Full-Frame Invariant) ───────────────────────────────────
/**
 * ImageEvidence represents the validated, complete image frame.
 *
 * CRITICAL INVARIANT:
 * The image used by RoadSense's AI pipeline must represent the complete
 * camera frame. No cropping (centre-crop, road band, pothole patch, ROI,
 * or canvas clipping) is permitted. The original full frame must remain available.
 */
export interface ImageEvidence {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  width: number;
  height: number;
}

// ─── Location Evidence & EXIF Metadata ─────────────────────────────────────────
export type LocationSource = 'exif' | 'manual' | 'browser' | 'none';

export interface ExifGpsResult {
  hasGps: boolean;
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  capturedAt: string | null; // ISO-8601 or EXIF date string
  source: LocationSource;
  error?: string;
}

export interface LocationEvidence {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string; // ISO-8601
  source?: LocationSource;
  altitudeMeters?: number;
}

// ─── Duplicate Detection ───────────────────────────────────────────────────────
export interface DuplicateCheckResult {
  isPossibleDuplicate: boolean;
  matchedReportId: string | null;
  distanceMeters: number | null;
  reason: string;
}

// ─── GeoJSON Point ─────────────────────────────────────────────────────────────
export interface GeoJsonPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

// ─── Report History & Persistence ─────────────────────────────────────────────
export interface ReportHistoryItem {
  reportId: string;
  createdAt: string;
  location: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
    source?: LocationSource;
  } | null;
  ai: {
    assessment: DamageAssessment;
    damageType: DamageType | null;
    severity: DamageSeverity | null;
    description: string;
  };
  routingStatus: 'routed' | 'unrouted';
  suggestedAuthorityName?: string;
  duplicate: DuplicateCheckResult;
  status: ReportStatus;
  complaint?: ComplaintDraft | null;
  submission?: SubmissionData | null;
}

export interface ReportHistoryResponse {
  ok: true;
  reports: ReportHistoryItem[];
  requestId: string;
}

export interface ReportCreateRequest {
  image: ImageEvidence;
  location: LocationEvidence | null;
  ai: {
    analysis: RoadAnalysis;
    meta: AnalysisMeta;
  };
  routing: RouteResult;
  complaint?: ComplaintDraft;
}

export interface ReportCreateResponse {
  ok: true;
  reportId: string;
  status: ReportStatus;
  duplicate: DuplicateCheckResult;
  complaint?: ComplaintDraft;
  requestId: string;
}

export interface ReportPatchRequest {
  status?: ReportStatus;
  complaint?: Partial<ComplaintDraft>;
  submission?: Partial<SubmissionData>;
}

export interface ReportPatchResponse {
  ok: true;
  reportId: string;
  status: ReportStatus;
  complaint?: ComplaintDraft;
  submission?: SubmissionData;
  requestId: string;
}

export interface ReportDetailResponse {
  ok: true;
  report: {
    reportId: string;
    createdAt: string;
    updatedAt: string;
    image: ImageEvidence;
    location: LocationEvidence | null;
    ai: {
      analysis: RoadAnalysis;
      meta: AnalysisMeta;
    };
    routing: RouteResult;
    duplicate: DuplicateCheckResult;
    status: ReportStatus;
    complaint?: ComplaintDraft;
    submission?: SubmissionData;
  };
  requestId: string;
}

// ─── Report Draft ─────────────────────────────────────────────────────────────
export interface ReportDraft {
  id: string;
  reportId?: string;
  image: ImageEvidence | null;
  location: LocationEvidence | null;
  analysis: RoadAnalysis | null;
  analysisMeta: AnalysisMeta | null;
  routing: RouteResult | null;
  duplicate: DuplicateCheckResult | null;
  complaint: ComplaintDraft | null;
  submission: SubmissionData | null;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

// ─── Report Lifecycle State Machine ──────────────────────────────────────────
export const ALLOWED_STATUS_TRANSITIONS: Record<ReportStatus, readonly ReportStatus[]> = {
  created: ['image_ready', 'cancelled', 'failed'],
  image_ready: ['location_ready', 'analysing', 'unrouted', 'needs_review', 'cancelled', 'failed'],
  location_ready: ['analysing', 'routing', 'unrouted', 'needs_review', 'cancelled', 'failed'],
  analysing: ['analysed', 'needs_review', 'failed'],
  analysed: ['location_ready', 'routing', 'unrouted', 'needs_review', 'failed'],
  routing: ['routed', 'unrouted', 'needs_review', 'failed'],
  routed: ['routing', 'duplicate_check', 'complaint_ready', 'failed'],
  duplicate_check: ['complaint_ready', 'duplicate', 'failed'],
  complaint_ready: ['review', 'handoff_opened', 'cancelled'],
  review: ['handoff_opened', 'complaint_ready', 'cancelled'],
  handoff_opened: ['submitted_by_user', 'cancelled', 'review'],
  submitted_by_user: ['reference_recorded', 'cancelled'],
  reference_recorded: [],
  needs_review: ['image_ready', 'analysing', 'cancelled'],
  unrouted: ['analysing', 'routing', 'duplicate_check', 'complaint_ready', 'review', 'cancelled'],
  duplicate: ['complaint_ready', 'review', 'cancelled'],
  cancelled: [],
  failed: ['created', 'image_ready', 'cancelled'],
};

export function canTransition(from: ReportStatus, to: ReportStatus): boolean {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

export function transitionReport(draft: ReportDraft, newStatus: ReportStatus): ReportDraft {
  if (!canTransition(draft.status, newStatus)) {
    throw new Error(
      `Illegal report state transition: cannot transition from '${draft.status}' to '${newStatus}'.`
    );
  }
  return {
    ...draft,
    status: newStatus,
    updatedAt: new Date().toISOString(),
  };
}

