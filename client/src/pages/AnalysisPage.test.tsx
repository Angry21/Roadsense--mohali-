import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AnalysisPage } from './AnalysisPage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';
import type { ImageEvidence } from '@roadsense/shared';

const mockImageEvidence: ImageEvidence = {
  fileName: 'road_defect.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 2048,
  width: 1920,
  height: 1080,
};

const mockFile = new File(['mock-bytes'], 'road_defect.jpg', { type: 'image/jpeg' });

function renderAnalysisPage(initialEntries = ['/analysis']) {
  return render(
    <ReportProvider
      initialDraft={{
        image: mockImageEvidence,
        status: 'location_ready',
      }}
      initialImageFile={mockFile}
      initialPreviewUrl="blob:mock-url-preview"
    >
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/analysis" element={<AnalysisPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
          <Route path="/routing" element={<div>Routing Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('AnalysisPage Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects to /capture if no image exists in draft', async () => {
    render(
      <ReportProvider initialDraft={{ image: null, status: 'created' }}>
        <MemoryRouter initialEntries={['/analysis']}>
          <Routes>
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/capture" element={<div>Capture Page</div>} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Capture Page')).toBeInTheDocument();
    });
  });

  it('displays loading state while analysis is in progress', async () => {
    // Delay resolution to check loading UI
    let resolveAnalysis!: (val: unknown) => void;
    const pendingPromise = new Promise((resolve) => {
      resolveAnalysis = resolve;
    });

    vi.spyOn(apiClient, 'analyze').mockReturnValue(pendingPromise as unknown as ReturnType<typeof apiClient.analyze>);

    renderAnalysisPage();

    // Loading spinner must appear synchronously before the promise resolves
    expect(screen.getByText(/Analysing road condition…/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Resolve promise inside act() so React state updates flush cleanly
    await act(async () => {
      resolveAnalysis({
        ok: true,
        analysis: {
          image_quality: 'acceptable',
          assessment: 'damaged',
          damage_type: 'pothole',
          severity: 'high',
          description: 'Test pothole.',
          reason: 'Test reason.',
        },
        meta: {
          provider: 'mock',
          model: 'mock',
          schemaVersion: '1.0',
          promptVersion: '1.0',
        },
        requestId: 'test-req',
      });
    });
  });

  it('displays validated road damage assessment upon successful analysis', async () => {
    vi.spyOn(apiClient, 'analyze').mockResolvedValue({
      ok: true,
      analysis: {
        image_quality: 'acceptable',
        assessment: 'damaged',
        damage_type: 'pothole',
        severity: 'high',
        description: 'Severe depression with fractured edges.',
        reason: 'Missing asphalt layer exposing sub-base aggregate.',
      },
      meta: {
        provider: 'mock-ai-provider',
        model: 'mock-vision-v1',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
      requestId: 'analysis-123',
    });

    renderAnalysisPage();

    await waitFor(() => {
      expect(screen.getByText(/Road damage detected/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Severe depression with fractured edges/i)).toBeInTheDocument();
    expect(screen.getByText(/Missing asphalt layer exposing sub-base aggregate/i)).toBeInTheDocument();
    expect(screen.getByText(/Severity: high/i)).toBeInTheDocument();
    expect(screen.getByText(/Continue to routing/i)).toBeInTheDocument();
  });

  it('displays failure state with retry option when AI request fails', async () => {
    vi.spyOn(apiClient, 'analyze').mockRejectedValue(
      new Error('Road image analysis took too long. Please try again.')
    );

    renderAnalysisPage();

    await waitFor(() => {
      expect(screen.getByText(/Analysis could not be completed/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Road image analysis took too long/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /Retry AI analysis/i });
    expect(retryBtn).toBeInTheDocument();

    // Clicking retry invokes analyze again
    const analyzeSpy = vi.spyOn(apiClient, 'analyze').mockResolvedValue({
      ok: true,
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Clean surface.',
        reason: 'No defects.',
      },
      meta: {
        provider: 'mock',
        model: 'mock',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
      requestId: 'retry-req',
    });

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(analyzeSpy).toHaveBeenCalled();
    });
  });

  it('navigates to /capture when user clicks Retake photo', async () => {
    vi.spyOn(apiClient, 'analyze').mockResolvedValue({
      ok: true,
      analysis: {
        image_quality: 'acceptable',
        assessment: 'undamaged',
        damage_type: null,
        severity: null,
        description: 'Intact pavement.',
        reason: 'No visible cracks.',
      },
      meta: {
        provider: 'mock',
        model: 'mock',
        schemaVersion: '1.0',
        promptVersion: '1.0',
      },
      requestId: 'retake-test',
    });

    renderAnalysisPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retake photo/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Retake photo/i }));

    await waitFor(() => {
      expect(screen.getByText('Capture Page')).toBeInTheDocument();
    });
  });
});
