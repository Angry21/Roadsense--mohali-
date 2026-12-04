import type {
  HealthResponse,
  ApiError,
  AnalyzeResponse,
  RouteResponse,
  ReportCreateRequest,
  ReportCreateResponse,
  ReportHistoryResponse,
  ReportDetailResponse,
  ReportPatchRequest,
  ReportPatchResponse,
} from '@roadsense/shared';

/**
 * API client for the RoadSense backend.
 *
 * All requests are prefixed with /api.
 * In development, Vite proxies /api → http://localhost:4000.
 *
 * SECURITY INVARIANT:
 * - No AI API key, MongoDB URI, or other secret may appear here.
 * - All secrets live in the server environment only.
 */

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';

/**
 * Manage local browser/device installation ID.
 * NOTE: This is an MVP convenience mechanism for local history, NOT authentication.
 */
export function getInstallationId(): string {
  const KEY = 'roadsense_installation_id';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? `inst-${crypto.randomUUID()}`
          : `inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'fallback-installation-id';
  }
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly requestId: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const requestId =
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}`;
  const installationId = getInstallationId();

  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': requestId,
      'X-RoadSense-Installation-Id': installationId,
      ...(init?.headers ?? {}),
    },
  });

  const data = await response.json() as T | ApiError;

  if (!response.ok) {
    const errorData = data as ApiError;
    throw new ApiClientError(
      errorData.error?.code ?? 'UNKNOWN_ERROR',
      errorData.error?.message ?? 'An unexpected error occurred.',
      errorData.requestId ?? requestId,
      response.status
    );
  }

  return data as T;
}

