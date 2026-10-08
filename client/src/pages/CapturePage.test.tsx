import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CapturePage } from './CapturePage';
import { ReportProvider } from '../context/ReportContext';
import * as imageValidation from '../utils/imageValidation';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ReportProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </ReportProvider>
  );
}

describe('CapturePage Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders initial capture controls and disabled continue button', () => {
    renderWithProviders(<CapturePage />);

    expect(screen.getByRole('heading', { name: /Capture road photo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Take photo using camera/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Upload photo from device gallery or files/i })
    ).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', { name: /Continue to location step/i });
    expect(continueBtn).toBeDisabled();
  });

  it('displays full-frame preview and metadata when valid image is selected', async () => {
    vi.spyOn(imageValidation, 'validateImage').mockResolvedValue({
      valid: true,
      evidence: {
        fileName: 'road_damage_evidence.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2 * 1024 * 1024,
        width: 1920,
        height: 1080,
      },
    });

    const { container } = renderWithProviders(<CapturePage />);

    const fileInput = container.querySelector('#file-upload-input') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const file = new File(['mock-image-bytes'], 'road_damage_evidence.jpg', {
      type: 'image/jpeg',
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      // Check full-frame preview rendered
      const previewImg = screen.getByTestId('evidence-image-preview');
      expect(previewImg).toBeInTheDocument();
      // Verify object-contain is used for full-frame invariant
      expect(previewImg.className).toContain('object-contain');
    });

    // Check dimensions and metadata displayed
    expect(screen.getByText('1920 × 1080 px')).toBeInTheDocument();
    expect(screen.getByText('2.0 MB')).toBeInTheDocument();
    expect(screen.getByText(/jpeg/i)).toBeInTheDocument();

    // Continue button is now enabled
    const continueBtn = screen.getByRole('button', { name: /Continue to location step/i });
    expect(continueBtn).not.toBeDisabled();
  });

  it('displays validation error when invalid image is selected', async () => {
    vi.spyOn(imageValidation, 'validateImage').mockResolvedValue({
      valid: false,
      code: 'IMG_TOO_LARGE',
      message: 'Image is too large. Maximum supported size is 10 MB.',
    });

    const { container } = renderWithProviders(<CapturePage />);

    const fileInput = container.querySelector('#file-upload-input') as HTMLInputElement;
    const file = new File(['oversized'], 'huge.jpg', { type: 'image/jpeg' });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Image is too large/i)).toBeInTheDocument();
    });

    // Continue button remains disabled
    const continueBtn = screen.getByRole('button', { name: /Continue to location step/i });
    expect(continueBtn).toBeDisabled();
  });

  it('allows removing the image and returns to empty capture state', async () => {
    vi.spyOn(imageValidation, 'validateImage').mockResolvedValue({
      valid: true,
      evidence: {
        fileName: 'test.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        width: 800,
        height: 600,
      },
    });

    const { container } = renderWithProviders(<CapturePage />);

    const fileInput = container.querySelector('#file-upload-input') as HTMLInputElement;
    const file = new File(['test'], 'test.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Remove selected photo/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Remove selected photo/i }));

    expect(screen.queryByTestId('evidence-image-preview')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Take photo using camera/i })).toBeInTheDocument();
  });
});
