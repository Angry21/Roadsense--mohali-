import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { HistoryPage } from './HistoryPage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import type { ReportHistoryItem } from '@roadsense/shared';

const mockReports: ReportHistoryItem[] = [
  {
    reportId: 'RS-MHL-ABC123-DEF456',
    createdAt: '2026-10-07T10:30:00.000Z',
    location: {
      latitude: 30.7046,
      longitude: 76.7179,
      accuracyMeters: 12,
    },
    ai: {
      assessment: 'damaged',
      damageType: 'pothole',
      severity: 'high',
      description: 'Severe pothole in pavement.',
    },
    routingStatus: 'routed',
    suggestedAuthorityName: 'Municipal Corporation SAS Nagar (Mohali)',
    duplicate: {
      isPossibleDuplicate: true,
      matchedReportId: 'RS-MHL-PRIOR-999',
      distanceMeters: 18.2,
      reason: 'A recent report with the same damage type exists within 30 metres.',
    },
    status: 'duplicate',
  },
  {
    reportId: 'RS-MHL-UNROUTED-789',
    createdAt: '2026-10-07T09:15:00.000Z',
    location: null,
    ai: {
      assessment: 'damaged',
      damageType: 'crack',
      severity: 'low',
      description: 'Minor longitudinal crack.',
    },
    routingStatus: 'unrouted',
    suggestedAuthorityName: undefined,
    duplicate: {
      isPossibleDuplicate: false,
      matchedReportId: null,
      distanceMeters: null,
      reason: 'No recent nearby report with the same damage type was found.',
    },
    status: 'unrouted',
  },
];

