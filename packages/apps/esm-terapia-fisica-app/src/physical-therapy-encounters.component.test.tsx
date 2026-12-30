import {
  getDefaultsFromConfigSchema,
  useConfig,
  useOpenmrsFetchAll,
  usePatient,
  userHasAccess,
} from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';

import { type ConfigObject, configSchema } from './config-schema';
import PhysicalTherapyEncounters from './physical-therapy-encounters.component';

const mockServer = (forms: Array<object>, encounters: Array<object> = []) =>
  vi.mocked(useOpenmrsFetchAll).mockImplementation(
    (url) =>
      ({
        data: String(url).includes('/form?') ? forms : encounters,
        isLoading: false,
        mutate: vi.fn(),
      }) as unknown as ReturnType<typeof useOpenmrsFetchAll>,
  );

beforeEach(() => {
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
  vi.mocked(usePatient).mockReturnValue({ patient: null, patientUuid: 'synthetic', isLoading: false, error: null });
  vi.mocked(userHasAccess).mockImplementation((privilege) => privilege === 'app:hoja.clinica.terapiaFisica.editar');
});

it('explains that there is no form instead of offering one that does not open', () => {
  mockServer([{ uuid: 'triage', name: 'TRIAJE', published: true }]);
  renderWithSwr(<PhysicalTherapyEncounters patientUuid="synthetic" />);

  expect(screen.getByText('There is no form to record this')).toBeInTheDocument();
  expect(screen.getByText('There are no physical therapy encounters for this patient.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
});

it('offers the form as soon as it is configured', () => {
  const form = { uuid: 'therapy', name: 'Synthetic therapy form', published: true };
  vi.mocked(useConfig<ConfigObject>).mockReturnValue({ forms: [{ title: 'Sesión', formUuid: form.name }] });
  mockServer([form]);
  renderWithSwr(<PhysicalTherapyEncounters patientUuid="synthetic" />);

  expect(screen.queryByText('There is no form to record this')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
});
