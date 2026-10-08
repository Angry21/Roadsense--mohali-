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
   * Retrieve report history for the current installation.
   */
  getReports(): Promise<ReportHistoryResponse> {
    return request<ReportHistoryResponse>('/reports', {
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
};
