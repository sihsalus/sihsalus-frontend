import {
  getDefaultsFromConfigSchema,
  useConfig,
  useOpenmrsFetchAll,
  usePatient,
  userHasAccess,
} from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import { type ConfigObject, configSchema } from './config-schema';
import PsychologyEncounters from './psychology-encounters.component';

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
  vi.mocked(userHasAccess).mockImplementation((privilege) => privilege === 'app:hoja.clinica.psicologia.editar');
});

// The names of the forms in sihsalus-content. A page with others would have nothing to open.
const contentForms = [
  'PSIC-001-EVALUACION PSICOLOGICA INTEGRAL',
  'PSIC-002-PLAN DE ATENCION INDIVIDUALIZADO',
  'PSIC-003-SESION DE INTERVENCION PSICOLOGICA',
  'PSIC-004-TAMIZAJE DE SALUD MENTAL',
].map((name, index) => ({ uuid: `form-${index + 1}`, name, published: true }));

it('offers the four forms of the content and lists what was recorded with them', async () => {
  mockServer(contentForms, [
    {
      uuid: 'session',
      encounterDatetime: '2026-12-20T15:00:00.000+0000',
      form: contentForms[2],
      encounterProviders: [{ provider: { person: { display: 'Rosa Quispe' } } }],
    },
    { uuid: 'triage', encounterDatetime: '2026-12-20T14:00:00.000+0000', form: { uuid: 'triage', name: 'TRIAJE' } },
  ]);
  renderWithSwr(<PsychologyEncounters patientUuid="synthetic" />);

  expect(screen.getAllByRole('button', { name: /^Details of/ })).toHaveLength(1);
  expect(screen.getByRole('cell', { name: /^Sesión de intervención psicológica/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
    'Evaluación psicológica integral',
    'Plan de atención individualizado',
    'Sesión de intervención psicológica',
    'Tamizaje de salud mental',
  ]);
});

it('does not offer to record to a reader', () => {
  mockServer(contentForms);
  vi.mocked(userHasAccess).mockReturnValue(false);
  renderWithSwr(<PsychologyEncounters patientUuid="synthetic" />);

  expect(screen.getByText('There are no psychology encounters for this patient.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
});
