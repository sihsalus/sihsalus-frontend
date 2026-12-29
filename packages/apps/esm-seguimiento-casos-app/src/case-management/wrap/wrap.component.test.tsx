import { type FetchResponse, launchWorkspace, openmrsFetch, userHasAccess, useSession } from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import WrapComponent from './wrap.component';

const nurse = { uuid: 'nurse-person', display: 'Rosa Quispe' };
const followUp = { uuid: 'agent-type', displayAIsToB: 'Agente Comunitario', displayBIsToA: 'Paciente' };
const mother = { uuid: 'mother-type', displayAIsToB: 'Madre', displayBIsToA: 'Hijo' };

const relationship = (uuid: string, patient: string, overrides = {}) => ({
  uuid,
  personA: nurse,
  personB: { uuid: `${uuid}-patient`, display: patient },
  relationshipType: followUp,
  startDate: '2026-12-01T12:00:00.000+0000',
  endDate: null,
  ...overrides,
});

const relationships = [
  relationship('older', '10020030 - Julio Rengifo', { startDate: '2026-11-02T12:00:00.000+0000' }),
  relationship('recent', 'Carmen Huaman'),
  relationship('closed', '10020031 - Mateo Siguas', { endDate: '2026-12-10T12:00:00.000+0000' }),
  relationship('daughter', '10020032 - Lucia Quispe', { relationshipType: mother }),
  relationship('own-care', nurse.display, {
    personA: { uuid: 'other-person', display: 'Pedro Ramos' },
    personB: nurse,
  }),
];

const answerWith = (results: Array<unknown>) =>
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { results } } as FetchResponse);

const patientNames = () => screen.getAllByRole('link').map((link) => link.textContent);

beforeEach(() => {
  vi.mocked(openmrsFetch).mockReset();
  vi.mocked(useSession).mockReturnValue({ user: { person: nurse, privileges: [] } } as unknown as ReturnType<
    typeof useSession
  >);
  vi.mocked(userHasAccess).mockReturnValue(true);
});

it('lists only the patients that the signed-in person follows, the most recent first', async () => {
  answerWith(relationships);
  renderWithSwr(<WrapComponent />);

  expect(await screen.findByRole('tab', { name: 'Active follow-ups (2)' })).toBeInTheDocument();
  expect(patientNames()).toEqual(['Carmen Huaman', 'Julio Rengifo']);
  expect(screen.getByText('10020030 · Agente Comunitario')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('tab', { name: 'Closed follow-ups (1)' }));
  expect(patientNames()).toEqual(['Mateo Siguas']);
  expect(screen.queryByRole('button', { name: /^Close follow-up/ })).not.toBeInTheDocument();
});

it('keeps the search box when nobody matches', async () => {
  answerWith(relationships);
  renderWithSwr(<WrapComponent />);

  const search = await screen.findByRole('searchbox', { name: 'Search by name or identifier' });
  await userEvent.type(search, 'nobody');
  expect(screen.getByText('No patient matches the search.')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Active follow-ups (2)' })).toBeInTheDocument();

  await userEvent.clear(screen.getByRole('searchbox', { name: 'Search by name or identifier' }));
  expect(patientNames()).toEqual(['Carmen Huaman', 'Julio Rengifo']);
});

it('does not say that there are no follow-ups before knowing it', async () => {
  vi.mocked(openmrsFetch).mockReturnValue(new Promise<FetchResponse>(() => {}));
  const { unmount } = renderWithSwr(<WrapComponent />);
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  expect(screen.queryByText('There are no active follow-ups to display.')).not.toBeInTheDocument();
  unmount();

  vi.mocked(openmrsFetch).mockRejectedValue(new Error('synthetic failure'));
  renderWithSwr(<WrapComponent />);
  expect(await screen.findByText('Error State')).toBeInTheDocument();
  expect(screen.queryByText('There are no active follow-ups to display.')).not.toBeInTheDocument();
});

it('adds and closes follow-ups only with the edit privilege', async () => {
  answerWith(relationships);
  const { unmount } = renderWithSwr(<WrapComponent />);

  const row = (await screen.findByRole('link', { name: 'Julio Rengifo' })).closest('tr');
  await userEvent.click(within(row).getByRole('button', { name: 'Close follow-up: Julio Rengifo' }));
  expect(launchWorkspace).toHaveBeenLastCalledWith('end-relationship-form', {
    patientName: 'Julio Rengifo',
    relationshipUuid: 'older',
    startDate: '2026-11-02T12:00:00.000+0000',
  });
  await userEvent.click(screen.getByRole('button', { name: /^Add follow-up/ }));
  expect(launchWorkspace).toHaveBeenLastCalledWith('case-management-form', { workspaceTitle: 'Case follow-up form' });
  unmount();

  vi.mocked(userHasAccess).mockReturnValue(false);
  renderWithSwr(<WrapComponent />);
  expect(await screen.findByRole('link', { name: 'Julio Rengifo' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /follow-up/ })).not.toBeInTheDocument();
});