export const apiClient = {
  /**
   * GET /api/health
   * Check that the backend is running.
   */
  health(): Promise<HealthResponse> {
    return request<HealthResponse>('/health', { method: 'GET' });
  },

  /**
   * POST /api/analyze
   * Send the complete uncropped road image to the AI vision pipeline.
   */
  async analyze(file: File, requestId?: string): Promise<AnalyzeResponse> {
    const formData = new FormData();
    formData.append('image', file);
    if (requestId) {
      formData.append('requestId', requestId);
    }

    const reqId =
      requestId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}`);

    const response = await fetch(`${BASE_URL}/analyze`, {
      method: 'POST',
      headers: {
        'X-Request-ID': reqId,
      },
      body: formData,
    });

    const data = (await response.json()) as AnalyzeResponse | ApiError;

    if (!response.ok) {
      const errorData = data as ApiError;
      throw new ApiClientError(
        errorData.error?.code ?? 'UNKNOWN_ERROR',
        errorData.error?.message ?? 'AI vision analysis failed.',
        errorData.requestId ?? reqId,
        response.status
      );
    }

    return data as AnalyzeResponse;
  },

  /**
   * POST /api/route
   * Resolve GPS coordinates to a suggested official complaint channel.
   */
  route(data: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
  }): Promise<RouteResponse> {
    return request<RouteResponse>('/route', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * POST /api/reports
   * Persist a completed report draft and run duplicate detection.
   */
  saveReport(data: ReportCreateRequest): Promise<ReportCreateResponse> {
    return request<ReportCreateResponse>('/reports', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * GET /api/reports
   * Retrieve Public Pothole Library reports with optional Mohali area and status filters.
   */
  getReports(filters?: { area?: string; status?: string }): Promise<ReportHistoryResponse> {
    const params = new URLSearchParams();
    if (filters?.area && filters.area.trim().length > 0) {
      params.set('area', filters.area.trim());
    }
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    const qs = params.toString();
    return request<ReportHistoryResponse>(`/reports${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },

  /**
   * GET /api/reports/:id
   * Retrieve details of a specific report.
   */
  getReport(id: string): Promise<ReportDetailResponse> {
    return request<ReportDetailResponse>(`/reports/${id}`, {
      method: 'GET',
    });
  },

  /**
   * PATCH /api/reports/:id
   * Update complaint draft, submission status, or reference ID.
   */
  patchReport(id: string, patch: ReportPatchRequest): Promise<ReportPatchResponse> {
    return request<ReportPatchResponse>(`/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  /**
   * GET /api/email/authority-recipient
   * Retrieve active authority recipient details (demo vs official).
   */
  getAuthorityRecipient(): Promise<{
    ok: true;
    recipient: { email: string; mode: 'demo' | 'official'; label: string; isOfficial: boolean };
  }> {
    return request<{
      ok: true;
      recipient: { email: string; mode: 'demo' | 'official'; label: string; isOfficial: boolean };
    }>('/email/authority-recipient', {
      method: 'GET',
    });
  },

  /**
   * POST /api/reports/:id/submit-email
   * Submit complaint email directly via server EmailProvider (Phase 10 & 19).
   */
  submitComplaintEmail(
    reportId: string,
    data: {
      reporterEmail?: string;
      sendReporterCopy: boolean;
      subject?: string;
      body?: string;
    }
  ): Promise<{
    ok: true;
    reportId: string;
    emailMessageId: string;
    emailThreadId: string;
    status: 'EMAIL_SENT';
    recipient: string;
    cc?: string;
    sentAt: string;
    authorityMode: 'demo' | 'official';
    isOfficial: boolean;
  }> {
    return request(`/reports/${reportId}/submit-email`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * GET /api/reports/:id/email-status
   * Retrieve email delivery and response status for report.
   */
  getEmailStatus(reportId: string): Promise<{
    ok: true;
    reportId: string;
    status: string;
    emailTrace: any;
  }> {
    return request(`/reports/${reportId}/email-status`, {
      method: 'GET',
    });
  },

  /**
   * POST /api/email/simulate-reply
   * Simulate authority reply for live demonstration (Phase 15 & 20).
   */
  simulateReply(
    reportId: string,
    body?: string,
    subject?: string,
    formatId?: string
  ): Promise<{
    ok: true;
    reportId: string;
    authorityResponse: any;
    forwardedToCitizen?: boolean;
    status: string;
  }> {
    return request('/email/simulate-reply', {
      method: 'POST',
      body: JSON.stringify({ reportId, body, subject, formatId }),
    });
  },

  /**
   * POST /api/email/sync-replies
   * Synchronize authority replies.
   */
  syncReplies(): Promise<{
    ok: true;
    matchedCount: number;
    unmatchedCount: number;
    updatedReports: string[];
  }> {
    return request('/email/sync-replies', {
      method: 'POST',
    });
  },

  /**
   * POST /api/reports/:id/intelligence
   * Re-evaluate civic intelligence with citizen observations and update complaint draft.
   */
  recomputeIntelligence(
    reportId: string,
    data: {
      citizenObservations?: any;
      style?: 'standard' | 'priority_inspection' | 'accessibility_focused';
      locationNote?: string;
    }
  ): Promise<{
    ok: true;
    reportId: string;
    intelligence: any;
    draft: any;
    requestId: string;
  }> {
    return request(`/reports/${reportId}/intelligence`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * POST /api/reports/:id/resolution
   * Submit mandatory after-repair photographic evidence to close or request verification.
   */
  async submitResolution(
    reportId: string,
    file: File,
    notes?: string,
    location?: { latitude: number; longitude: number; accuracyMeters?: number; source?: string },
    submittedByRole: 'citizen' | 'official' | 'inspector' = 'citizen',
    submittedByEmail?: string
  ): Promise<{
    ok: true;
    reportId: string;
    status: any;
    resolution: any;
    resolutionAuditTrail: any[];
    requestId: string;
  }> {
    const formData = new FormData();
    formData.append('image', file);
    if (notes) formData.append('notes', notes);
    formData.append('submittedByRole', submittedByRole);
    if (submittedByEmail) formData.append('submittedByEmail', submittedByEmail);
    if (location) {
      formData.append('latitude', String(location.latitude));
      formData.append('longitude', String(location.longitude));
      if (location.accuracyMeters) formData.append('accuracyMeters', String(location.accuracyMeters));
      if (location.source) formData.append('source', location.source);
    }

    const reqId =
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}`;
    const installationId = getInstallationId();

    const response = await fetch(`${BASE_URL}/reports/${reportId}/resolution`, {
      method: 'POST',
      headers: {
        'X-Request-ID': reqId,
        'X-RoadSense-Installation-Id': installationId,
      },
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new ApiClientError(
        data.error?.code ?? 'RESOLUTION_FAILED',
        data.error?.message ?? 'Failed to submit resolution evidence.',
        data.requestId ?? reqId,
        response.status
      );
    }
    return data;
  },

  /**
   * POST /api/reports/:id/verify-resolution
   * Review, verify, or reject after-repair closure.
   */
  verifyResolution(
    reportId: string,
    data: {
      action: 'verify' | 'reject';
      verifiedBy?: string;
      performedByRole?: string;
      verificationNotes?: string;
      rejectionReason?: string;
    }
  ): Promise<{
    ok: true;
    reportId: string;
    status: any;
    resolution: any;
    resolutionAuditTrail: any[];
    requestId: string;
  }> {
    return request(`/reports/${reportId}/verify-resolution`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};

