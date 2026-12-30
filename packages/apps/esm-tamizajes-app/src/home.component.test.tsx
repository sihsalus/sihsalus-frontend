import { getDefaultsFromConfigSchema, launchWorkspace2, navigate, useConfig } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { type ConfigObject, configSchema } from './config-schema';
import Home from './home.component';

const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);

beforeEach(() => {
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
});

it('opens patient search and navigates to the screenings of the selected patient', async () => {
  const closeWorkspace = vi.fn();
  render(<Home />);

  await userEvent.click(screen.getByRole('button', { name: 'Search patient' }));

  expect(mockLaunchWorkspace2).toHaveBeenCalledExactlyOnceWith(
    'tamizajes-patient-search-workspace',
    expect.objectContaining({ initialQuery: '' }),
    {},
  );

  mockLaunchWorkspace2.mock.calls[0][1].onPatientSelected('patient-uuid', {}, vi.fn(), closeWorkspace);

  expect(closeWorkspace).toHaveBeenCalledOnce();
  expect(vi.mocked(navigate)).toHaveBeenCalledWith({ to: '/openmrs/spa/patient/patient-uuid/chart/tamizajes' });
});

it('tells the screenings that are recorded there from the ones of each programme', () => {
  render(<Home />);

  const [here, programmes] = screen.getAllByRole('list').map((list) => within(list));
  expect(here.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
    'Cáncer de cuello uterino',
    'Cáncer de mama',
    'Salud mental',
  ]);
  expect(programmes.getByText('Anemia infantil')).toBeInTheDocument();
  expect(programmes.getByText('VIH, sífilis y hepatitis B en gestantes')).toBeInTheDocument();
});
