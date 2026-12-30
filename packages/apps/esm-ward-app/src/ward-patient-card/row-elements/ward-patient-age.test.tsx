import { render, screen } from '@testing-library/react';
import { mockPatientAlice } from 'test-utils';
import WardPatientAge from './ward-patient-age.component';

describe('The age of a patient', () => {
  beforeEach(() => {
    vi.useFakeTimers().setSystemTime(new Date('2026-07-22T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is as of today, and not as of when the server answered', () => {
    render(<WardPatientAge patient={mockPatientAlice} />);

    expect(screen.getByText('26 years 6 months 21 days')).toBeInTheDocument();
  });
});
