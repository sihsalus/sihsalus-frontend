import { getConsultaExternaTabIndex, getRequestedConsultaExternaTabIndex } from './consulta-externa-tabs';

it('opens the tab requested in the address, or the first one', () => {
  expect(getRequestedConsultaExternaTabIndex('?tab=referral')).toBe(getConsultaExternaTabIndex('referral'));
  expect(getRequestedConsultaExternaTabIndex('?tab=unknown')).toBe(0);
  expect(getRequestedConsultaExternaTabIndex('')).toBe(0);
});
