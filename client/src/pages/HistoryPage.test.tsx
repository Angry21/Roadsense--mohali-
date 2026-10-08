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

describe('HistoryPage Component (My Reports)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading spinner initially while fetching report history', async () => {
    let resolveReports!: (val: unknown) => void;
    const pendingPromise = new Promise((res) => {
      resolveReports = res;
    });

    vi.spyOn(apiClient, 'getReports').mockReturnValue(
      pendingPromise as unknown as ReturnType<typeof apiClient.getReports>
    );

    renderHistoryPage();

    expect(screen.getByText(/Loading your report history…/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await act(async () => {
      resolveReports({
        ok: true,
        reports: [],
        requestId: 'req-hist-test',
      });
    });
  });

  it('renders empty state when no reports have been saved', async () => {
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
      screen.getByText(/You haven't saved any road damage reports from this device yet/i)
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
      expect(screen.getByText(/Unable to load report history/i)).toBeInTheDocument();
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
});
