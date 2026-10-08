import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { HandoffPage } from './HandoffPage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import type { ImageEvidence, LocationEvidence, RoadAnalysis, RouteResult, ComplaintDraft } from '@roadsense/shared';

const mockImage: ImageEvidence = {
  fileName: 'road_damage.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1024,
  width: 1920,
  height: 1080,
};

const mockAnalysis: RoadAnalysis = {
  image_quality: 'acceptable',
  assessment: 'damaged',
  damage_type: 'pothole',
  severity: 'high',
  description: 'Deep pothole.',
  reason: 'Visual pavement void.',
};

const mockLocation: LocationEvidence = {
  latitude: 30.7046,
  longitude: 76.7179,
  accuracyMeters: 10,
  capturedAt: '2026-10-07T12:00:00.000Z',
};

const mockRouting: RouteResult = {
  status: 'routed',
  route: {
    authorityId: 'mc-mohali',
    authorityName: 'Municipal Corporation SAS Nagar (Mohali)',
    channel: {
      type: 'portal',
      label: 'MC Mohali Citizen Portal',
      url: 'https://mcmohali.punjab.gov.in/grievance',
    },
  },
  source: {
    sourceId: 'src-mc-mohali',
    sourceUrl: 'https://mcmohali.punjab.gov.in',
    registryVersion: '1.0.0',
    verifiedAt: '2026-03-01',
  },
  limitations: ['Does not prove road ownership.'],
  reason: 'Within SAS Nagar municipal boundary.',
};

const mockComplaint: ComplaintDraft = {
  subject: 'Road Damage Grievance: Pothole (High Severity)',
  body: 'To: Municipal Corporation SAS Nagar (Mohali)\n\nPlease repair pothole.',
  templateVersion: '1.0.0',
  generatedAt: '2026-10-07T12:05:00.000Z',
  generatedByAI: true,
  isEdited: false,
};

function renderHandoffPage(options: {
  hasImage?: boolean;
  routing?: RouteResult | null;
} = {}) {
  const { hasImage = true, routing = mockRouting } = options;

  return render(
    <ReportProvider
      initialDraft={{
        id: 'draft-test-1',
        reportId: 'RS-MHL-2026-001',
        image: hasImage ? mockImage : null,
        location: mockLocation,
        analysis: mockAnalysis,
        routing,
        complaint: mockComplaint,
        status: 'review',
      }}
    >
      <MemoryRouter initialEntries={['/handoff']}>
        <Routes>
          <Route path="/handoff" element={<HandoffPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
          <Route path="/reference" element={<div>Reference Page</div>} />
          <Route path="/history" element={<div>History Page</div>} />
          <Route path="/complaint" element={<div>Complaint Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('HandoffPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'open').mockImplementation(() => null);
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('redirects to /capture if no image is present in draft', () => {
    renderHandoffPage({ hasImage: false });
    expect(screen.getByText('Capture Page')).toBeInTheDocument();
  });

  it('displays civic disclaimer emphasizing that RoadSense does not submit automatically', () => {
    renderHandoffPage();
    expect(screen.getByText(/citizen action required/i)).toBeInTheDocument();
    expect(
      screen.getByText(/roadsense does not submit complaints on your behalf/i)
    ).toBeInTheDocument();
  });

  it('opens portal in new window and transitions status to handoff_opened', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patchReport').mockResolvedValue({
      ok: true,
      reportId: 'RS-MHL-2026-001',
      status: 'handoff_opened',
      requestId: 'test-req',
    });

    renderHandoffPage();
    const openPortalButton = screen.getByRole('button', {
      name: /open official complaint portal in new window/i,
    });

    await act(async () => {
      fireEvent.click(openPortalButton);
    });

    expect(window.open).toHaveBeenCalledWith(
      'https://mcmohali.punjab.gov.in/grievance',
      '_blank',
      'noopener,noreferrer'
    );

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        'RS-MHL-2026-001',
        expect.objectContaining({
          status: 'handoff_opened',
          submission: expect.objectContaining({
            submissionMethod: 'portal',
          }),
        })
      );
    });
  });

  it('allows citizen to copy individual fields for form filling', async () => {
    renderHandoffPage();
    const copySubjectBtn = screen.getByText(/copy subject/i);
    fireEvent.click(copySubjectBtn);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(mockComplaint.subject);
      expect(screen.getByText(/copied subject/i)).toBeInTheDocument();
    });
  });

  it('navigates to /reference when citizen confirms submission via "Yes, I submitted it"', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patchReport').mockResolvedValue({
      ok: true,
      reportId: 'RS-MHL-2026-001',
      status: 'submitted_by_user',
      requestId: 'test-req',
    });

    renderHandoffPage();
    const confirmButton = screen.getByRole('button', {
      name: /confirm user submitted complaint/i,
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        'RS-MHL-2026-001',
        expect.objectContaining({
          status: 'submitted_by_user',
          submission: expect.objectContaining({
            submissionConfirmedByUser: true,
          }),
        })
      );
      expect(screen.getByText('Reference Page')).toBeInTheDocument();
    });
  });

  it('navigates to /history when citizen chooses "Submit later"', () => {
    renderHandoffPage();
    const laterButton = screen.getByRole('button', {
      name: /save for later and return to my reports/i,
    });
    fireEvent.click(laterButton);

    expect(screen.getByText('History Page')).toBeInTheDocument();
  });

  it('renders verified Punjab Local Government fallback channels for unrouted reports', () => {
    const unroutedRouting: RouteResult = {
      status: 'unrouted',
      reason: 'Outside municipal boundary',
      limitations: ['Does not prove road ownership.'],
      source: {
        sourceId: 'S-003',
        sourceUrl: 'https://e-nigam.punjab.gov.in/LGContact/ContactUs',
        registryVersion: '1.0.0',
        verifiedAt: '2026-10-07',
      },
    };

    renderHandoffPage({ routing: unroutedRouting });

    expect(screen.getByText('Punjab Local Government (Statewide fallback)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /mSewa Grievance Portal/i })).toHaveAttribute(
      'href',
      'https://e-nigam.punjab.gov.in/LGContact/ContactUs'
    );
    expect(screen.getByRole('link', { name: /Punjab LG Helpline/i })).toHaveAttribute(
      'href',
      'tel:180018000172'
    );
    expect(screen.getByRole('link', { name: /WhatsApp Grievance/i })).toHaveAttribute(
      'href',
      'https://wa.me/918750975975'
    );
  });
});
