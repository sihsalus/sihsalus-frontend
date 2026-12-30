import { getDefaultsFromConfigSchema, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import { type ConfigObject, configSchema } from '../../config-schema';
import { BreastScreenings, CervicalScreenings } from './cancer-prevention/cancer-screenings.component';
import { ContraceptiveMethods, FamilyPlanningFollowUp } from './family-planning/family-planning-records.component';

const { launchForm, useLauncher } = vi.hoisted(() => {
  const launchForm = vi.fn();
  return { launchForm, useLauncher: vi.fn((..._args: unknown[]) => ({ launchForm })) };
});

vi.mock('@openmrs/esm-framework', async (original) => ({
  ...(await original<typeof import('@openmrs/esm-framework')>()),
  useOpenmrsFetchAll: (await import('../../../../../libs/esm-react-utils/src/useOpenmrsFetchAll')).useOpenmrsFetchAll,
}));
vi.mock('@sihsalus/esm-rbac', () => ({
  RequirePrivilege: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../hooks/useMaternalFormLauncher', () => ({ useMaternalFormIdentifierLauncher: useLauncher }));

const { encounterTypes, followUpConcepts, formsList } = getDefaultsFromConfigSchema<ConfigObject>(configSchema);

const answer = (concept: string, display: string, value: unknown = { uuid: display, display }) => ({
  uuid: `${concept}-${display}`,
  concept: { uuid: concept, display: 'Question' },
  display: `Question: ${display}`,
  value,
});

const encounter = (uuid: string, date: string, formName: string, obs: Array<object>) => ({
  uuid,
  encounterDatetime: `${date}T15:00:00.000+0000`,
  form: { uuid: `${formName}-second-version`, name: formName, display: formName },
  obs,
});

function mockRecords(encounterType: string, records: Array<object>) {
  vi.mocked(openmrsFetch).mockImplementation(
    async (url) =>
      ({
        data: { results: String(url).includes(`encounterType=${encounterType}`) ? records : [], links: [] },
      }) as Awaited<ReturnType<typeof openmrsFetch>>,
  );
}

const getAnswers = (label: string) =>
  within(screen.getByRole('rowheader', { name: label }).closest('tr') as HTMLElement)
    .getAllByRole('cell')
    .map(({ textContent }) => textContent);

beforeEach(() => {
  vi.mocked(useConfig).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
});

it('shows the cervical cancer screenings with their result, also those from before the pregnancy', async () => {
  mockRecords(encounterTypes.cervicalCancerScreening, [
    encounter('second', '2026-11-20', formsList.cervicalCancerScreeningForm, [
      answer(followUpConcepts.screeningMethod, 'Prueba molecular VPH'),
      answer(followUpConcepts.screeningResult, 'Anormal'),
      answer(followUpConcepts.plan, 'Colposcopía', 'Colposcopía'),
      answer(followUpConcepts.nextDate, '2027-02-03', '2027-02-03T00:00:00.000+0000'),
    ]),
    encounter('first', '2021-05-10', formsList.cervicalCancerScreeningForm, [
      answer(followUpConcepts.screeningMethod, 'PAP'),
      answer(followUpConcepts.screeningResult, 'Normal'),
    ]),
  ]);
  renderWithSwr(<CervicalScreenings patientUuid="synthetic" />);

  expect(await screen.findByRole('columnheader', { name: /^Screening 2/ })).toBeInTheDocument();
  expect(getAnswers('Method')).toEqual(['PAP', 'Prueba molecular VPH']);
  expect(getAnswers('Result')).toEqual(['Normal', 'Anormal']);
  expect(getAnswers('Plan or referral')).toEqual(['—', 'Colposcopía']);
  expect(getAnswers('Next screening')[1]).toMatch(/03.*Feb.*2027/);
  expect(screen.queryByText('No current pregnancy recorded')).not.toBeInTheDocument();
});

it('records a screening with the form that the content publishes', async () => {
  mockRecords(encounterTypes.breastCancerScreening, [
    encounter('only', '2026-11-20', formsList.breastCancerScreeningForm, [
      answer(followUpConcepts.screeningResult, 'Normal'),
      answer(followUpConcepts.counselingGiven, 'Sí'),
    ]),
  ]);
  renderWithSwr(<BreastScreenings patientUuid="synthetic" />);

  await userEvent.click(await screen.findByRole('button', { name: 'Add' }));

  expect(getAnswers('Counseling given')).toEqual(['Sí']);
  expect(useLauncher).toHaveBeenLastCalledWith('CANCER-002-TAMIZAJE MAMA', 'Breast cancer screening', 'synthetic');
  expect(launchForm).toHaveBeenCalledWith('', expect.any(Function));
});

it('tells the chosen method apart from its follow-up, which are recorded with the same type of encounter', async () => {
  mockRecords(encounterTypes.familyPlanning, [
    encounter('counseling', '2026-10-05', formsList.familyPlanningCounselingForm, [
      answer(followUpConcepts.contraceptiveMethod, 'Implante'),
    ]),
    encounter('follow-up', '2026-12-05', formsList.familyPlanningFollowupForm, [
      answer(followUpConcepts.adherence, 'Parcial'),
      answer(followUpConcepts.adverseEffects, 'Cefalea', 'Cefalea'),
    ]),
  ]);
  const { unmount } = renderWithSwr(<ContraceptiveMethods patientUuid="synthetic" />);
  expect(await screen.findByRole('columnheader', { name: /^Visit 1/ })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: /^Visit 2/ })).not.toBeInTheDocument();
  expect(getAnswers('Contraceptive method')).toEqual(['Implante']);
  unmount();

  renderWithSwr(<FamilyPlanningFollowUp patientUuid="synthetic" />);
  expect(await screen.findByRole('columnheader', { name: /^Control 1/ })).toBeInTheDocument();
  expect(getAnswers('Adherence')).toEqual(['Parcial']);
  expect(getAnswers('Adverse effects or difficulties')).toEqual(['Cefalea']);
});

it('says that nothing is recorded, not that it was never done', async () => {
  mockRecords(encounterTypes.cervicalCancerScreening, []);
  renderWithSwr(<CervicalScreenings patientUuid="synthetic" />);

  expect(await screen.findByText(/There are no cervical cancer screenings/)).toBeInTheDocument();
});

it('does not take a failed reading for a woman without screenings', async () => {
  vi.mocked(openmrsFetch).mockRejectedValue(new Error('synthetic failure'));
  renderWithSwr(<CervicalScreenings patientUuid="synthetic" />);

  await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
  expect(screen.getByRole('heading', { name: 'Cervical cancer screening' })).toBeInTheDocument();
  expect(screen.queryByText(/There are no/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
