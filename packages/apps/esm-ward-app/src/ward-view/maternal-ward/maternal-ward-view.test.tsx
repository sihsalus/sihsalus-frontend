import { showNotification } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hoursAgo, type Person } from '../../../test-utils/hospital';
import {
  choose,
  findCard,
  getCard,
  getPanel,
  openPatient,
  press,
  readFact,
  renderWard,
  waitForPanelToClose,
} from '../../../test-utils/render-ward';
import { startWardServer } from '../../../test-utils/ward-server';
import MaternalWardView from './maternal-ward-view.component';

const mother: Person = {
  bed: 1,
  birthdate: '1995-02-03',
  gender: 'F',
  identifier: '20000001',
  name: 'María Rojas',
  stays: [{ at: hoursAgo(30), ward: 'medicine' }],
  uuid: 'maria',
  visit: { place: 'Emergency', start: hoursAgo(31), uuid: 'visit-maria' },
};
const baby: Person = {
  bed: 1,
  birthdate: hoursAgo(20),
  gender: 'M',
  identifier: '20000002',
  name: 'Baby Rojas',
  stays: [{ at: hoursAgo(19), ward: 'medicine' }],
  uuid: 'baby',
  visit: { place: 'Emergency', start: hoursAgo(20), uuid: 'visit-baby' },
};
const families = [{ child: 'baby', mother: 'maria' }];

const startMaternalWard = (people = [mother, baby]) => {
  const server = startWardServer({ families, people });
  renderWard(MaternalWardView);
  return server;
};

describe('A ward of mothers and their children', () => {
  it('shows together those who share a bed, and counts them apart', async () => {
    startMaternalWard();

    const bed = await findCard('María Rojas');
    expect(await within(bed).findByText('Mother / Child')).toBeInTheDocument();
    expect(getCard('Baby Rojas')).toBe(bed);
    expect(readFact(screen.getByRole('main'), 'Patients')).toBe('2');
    expect(readFact(screen.getByRole('main'), 'Mothers')).toBe('1');
    expect(readFact(screen.getByRole('main'), 'Infants')).toBe('1');
  });

  it('says where the child of a mother is when they are not together', async () => {
    startMaternalWard([mother, { ...baby, bed: 21, stays: [{ at: hoursAgo(19), ward: 'surgery' }] }]);

    const bed = await findCard('María Rojas');
    expect(await within(bed).findByText('Baby Rojas')).toBeInTheDocument();
    expect(bed).toHaveTextContent('Surgery');
    expect(bed).not.toHaveTextContent('Mother / Child');
  });

  it('asks for a place for both of them at once', async () => {
    const { sent } = startMaternalWard();
    await screen.findByText('Mother / Child');
    await openPatient('María Rojas', 'Transfer');

    await choose('Isolation');
    const companions = within(getPanel().getByRole('group', { name: 'Also transfer' }));
    await userEvent.click(companions.getByRole('checkbox', { name: 'Baby Rojas' }));
    await press('Send request');
    await waitForPanelToClose();

    expect(sent.map(({ body }) => [body.encounterType, body.patient, body.visit])).toEqual([
      ['request-type', 'maria', 'visit-maria'],
      ['request-type', 'baby', 'visit-baby'],
    ]);
  });

  it('receives both of them at once, in the same bed', async () => {
    const request = { at: hoursAgo(2), disposition: 'admit', from: 'Emergency', ward: 'medicine' };
    const { sent } = startMaternalWard(
      [mother, baby].map((person) => ({ ...person, bed: undefined, request, stays: undefined })),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Review requests' }));

    const requestOfMother = within(getPanel().getAllByRole('listitem')[0]);
    await userEvent.click(await requestOfMother.findByRole('checkbox', { name: 'Also admit / cancel:' }));
    await userEvent.click(requestOfMother.getByRole('button', { name: 'Admit patient' }));
    await choose('M-02 · Empty');
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(sent.map(({ body, request: sentRequest }) => [sentRequest, body.patient ?? body.patientUuid])).toEqual([
      ['POST encounter', 'maria'],
      ['POST encounter', 'baby'],
      ['POST beds/2', 'maria'],
      ['POST beds/2', 'baby'],
    ]);
    await waitFor(() => expect(getCard('Baby Rojas')).toHaveTextContent('Mother / Child'));
  });

  it('keeps its patients in sight when nobody can say who is the mother of whom', async () => {
    const server = startWardServer({ families, people: [mother, baby] });
    server.broken.add('families');
    renderWard(MaternalWardView);

    expect(await findCard('María Rojas')).toBe(await findCard('Baby Rojas'));
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(expect.objectContaining({ title: 'Error loading children info' })),
    );
  });
});
