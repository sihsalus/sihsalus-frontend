import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MetricTile } from './metric-tile.component';

describe('MetricTile', () => {
  it('links the number to the page that explains it', () => {
    render(<MetricTile href="/openmrs/spa/home/appointments" label="Citas programadas hoy" value={12} />);

    expect(screen.getByRole('link', { name: /Citas programadas hoy\s*12/ })).toHaveAttribute(
      'href',
      '/openmrs/spa/home/appointments',
    );
  });

  it('is plain text when there is no page to open', () => {
    render(<MetricTile label="Consultas activas" value={3} />);

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('tells a real zero apart from a number that is not known yet', () => {
    const { rerender } = render(<MetricTile label="Pacientes en cola" value={0} />);
    expect(screen.getByText('0')).toBeInTheDocument();

    rerender(<MetricTile label="Pacientes en cola" value={undefined} />);
    expect(screen.getByText('--')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
