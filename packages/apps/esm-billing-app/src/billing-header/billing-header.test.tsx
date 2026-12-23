import { render, screen } from '@testing-library/react';

import SelectedDateContext from '../hooks/selectedDateContext';
import BillingHeader from './billing-header.component';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-framework')>()),
  PaymentsDeskPictogram: () => null,
}));

// Months whose Spanish and English abbreviations differ were shown as January.
it.each([
  ['2026-01-23T17:00:00.000Z', '23-Ene-2026'],
  ['2026-04-23T17:00:00.000Z', '23-Abr-2026'],
  ['2026-08-23T17:00:00.000Z', '23-Ago-2026'],
  ['2026-12-23T17:00:00.000Z', '23-Dic-2026'],
])('shows the selected day %s as %s', (selectedDate, shown) => {
  render(
    <SelectedDateContext.Provider value={{ selectedDate, setSelectedDate: vi.fn() }}>
      <BillingHeader title="Facturación" />
    </SelectedDateContext.Provider>,
  );

  expect(screen.getByRole('textbox')).toHaveValue(shown);
});
