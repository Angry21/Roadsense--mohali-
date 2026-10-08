import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ReferencePage } from './ReferencePage';
import { ReportProvider } from '../context/ReportContext';
import { apiClient } from '../services/apiClient';

function renderReferencePage(options: {
  reportId?: string;
  initialReference?: string;
} = {}) {
  const { reportId = 'RS-MHL-2026-001', initialReference = '' } = options;

  return render(
    <ReportProvider
      initialDraft={{
        id: 'draft-test-1',
        reportId,
        submission: {
          channelType: 'portal',
          submissionMethod: 'portal',
          submittedAt: '2026-10-07T12:10:00.000Z',
          submissionConfirmedByUser: true,
          referenceId: initialReference || undefined,
        },
        status: 'submitted_by_user',
      }}
    >
      <MemoryRouter initialEntries={['/reference']}>
        <Routes>
          <Route path="/reference" element={<ReferencePage />} />
          <Route path="/history" element={<div>History Page</div>} />
          <Route path="/handoff" element={<div>Handoff Page</div>} />
        </Routes>
      </MemoryRouter>
    </ReportProvider>
  );
}

describe('ReferencePage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders reference ID input and submission method selection', () => {
    renderReferencePage();
    expect(screen.getByRole('heading', { name: /record reference id/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/official reference \/ complaint id/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/submission method used/i)).toBeInTheDocument();
  });

  it('displays error if citizen clicks save with empty reference ID', () => {
    renderReferencePage();
    const saveButton = screen.getByRole('button', { name: /save reference id/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/please enter a valid reference or complaint id/i)).toBeInTheDocument();
    expect(screen.queryByText('History Page')).not.toBeInTheDocument();
  });

  it('saves reference ID, calls patchReport on server, and navigates to history', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patchReport').mockResolvedValue({
      ok: true,
      reportId: 'RS-MHL-2026-001',
      status: 'reference_recorded',
      requestId: 'test-req',
    });

    renderReferencePage();
    const input = screen.getByLabelText(/official reference \/ complaint id/i);
    fireEvent.change(input, { target: { value: 'MC-MHL-2026-789' } });

    const saveButton = screen.getByRole('button', { name: /save reference id/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        'RS-MHL-2026-001',
        expect.objectContaining({
          status: 'reference_recorded',
          submission: expect.objectContaining({
            referenceId: 'MC-MHL-2026-789',
            submissionMethod: 'portal',
          }),
        })
      );
      expect(screen.getByText('History Page')).toBeInTheDocument();
    });
  });

  it('navigates to history when citizen clicks "Skip for now"', () => {
    renderReferencePage();
    const skipButton = screen.getByRole('button', { name: /skip for now/i });
    fireEvent.click(skipButton);

    expect(screen.getByText('History Page')).toBeInTheDocument();
  });
});
