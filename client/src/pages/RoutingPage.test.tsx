import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RoutingPage } from './RoutingPage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import type { ImageEvidence, LocationEvidence, RoadAnalysis } from '@roadsense/shared';

const mockImage: ImageEvidence = {
  fileName: 'road_defect.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 2048,
  width: 1920,
  height: 1080,
};

const mockAnalysis: RoadAnalysis = {
  image_quality: 'acceptable',
  assessment: 'damaged',
  damage_type: 'pothole',
  severity: 'high',
  description: 'Deep pothole.',
  reason: 'Broken pavement.',
};

const mockLocation: LocationEvidence = {
  latitude: 30.7046,
  longitude: 76.7179,
  accuracyMeters: 12,
  capturedAt: '2026-10-07T12:00:00.000Z',
};

function renderRoutingPage(options: {
  location?: LocationEvidence | null;
  status?: any;
  initialEntries?: string[];
} = {}) {
  const { location = mockLocation, status = 'analysed', initialEntries = ['/routing'] } = options;

  return render(
    <ReportProvider
      initialDraft={{
        image: mockImage,
        location,
        analysis: mockAnalysis,
        status,
      }}
    >
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/routing" element={<RoutingPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
          <Route path="/analysis" element={<div>Analysis Page</div>} />
          <Route path="/complaint" element={<div>Complaint Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('RoutingPage Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects to /capture if no image exists in draft', async () => {
    render(
      <ReportProvider initialDraft={{ image: null, status: 'created' }}>
        <MemoryRouter initialEntries={['/routing']}>
          <Routes>
            <Route path="/routing" element={<RoutingPage />} />
            <Route path="/capture" element={<div>Capture Page</div>} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Capture Page')).toBeInTheDocument();
    });
  });

  it('displays loading spinner while evaluating service area', async () => {
    let resolveRoute!: (val: unknown) => void;
    const pendingPromise = new Promise((res) => {
      resolveRoute = res;
    });

    vi.spyOn(apiClient, 'route').mockReturnValue(
      pendingPromise as unknown as ReturnType<typeof apiClient.route>
    );

    renderRoutingPage();

    expect(screen.getByText(/Validating supported service area…/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    await act(async () => {
      resolveRoute({
        ok: true,
        status: 'routed',
        route: {
          authorityId: 'mc-mohali-general',
          authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
          channel: {
            type: 'portal',
            label: 'Official MC SAS Nagar grievance portal',
            url: 'https://e-nigam.punjab.gov.in',
          },
        },
        reason: 'Inside supported area.',
        source: {
          sourceId: 'S-001',
          sourceUrl: 'https://e-nigam.punjab.gov.in',
          verifiedAt: '2026-10-07',
          registryVersion: '1.0',
        },
        limitations: ['This route does not prove exact road ownership.'],
        requestId: 'req-1',
      });
    });
  });

  it('displays suggested official route with source and limitation for valid Mohali location', async () => {
    vi.spyOn(apiClient, 'route').mockResolvedValue({
      ok: true,
      status: 'routed',
      route: {
        authorityId: 'mc-mohali-general',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        channel: {
          type: 'portal',
          label: 'Official MC SAS Nagar grievance portal',
          url: 'https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001',
        },
      },
      reason: 'Your coordinates are inside the RoadSense-supported Mohali municipal service area.',
      source: {
        sourceId: 'S-001',
        sourceUrl: 'https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001',
        verifiedAt: '2026-10-07',
        registryVersion: '1.0',
      },
      limitations: [
        'This route does not prove exact road ownership.',
        'Road responsibility may belong to Municipal Corporation, PWD, GMADA, NHAI, or private entities.',
      ],
      requestId: 'test-routed-req',
    });

    renderRoutingPage();

    await waitFor(() => {
      expect(screen.getByText('Municipal Corporation SAS Nagar (Mohali)')).toBeInTheDocument();
    });

    // Check heading uses safe suggested wording
    expect(screen.getByRole('heading', { name: /Suggested official route/i })).toBeInTheDocument();

    // Check portal action link
    expect(screen.getByRole('link', { name: /Open official portal/i })).toHaveAttribute(
      'href',
      'https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001'
    );

    // Check Why this route
    expect(
      screen.getByText(/Your coordinates are inside the RoadSense-supported Mohali municipal service area/i)
    ).toBeInTheDocument();

    // Check Provenance
    expect(screen.getByText(/S-001/i)).toBeInTheDocument();
    expect(screen.getByText(/2026-10-07/i)).toBeInTheDocument();

    // Check Limitation
    expect(
      screen.getByText(/This route does not prove exact road ownership/i)
    ).toBeInTheDocument();

    // Check Navigation button
    expect(
      screen.getByRole('link', { name: /Continue to complaint draft/i })
    ).toBeInTheDocument();

    // CRITICAL: Ensure no claim of "Road owner" or "Responsible authority"
    const contentText = document.body.textContent || '';
    expect(contentText).not.toContain('Confirmed road owner');
    expect(contentText).not.toContain('Legal road owner');
  });

  it('displays unrouted notice and verified fallback channels when outside supported area', async () => {
    vi.spyOn(apiClient, 'route').mockResolvedValue({
      ok: true,
      status: 'unrouted',
      reason: 'Location is outside the supported Mohali service area.',
      fallbackChannels: [
        {
          authorityId: 'punjab-lg-general',
          authorityName: 'Punjab Local Government (mSewa / PGRS)',
          channel: {
            type: 'portal',
            label: 'mSewa grievance portal',
            url: 'https://e-nigam.punjab.gov.in/LGContact/ContactUs',
          },
          sourceUrl: 'https://e-nigam.punjab.gov.in/LGContact/ContactUs',
          verifiedAt: '2026-10-07',
        },
      ],
      requestId: 'test-unrouted-req',
    });

    renderRoutingPage();

    await waitFor(() => {
      expect(screen.getByText(/Location outside supported municipal area/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Location is outside the supported Mohali service area/i)).toBeInTheDocument();
    expect(screen.getByText('mSewa grievance portal')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Portal/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continue to complaint draft/i })).toBeInTheDocument();
  });

  it('handles reports without location (unrouted at location step)', () => {
    renderRoutingPage({ location: null, status: 'unrouted' });

    expect(screen.getByText(/Unrouted: No GPS attached/i)).toBeInTheDocument();
    expect(
      screen.getByText(/No GPS coordinates were attached to this report/i)
    ).toBeInTheDocument();
    expect(screen.getByText('mSewa Grievance Portal')).toBeInTheDocument();
    expect(screen.getByText('1800-1800-0172')).toBeInTheDocument();
  });

  it('allows retrying route evaluation on button click', async () => {
    vi.spyOn(apiClient, 'route').mockRejectedValue(new Error('Network failure'));

    renderRoutingPage();

    await waitFor(() => {
      expect(screen.getByText('Unable to evaluate route')).toBeInTheDocument();
    });

    const routeSpy = vi.spyOn(apiClient, 'route').mockResolvedValue({
      ok: true,
      status: 'routed',
      route: {
        authorityId: 'mc-mohali-general',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        channel: {
          type: 'portal',
          label: 'Official MC SAS Nagar grievance portal',
          url: 'https://e-nigam.punjab.gov.in',
        },
      },
      reason: 'Coordinates supported.',
      source: {
        sourceId: 'S-001',
        sourceUrl: 'https://e-nigam.punjab.gov.in',
        verifiedAt: '2026-10-07',
        registryVersion: '1.0',
      },
      limitations: ['This route does not prove exact road ownership.'],
      requestId: 'retry-req-ok',
    });

    const retryBtn = screen.getByRole('button', { name: /Retry routing evaluation/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(routeSpy).toHaveBeenCalled();
    });
  });

  it('provides back navigation to analysis', async () => {
    vi.spyOn(apiClient, 'route').mockResolvedValue({
      ok: true,
      status: 'routed',
      route: {
        authorityId: 'mc-mohali-general',
        authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
        channel: {
          type: 'portal',
          label: 'Official MC SAS Nagar grievance portal',
          url: 'https://e-nigam.punjab.gov.in',
        },
      },
      reason: 'Coordinates supported.',
      source: {
        sourceId: 'S-001',
        sourceUrl: 'https://e-nigam.punjab.gov.in',
        verifiedAt: '2026-10-07',
        registryVersion: '1.0',
      },
      limitations: ['This route does not prove exact road ownership.'],
      requestId: 'back-req',
    });

    renderRoutingPage();

    await waitFor(() => {
      const backLink = screen.getByRole('link', { name: /Back to analysis/i });
      expect(backLink).toBeInTheDocument();
      expect(backLink).toHaveAttribute('href', '/analysis');
    });
  });
});
