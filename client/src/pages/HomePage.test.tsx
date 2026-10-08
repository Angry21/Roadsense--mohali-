import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from '../pages/HomePage';

function renderWithRouter(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('HomePage', () => {
  it('renders the main heading', () => {
    renderWithRouter(<HomePage />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Report road damage in Mohali/i)).toBeInTheDocument();
  });

  it('has a link to start reporting', () => {
    renderWithRouter(<HomePage />);
    const startLink = screen.getByRole('link', { name: /Start reporting/i });
    expect(startLink).toBeInTheDocument();
    expect(startLink).toHaveAttribute('href', '/capture');
  });

  it('displays the limitations section', () => {
    renderWithRouter(<HomePage />);
    expect(screen.getByText(/SAS Nagar \/ Mohali only/i)).toBeInTheDocument();
  });

  it('has a link to the sources page', () => {
    renderWithRouter(<HomePage />);
    const sourcesLink = screen.getByRole('link', { name: /View official sources/i });
    expect(sourcesLink).toBeInTheDocument();
    expect(sourcesLink).toHaveAttribute('href', '/sources');
  });

  it('mentions that submission is user-controlled', () => {
    renderWithRouter(<HomePage />);
    expect(
      screen.getByText(/final submission is always made by you/i)
    ).toBeInTheDocument();
  });
});