function renderHistoryPage() {
  return render(
    <ReportProvider>
      <MemoryRouter initialEntries={['/history']}>
        <Routes>
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('HistoryPage Component (Public Pothole Library)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading spinner initially while fetching Public Pothole Library', async () => {
    let resolveReports!: (val: unknown) => void;
    const pendingPromise = new Promise((res) => {
      resolveReports = res;
    });

    vi.spyOn(apiClient, 'getReports').mockReturnValue(
      pendingPromise as unknown as ReturnType<typeof apiClient.getReports>
    );

    renderHistoryPage();

    expect(screen.getByText(/Loading Public Pothole Library…/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await act(async () => {
      resolveReports({
        ok: true,
        reports: [],
        requestId: 'req-hist-test',
      });
    });
  });

  it('renders empty state when no public reports match', async () => {
    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: [],
      requestId: 'req-empty',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText(/No reports found/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(/No public road damage reports have been submitted to Mohali RoadSense yet/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start a new report/i })).toHaveAttribute(
      'href',
      '/capture'
    );
  });

  it('renders report list with IDs, damage types, severities, and locations', async () => {
    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: mockReports,
      requestId: 'req-list',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText('RS-MHL-ABC123-DEF456')).toBeInTheDocument();
    });

    expect(screen.getByText('RS-MHL-UNROUTED-789')).toBeInTheDocument();
    expect(screen.getByText('pothole')).toBeInTheDocument();
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByText(/Municipal Corporation SAS Nagar/i)).toBeInTheDocument();
  });

  it('renders "Possible duplicate" banner when duplicate detection flags a candidate', async () => {
    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: mockReports,
      requestId: 'req-dup',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText(/Possible duplicate detected/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(/A recent report with the same damage type exists within 30 metres/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/RS-MHL-PRIOR-999/i)).toBeInTheDocument();
    expect(screen.getByText(/18.2m away/i)).toBeInTheDocument();

    // Verify safe terminology: NEVER "Confirmed duplicate"
    const textContent = document.body.textContent || '';
    expect(textContent).not.toContain('Confirmed duplicate');
  });

  it('renders unrouted report without GPS correctly', async () => {
    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: mockReports,
      requestId: 'req-unrouted',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText(/No GPS attached \(Unrouted\)/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Unrouted \(Statewide fallback\)/i)).toBeInTheDocument();
  });

  it('expands and collapses report details when toggled', async () => {
    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: mockReports,
      requestId: 'req-expand',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText('RS-MHL-ABC123-DEF456')).toBeInTheDocument();
    });

    // Initially collapsed
    expect(screen.queryByText(/Severe pothole in pavement/i)).not.toBeInTheDocument();

    // Click show details
    const showDetailsButtons = screen.getAllByRole('button', { name: /Show details ▼/i });
    fireEvent.click(showDetailsButtons[0]);

    expect(screen.getByText(/Severe pothole in pavement/i)).toBeInTheDocument();
    expect(screen.getByText(/This suggestion does not prove exact road ownership/i)).toBeInTheDocument();

    // Click hide details
    const hideDetailsButton = screen.getByRole('button', { name: /Hide details ▲/i });
    fireEvent.click(hideDetailsButton);

    expect(screen.queryByText(/Severe pothole in pavement/i)).not.toBeInTheDocument();
  });

  it('handles error state and allows retrying fetch', async () => {
    vi.spyOn(apiClient, 'getReports').mockRejectedValue(new Error('Database unavailable'));

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText(/Unable to load Public Pothole Library/i)).toBeInTheDocument();
    });

    const getSpy = vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: [],
      requestId: 'req-retry-ok',
    });

    const retryBtn = screen.getByRole('button', { name: /Retry/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalled();
    });
  });

  it('filters by Mohali area chip and status, hides citizen PII, and renders side-by-side before/after photos without citizen closure controls', async () => {
    const resolvedReport: ReportHistoryItem = {
      reportId: 'RS-MHL-FIXED-701',
      imageId: 'IMG-BEFORE-701',
      areaLabel: 'Sector 70',
      createdAt: '2026-12-04T08:00:00.000Z',
      location: { latitude: 30.7046, longitude: 76.7179, accuracyMeters: 10 },
      ai: { assessment: 'damaged', damageType: 'pothole', severity: null, description: 'Patched road.', modelConfidence: 0.89 },
      routingStatus: 'routed',
      suggestedAuthorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      duplicate: { isPossibleDuplicate: false, matchedReportId: null, distanceMeters: null, reason: 'Unique' },
      status: 'resolved',
      emailTrace: {
        status: 'AUTHORITY_RESPONSE_RECEIVED',
        sendReporterCopy: true,
        reporterEmail: 'secret.resident@example.com',
      } as any,
      resolution: {
        resolutionId: 'RES-701',
        afterPhoto: {
          imageId: 'IMG-AFTER-701',
          fileName: 'mohali_sector70_fixed_exif.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 120000,
          width: 1200,
          height: 800,
          sha256: 'deadbeef1234567890',
          uploadedAt: '2026-12-04T11:00:00.000Z',
        },
        location: { latitude: 30.70465, longitude: 76.71792, source: 'exif', distanceFromOriginalMeters: 14.2 },
        submittedByRole: 'official',
        notes: 'Asphalt patched.',
        submittedAt: '2026-12-04T11:00:00.000Z',
        verificationStatus: 'verified',
        verifiedBy: 'Authority Verified Email Pipeline',
        verificationNotes: 'All 4 gates passed',
        opticalInspection: {
          assessment: 'undamaged',
          damageType: null,
          potholesDetected: 0,
          confidence: 0,
          summary: 'Verified: 0 visible surface cavities detected via full-frame YOLOv8.',
        },
      },
    };

    const getSpy = vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: [resolvedReport],
      requestId: 'req-lib-1',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText('RS-MHL-FIXED-701')).toBeInTheDocument();
    });

    // Side-by-side before & after images present
    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute('src', '/api/images/IMG-BEFORE-701');
    expect(images[1]).toHaveAttribute('src', '/api/images/IMG-AFTER-701');
    expect(screen.getByText(/14.2m from original report/i)).toBeInTheDocument();

    // Expand details and confirm zero citizen email PII & zero citizen closure buttons
    fireEvent.click(screen.getByRole('button', { name: /Show details ▼/i }));
    const bodyText = document.body.textContent || '';
    expect(bodyText).not.toContain('secret.resident@example.com');
    expect(screen.queryByRole('button', { name: /Submit After-Repair Evidence/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Verify & Close Complaint/i })).not.toBeInTheDocument();

    // Area chip & status filter trigger API query parameters
    fireEvent.click(screen.getByRole('button', { name: 'Sector 70' }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith({ area: 'Sector 70', status: 'all' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Fixed / Resolved' }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith({ area: 'Sector 70', status: 'resolved' });
    });
  });

  it('renders cleanly when a report carries Mongoose default empty resolution without afterPhoto', async () => {
    const partialReport: ReportHistoryItem = {
      reportId: 'RS-MHL-PARTIAL-001',
      imageId: 'IMG-BEFORE-001',
      createdAt: '2026-12-04T20:05:46.369Z',
      location: { latitude: 30.7046, longitude: 76.7179, accuracyMeters: 10 },
      ai: { assessment: 'damaged', damageType: 'pothole', severity: null, description: '5 visible potholes.' },
      routingStatus: 'routed',
      suggestedAuthorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      duplicate: { isPossibleDuplicate: false, matchedReportId: null, distanceMeters: null, reason: 'Unique' },
      status: 'submitted_by_user',
      resolution: {
        submittedByRole: 'citizen',
        verificationStatus: 'pending_review',
      } as any,
    };

    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: [partialReport],
      requestId: 'req-partial-res',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText('RS-MHL-PARTIAL-001')).toBeInTheDocument();
    });
    expect(screen.getByText('Before-Repair Damage Photo')).toBeInTheDocument();
  });

  it('showcases rejected authority closure photo with red YOLOv8 defect boxes and error banner', async () => {
    const rejectedReport: ReportHistoryItem = {
      reportId: 'RS-MHL-REJ-001',
      imageId: 'IMG-BEFORE-REJ',
      createdAt: '2026-12-05T03:00:00.000Z',
      location: { latitude: 30.7046, longitude: 76.7179, accuracyMeters: 10 },
      ai: { assessment: 'damaged', damageType: 'pothole', severity: null, description: 'Open pothole.' },
      routingStatus: 'routed',
      suggestedAuthorityName: 'Municipal Corporation SAS Nagar (Mohali)',
      duplicate: { isPossibleDuplicate: false, matchedReportId: null, distanceMeters: null, reason: 'Unique' },
      status: 'submitted_by_user',
      rejectedResolution: {
        imageId: 'IMG-AFTER-REJECTED-001',
        fileName: 'mohali_phase7_fixed_exif.jpg',
        rejectedCode: 'RESIDUAL_DAMAGE_DETECTED',
        rejectedReason: 'Authority closure rejected: YOLOv8 post-repair optical inspection still detected 1 surface defect(s) (confidence: 41.7%). Ticket remains open.',
        potholesDetected: 1,
        confidence: 0.417,
        width: 640,
        height: 480,
        boxes: [{ x1: 120, y1: 160, x2: 280, y2: 290, confidence: 0.417, class: 'pothole' }],
        inspectedAt: '2026-12-05T03:35:36.000Z',
      },
    };

    vi.spyOn(apiClient, 'getReports').mockResolvedValue({
      ok: true,
      reports: [rejectedReport],
      requestId: 'req-rejected-photo',
    });

    renderHistoryPage();

    await waitFor(() => {
      expect(screen.getByText('RS-MHL-REJ-001')).toBeInTheDocument();
    });

    expect(screen.getByText('Authority Closure Photo Rejected — Ticket Remains Open')).toBeInTheDocument();
    expect(screen.getByText('✕ 1 Residual Pothole Still Visible (41.7%)')).toBeInTheDocument();

    const img = screen.getByAltText('Rejected after-repair evidence for RS-MHL-REJ-001') as HTMLImageElement;
    expect(img).toHaveAttribute('src', '/api/images/IMG-AFTER-REJECTED-001');

    const svg = screen.getByTestId('rejected-boxes-svg-RS-MHL-REJ-001');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('viewBox', '0 0 640 480');
  });
});
