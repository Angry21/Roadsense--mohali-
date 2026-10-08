import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LocationPage } from './LocationPage';
import { ReportProvider } from '../context/ReportContext';
import * as geolocationHook from '../hooks/useGeolocation';
import type { ImageEvidence } from '@roadsense/shared';

const mockImageEvidence: ImageEvidence = {
  fileName: 'evidence.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1024,
  width: 1920,
  height: 1080,
};

function renderLocationPage(initialEntries = ['/location']) {
  return render(
    <ReportProvider
      initialDraft={{
        image: mockImageEvidence,
        status: 'image_ready',
      }}
    >
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/location" element={<LocationPage />} />
          <Route path="/capture" element={<div>Capture Page</div>} />
          <Route path="/analysis" element={<div>Destination Analysis Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('LocationPage Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders permission-not-requested state initially', () => {
    vi.spyOn(geolocationHook, 'useGeolocation').mockReturnValue({
      status: 'permission-not-requested',
      location: null,
      errorMessage: null,
      requestLocation: vi.fn(),
      reset: vi.fn(),
    });

    renderLocationPage();

    expect(screen.getByRole('heading', { name: /Road location/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Acquire GPS location/i })).toBeInTheDocument();
    expect(screen.getByText(/Why does RoadSense need your location/i)).toBeInTheDocument();
  });

  it('displays acquired coordinates and allows continuing to analysis', async () => {
    vi.spyOn(geolocationHook, 'useGeolocation').mockReturnValue({
      status: 'acquired',
      location: {
        latitude: 30.7046,
        longitude: 76.7179,
        accuracyMeters: 14.2,
        capturedAt: '2026-10-07T12:00:00.000Z',
      },
      errorMessage: null,
      requestLocation: vi.fn(),
      reset: vi.fn(),
    });

    renderLocationPage();

    expect(screen.getByText(/Location acquired successfully/i)).toBeInTheDocument();
    expect(screen.getByText('30.704600°')).toBeInTheDocument();
    expect(screen.getByText('76.717900°')).toBeInTheDocument();
    expect(screen.getByText(/± 14 metres/i)).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', {
      name: /Use this location and continue to analysis/i,
    });
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByText('Destination Analysis Page')).toBeInTheDocument();
    });
  });

  it('handles permission denied with option to continue unrouted', async () => {
    vi.spyOn(geolocationHook, 'useGeolocation').mockReturnValue({
      status: 'denied',
      location: null,
      errorMessage: 'Location access was not granted.',
      requestLocation: vi.fn(),
      reset: vi.fn(),
    });

    renderLocationPage();

    expect(screen.getAllByText(/Location access was not granted/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Try acquiring location again/i })).toBeInTheDocument();

    const unroutedBtn = screen.getByRole('button', {
      name: /Continue without location as unrouted report/i,
    });
    expect(unroutedBtn).toBeInTheDocument();

    fireEvent.click(unroutedBtn);

    await waitFor(() => {
      expect(screen.getByText('Destination Analysis Page')).toBeInTheDocument();
    });
  });

  it('provides accessible back button to return to capture without losing report', () => {
    renderLocationPage();

    const backLink = screen.getByRole('link', { name: /Back to image capture step/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink).toHaveAttribute('href', '/capture');
  });

  it('redirects to /capture if no image in draft', async () => {
    render(
      <ReportProvider initialDraft={{ image: null, status: 'created' }}>
        <MemoryRouter initialEntries={['/location']}>
          <Routes>
            <Route path="/location" element={<LocationPage />} />
            <Route path="/capture" element={<div>Capture Page</div>} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Capture Page')).toBeInTheDocument();
    });
  });

  it('displays photo EXIF GPS with Mohali service area validation and continues to analysis', async () => {
    render(
      <ReportProvider
        initialDraft={{
          image: mockImageEvidence,
          location: {
            latitude: 30.7046,
            longitude: 76.7179,
            accuracyMeters: 10,
            capturedAt: '2026-10-07T12:00:00.000Z',
            source: 'exif',
            altitudeMeters: 312,
          },
          status: 'location_ready',
        }}
      >
        <MemoryRouter initialEntries={['/location']}>
          <Routes>
            <Route path="/location" element={<LocationPage />} />
            <Route path="/analysis" element={<div>Destination Analysis Page</div>} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    expect(screen.getByText(/Photo GPS coordinates detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Image EXIF GPS/i)).toBeInTheDocument();
    expect(screen.getByText('30.704600°')).toBeInTheDocument();
    expect(screen.getByText('76.717900°')).toBeInTheDocument();
    expect(screen.getByText(/Supported Mohali service area/i)).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', {
      name: /Use this location and continue to analysis/i,
    });
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByText('Destination Analysis Page')).toBeInTheDocument();
    });
  });

  it('displays photo EXIF GPS with outside Mohali warning when outside envelope', () => {
    render(
      <ReportProvider
        initialDraft={{
          image: mockImageEvidence,
          location: {
            latitude: 28.6139,
            longitude: 77.209,
            accuracyMeters: 10,
            capturedAt: '2026-10-07T12:00:00.000Z',
            source: 'exif',
          },
          status: 'location_ready',
        }}
      >
        <MemoryRouter initialEntries={['/location']}>
          <Routes>
            <Route path="/location" element={<LocationPage />} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    expect(screen.getByText(/Photo GPS coordinates detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Outside Mohali service area/i)).toBeInTheDocument();
  });

  it('displays no GPS found in image banner when image has no GPS metadata', () => {
    vi.spyOn(geolocationHook, 'useGeolocation').mockReturnValue({
      status: 'permission-not-requested',
      location: null,
      errorMessage: null,
      requestLocation: vi.fn(),
      reset: vi.fn(),
    });

    render(
      <ReportProvider
        initialDraft={{
          image: mockImageEvidence,
          location: null,
          status: 'image_ready',
        }}
      >
        <MemoryRouter initialEntries={['/location']}>
          <Routes>
            <Route path="/location" element={<LocationPage />} />
          </Routes>
        </MemoryRouter>
      </ReportProvider>
    );

    expect(screen.getByText(/No GPS location found in this image/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Continue without location as unrouted report/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Acquire GPS location/i })
    ).toBeInTheDocument();
  });
});
