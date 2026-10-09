import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ComplaintPage } from './ComplaintPage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import type { ImageEvidence, LocationEvidence, RoadAnalysis, RouteResult } from '@roadsense/shared';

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
  description: 'Deep dangerous pothole.',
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

function renderComplaintPage(options: {
  hasImage?: boolean;
  duplicate?: boolean;
  unrouted?: boolean;
} = {}) {
  const { hasImage = true, duplicate = false, unrouted = false } = options;

  return render(
    <ReportProvider
      initialDraft={{
        id: 'draft-test-1',
        reportId: 'RS-MHL-2026-001',
        image: hasImage ? mockImage : null,
        location: unrouted ? null : mockLocation,
        analysis: mockAnalysis,
        routing: unrouted ? { status: 'unrouted', reason: 'Outside boundary' } : mockRouting,
        duplicate: duplicate
          ? {
              isPossibleDuplicate: true,
              matchedReportId: 'RS-MHL-2026-PREV',
              distanceMeters: 25,
              reason: 'Previous report 25m away within 14 days.',
            }
          : {
              isPossibleDuplicate: false,
              matchedReportId: null,
              distanceMeters: null,
              reason: 'No duplicates nearby.',
            },
        status: 'complaint_ready',
      }}
    >
      <MemoryRouter initialEntries={['/complaint']}>
        <Routes>
          <Route path="/complaint" element={<ComplaintPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
          <Route path="/handoff" element={<div>Handoff Page</div>} />
          <Route path="/routing" element={<div>Routing Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('ComplaintPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('redirects to /capture if no image is present in draft', () => {
    renderComplaintPage({ hasImage: false });
    expect(screen.getByText('Capture Page')).toBeInTheDocument();
  });

  it('renders generated draft subject and body based on report analysis', () => {
    renderComplaintPage();
    expect(screen.getByRole('heading', { name: /complaint draft/i })).toBeInTheDocument();

    const subjectInput = screen.getByLabelText(/complaint subject/i) as HTMLInputElement;
    expect(subjectInput.value).toBe('Road Damage Complaint – Pothole – RS-MHL-2026-001');

    const bodyInput = screen.getByLabelText(/complaint message/i) as HTMLTextAreaElement;
    expect(bodyInput.value).toContain('Municipal Corporation SAS Nagar (Mohali)');
    expect(bodyInput.value).toContain('30.704600° N');
    expect(bodyInput.value).toContain('76.717900° E');
  });

  it('displays duplicate warning banner when report is marked as possible duplicate', () => {
    renderComplaintPage({ duplicate: true });
    expect(screen.getByText(/possible duplicate report detected/i)).toBeInTheDocument();
    expect(screen.getByText(/previous report 25m away/i)).toBeInTheDocument();
  });

  it('allows user to edit subject, body, and add location notes', () => {
    renderComplaintPage();
    const subjectInput = screen.getByLabelText(/complaint subject/i) as HTMLInputElement;
    const bodyInput = screen.getByLabelText(/complaint body/i) as HTMLTextAreaElement;

    fireEvent.change(subjectInput, { target: { value: 'Urgent: Crater in road' } });
    fireEvent.change(bodyInput, { target: { value: 'Repairs needed urgently near the roundabout.' } });

    expect(subjectInput.value).toBe('Urgent: Crater in road');
    expect(bodyInput.value).toBe('Repairs needed urgently near the roundabout.');
    expect(screen.getByText('Customized')).toBeInTheDocument();
  });

  it('resets edited text back to original generated draft when reset button is clicked', () => {
    renderComplaintPage();
    const subjectInput = screen.getByLabelText(/complaint subject/i) as HTMLInputElement;

    fireEvent.change(subjectInput, { target: { value: 'Modified Subject' } });
    expect(subjectInput.value).toBe('Modified Subject');

    const resetButton = screen.getByRole('button', { name: /reset to generated draft/i });
    fireEvent.click(resetButton);

    expect(subjectInput.value).toContain('Road Damage Complaint');
  });

  it('copies complaint text to clipboard with user feedback', async () => {
    renderComplaintPage();
    const copyButton = screen.getByRole('button', { name: /copy complaint text to clipboard/i });

    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
      expect(screen.getByText(/copied!/i)).toBeInTheDocument();
    });
  });

  it('validates non-empty subject and body before navigating to handoff', async () => {
    renderComplaintPage();
    const subjectInput = screen.getByLabelText(/complaint subject/i);
    fireEvent.change(subjectInput, { target: { value: '   ' } });

    const continueButton = screen.getByRole('button', { name: /continue to official handoff/i });
    fireEvent.click(continueButton);

    expect(screen.getByText(/subject cannot be empty/i)).toBeInTheDocument();
    expect(screen.queryByText('Handoff Page')).not.toBeInTheDocument();
  });

  it('patches report on server and transitions to handoff on valid continue', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patchReport').mockResolvedValue({
      ok: true,
      reportId: 'RS-MHL-2026-001',
      status: 'review',
      requestId: 'test-req',
    });

    renderComplaintPage();
    const continueButton = screen.getByRole('button', { name: /continue to official handoff/i });
    fireEvent.click(continueButton);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        'RS-MHL-2026-001',
        expect.objectContaining({
          status: 'review',
          complaint: expect.objectContaining({
            subject: expect.stringContaining('Road Damage Complaint'),
          }),
        })
      );
      expect(screen.getByText('Handoff Page')).toBeInTheDocument();
    });
  });

  it('allows switching between dynamic grievance formats', () => {
    renderComplaintPage();
    const urgentButton = screen.getByText(/urgent safety/i);
    fireEvent.click(urgentButton);

    const bodyInput = screen.getByLabelText(/complaint message/i) as HTMLTextAreaElement;
    expect(bodyInput.value).toContain('Safety Impact Claims:');
    expect(bodyInput.value).toContain('Two-Wheeler Hazard');
  });

  it('allows shuffling dynamic claim phrasing with the Shuffle Claims button', () => {
    renderComplaintPage();
    const shuffleButton = screen.getByRole('button', { name: /shuffle claims/i });
    const bodyInput = screen.getByLabelText(/complaint message/i) as HTMLTextAreaElement;

    fireEvent.click(shuffleButton);
    expect(bodyInput.value).toBeDefined();
    expect(bodyInput.value).toContain('RS-MHL-2026-001');
  });

  it('displays the official email dispatch route envelope preview', () => {
    renderComplaintPage();
    expect(screen.getByText(/pangelenepangelene@gmail.com/i)).toBeInTheDocument();
    expect(screen.getByText(/onlydemo2112@gmail.com/i)).toBeInTheDocument();
  });
});
