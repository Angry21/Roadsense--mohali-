import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StatusBadge } from './StatusBadge';
import type { ReportStatus } from '@roadsense/shared';

const ALL_STATUSES: ReportStatus[] = [
  'created', 'image_ready', 'location_ready', 'analysing', 'analysed',
  'routing', 'routed', 'duplicate_check', 'complaint_ready', 'review',
  'handoff_opened', 'submitted_by_user', 'reference_recorded',
  'acknowledged', 'in_progress', 'resolution_submitted', 'resolved', 'rejected_closure',
  'needs_review', 'unrouted', 'duplicate', 'cancelled', 'failed',
];

describe('StatusBadge', () => {
  it('renders without crashing for all statuses', () => {
    for (const status of ALL_STATUSES) {
      const { unmount } = render(
        <MemoryRouter><StatusBadge status={status} /></MemoryRouter>
      );
      unmount();
    }
  });

  it('has an accessible aria-label', () => {
    render(<MemoryRouter><StatusBadge status="routed" /></MemoryRouter>);
    const badge = screen.getByRole('generic', { name: /Status:/i });
    expect(badge).toBeInTheDocument();
  });

  it('renders "Routed" label for routed status', () => {
    render(<MemoryRouter><StatusBadge status="routed" /></MemoryRouter>);
    expect(screen.getByText('Routed')).toBeInTheDocument();
  });

  it('renders "Unrouted" label for unrouted status', () => {
    render(<MemoryRouter><StatusBadge status="unrouted" /></MemoryRouter>);
    expect(screen.getByText('Unrouted')).toBeInTheDocument();
  });
});
