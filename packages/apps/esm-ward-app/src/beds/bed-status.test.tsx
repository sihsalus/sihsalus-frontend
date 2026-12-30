import { render, screen } from '@testing-library/react';
import { type BedStatus } from '../types';
import EmptyBed from './empty-bed.component';

describe('Status of an empty bed', () => {
  it.each<[BedStatus, string]>([
    ['AVAILABLE', 'Empty bed'],
    ['CLEANING', 'Empty bed · In cleaning'],
    ['ISOLATION', 'Empty bed · In isolation'],
    ['MAINTENANCE', 'Empty bed · In maintenance'],
  ])('shows a bed that is %s as "%s"', (status, text) => {
    render(<EmptyBed bed={{ bedNumber: 'M-01', bedType: null, column: 1, id: 1, row: 1, status, uuid: 'bed-1' }} />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
