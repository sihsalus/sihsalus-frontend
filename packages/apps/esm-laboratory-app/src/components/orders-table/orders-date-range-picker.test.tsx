import { OpenmrsDateRangePicker, useAppContext } from '@openmrs/esm-framework';
import { act, render, screen } from '@testing-library/react';
import { OrdersDateRangePicker } from './orders-date-range-picker.component';

const setDateRange = vi.fn();
const today: [Date, Date] = [new Date(2026, 11, 23), new Date(2026, 11, 23, 9)];
const picker = () => vi.mocked(OpenmrsDateRangePicker).mock.lastCall[0];

beforeEach(() => {
  vi.mocked(useAppContext).mockReturnValue({ dateRange: today, setDateRange });
  render(<OrdersDateRangePicker />);
});

it('applies complete dates to the worklist', () => {
  expect(screen.getByLabelText('Order date')).toBeInTheDocument();
  const range: [Date, Date] = [new Date(2026, 11, 1), new Date(2026, 11, 23)];
  act(() => picker().onChange(range));

  expect(setDateRange).toHaveBeenCalledWith(range);
});

it('keeps what is being typed without loading incomplete, inverted or centuries-old dates', () => {
  const yearBeingTyped = new Date(2026, 11, 1);
  yearBeingTyped.setFullYear(202);

  const ranges: Array<[Date | null, Date | null]> = [
    [null, null],
    [yearBeingTyped, today[1]],
    [new Date(2026, 11, 24), today[1]],
  ];
  for (const range of ranges) {
    act(() => picker().onChange(range));
    expect(picker().value).toEqual(range);
  }
  expect(setDateRange).not.toHaveBeenCalled();
});
