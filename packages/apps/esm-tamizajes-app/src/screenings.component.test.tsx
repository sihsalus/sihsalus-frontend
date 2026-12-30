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
import Screenings from './screenings.component';

const { forms } = getDefaultsFromConfigSchema<ConfigObject>(configSchema);
const publishedForms = forms.map(({ formUuid }, index) => ({
  uuid: `form-${index + 1}`,
  name: formUuid,
  published: true,
}));
const publishedForm = (name: string) => publishedForms.find((form) => form.name === name);

function mockServer(gender?: string, encounters: Array<object> = []) {
  vi.mocked(usePatient).mockReturnValue({
    patient: { resourceType: 'Patient', birthDate: '1990-05-04', gender } as fhir.Patient,
    patientUuid: 'synthetic',
    isLoading: false,
    error: null,
  });
  vi.mocked(useOpenmrsFetchAll).mockImplementation(
    (url) =>
      ({
        data: String(url).includes('/form?') ? publishedForms : encounters,
        isLoading: false,
        mutate: vi.fn(),
      }) as unknown as ReturnType<typeof useOpenmrsFetchAll>,
  );
}

async function getOffered() {
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  return screen.getAllByRole('menuitem').map(({ textContent }) => textContent);
}

beforeEach(() => {
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
  vi.mocked(userHasAccess).mockImplementation((privilege) => privilege === 'app:hoja.clinica.tamizajes.editar');
});

it('lists the screenings of every programme and leaves out the other encounters', () => {
  mockServer('female', [
    {
      uuid: 'cervical',
      encounterDatetime: '2026-12-20T15:00:00.000+0000',
      form: publishedForm('CANCER-001-TAMIZAJE CERVICAL'),
    },
    {
      uuid: 'prenatal',
      encounterDatetime: '2026-10-20T15:00:00.000+0000',
      form: publishedForm('OBST-013-TAMIZAJE PRENATAL'),
    },
    { uuid: 'triage', encounterDatetime: '2026-12-20T14:00:00.000+0000', form: { uuid: 'triage', name: 'TRIAJE' } },
  ]);
  renderWithSwr(<Screenings patientUuid="synthetic" />);

  expect(screen.getAllByRole('button', { name: /^Details of/ })).toHaveLength(2);
  expect(screen.getByRole('cell', { name: /^Cáncer de cuello uterino/ })).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: /^VIH, sífilis y hepatitis B en gestantes/ })).toBeInTheDocument();
});

it('offers a woman the screenings that belong to no programme', async () => {
  mockServer('female');
  renderWithSwr(<Screenings patientUuid="synthetic" />);

  expect(await getOffered()).toEqual(['Cáncer de cuello uterino', 'Cáncer de mama', 'Salud mental']);
});

it('does not offer a man the ones for women, but does when the sex is not known', async () => {
  mockServer('male');
  const { unmount } = renderWithSwr(<Screenings patientUuid="synthetic" />);
  expect(await getOffered()).toEqual(['Salud mental']);
  unmount();

  mockServer('unknown');
  renderWithSwr(<Screenings patientUuid="synthetic" />);
  expect(await getOffered()).toHaveLength(3);
});

it('does not offer to record to a reader', () => {
  mockServer('female');
  vi.mocked(userHasAccess).mockReturnValue(false);
  renderWithSwr(<Screenings patientUuid="synthetic" />);

  expect(screen.getByText('There are no screenings recorded for this patient.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
});
