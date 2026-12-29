import { fireEvent, render, screen } from '@testing-library/react';

import ReportParameterInput from './report-parameter-input.component';

vi.mock('./reports.resource', () => ({ useLocations: () => ({ locations: [] }) }));

const parameter = { label: 'Desde', name: 'startDate', required: true, type: 'java.util.Date' };

describe('ReportParameterInput', () => {
  it('shows the date that the schedule already had', () => {
    render(<ReportParameterInput onChange={vi.fn()} parameter={parameter} value="2026-03-05T12:00:00.000Z" />);

    expect(screen.getByLabelText('Desde')).toHaveValue('05/03/2026');
  });

  it('starts empty and sends the date that is written', () => {
    const onChange = vi.fn();
    render(<ReportParameterInput onChange={onChange} parameter={parameter} value={undefined} />);
    expect(screen.getByLabelText('Desde')).toHaveValue('');

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-25' } });

    expect(onChange).toHaveBeenCalledWith(new Date(2026, 11, 25).toISOString());
    expect(screen.getByLabelText('Desde')).toHaveValue('25/12/2026');
  });
});
