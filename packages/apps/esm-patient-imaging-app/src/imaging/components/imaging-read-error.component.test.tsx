import { render, screen } from '@testing-library/react';
import ImagingReadError from './imaging-read-error.component';

describe('ImagingReadError', () => {
  it('explains what to do when the user has no access', () => {
    const error = Object.assign(new Error('private backend details'), { response: { status: 403 } });
    render(<ImagingReadError error={error} headerTitle="Studies" />);
    expect(screen.getByText('Your user cannot see this information.')).toBeInTheDocument();
    expect(screen.getByText('Ask support to give your user access to medical images.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Studies' })).not.toBeInTheDocument();
  });

  it.each([
    new Error('private backend details'),
    Object.assign(new Error('private backend details'), { response: { status: 500 } }),
  ])('shows the shared error message for any other failure', (error) => {
    render(<ImagingReadError error={error} headerTitle="Studies" />);
    expect(screen.getByRole('heading', { name: 'Studies' })).toBeInTheDocument();
    expect(screen.queryByText('Your user cannot see this information.')).not.toBeInTheDocument();
    expect(screen.queryByText(/private backend details/)).not.toBeInTheDocument();
  });
});
