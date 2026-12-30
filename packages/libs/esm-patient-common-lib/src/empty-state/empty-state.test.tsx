import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { EmptyState } from '.';

describe('EmptyState', () => {
  it('renders an empty state widget card', () => {
    render(<EmptyState headerTitle="appointments" displayText="appointments" launchForm={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /appointments/i })).toBeInTheDocument();
    expect(screen.getByTitle(/empty data illustration/i)).toBeInTheDocument();
    expect(screen.getByText(/There are no appointments to display for this patient/i)).toBeInTheDocument();
  });

  it('renders punctuation in the display text without exposing HTML entities', () => {
    render(<EmptyState headerTitle="SOAP" displayText="physical exam / SOAP records" />);

    expect(
      screen.getByText(/There are no physical exam \/ SOAP records to display for this patient/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/&#x2F;/i)).not.toBeInTheDocument();
  });

  it('lowercases the title inside the sentence but keeps acronyms', () => {
    render(<EmptyState headerTitle="Tamizaje" displayText="Tamizaje de VIH (HTS)" launchForm={vi.fn()} />);

    expect(screen.getByText('There are no tamizaje de VIH (HTS) to display for this patient')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record tamizaje de VIH (HTS)' })).toBeInTheDocument();
  });

  it('renders a more precise message and other actions when they are provided', () => {
    render(
      <EmptyState displayText="allergies" headerTitle="Allergies" launchForm={vi.fn()} message="Not assessed">
        <button type="button">Confirm none</button>
      </EmptyState>,
    );

    expect(screen.getByText('Not assessed')).toBeInTheDocument();
    expect(screen.queryByText(/There are no allergies/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Confirm none',
      'Record allergies',
    ]);
  });

  it('renders a link that launches a form in the workspace when the launchForm prop is provided', async () => {
    const user = userEvent.setup();
    const launchForm = vi.fn();

    render(<EmptyState headerTitle="appointments" displayText="appointments" launchForm={launchForm} />);

    const recordAppointmentsLink = screen.getByText(/record appointments/i);
    expect(recordAppointmentsLink).toBeInTheDocument();

    await user.click(recordAppointmentsLink);

    expect(launchForm).toHaveBeenCalledTimes(1);
  });
});
