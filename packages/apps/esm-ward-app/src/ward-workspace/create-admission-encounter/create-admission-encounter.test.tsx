import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hoursAgo } from '../../../test-utils/hospital';
import {
  choose,
  findPatient,
  getCard,
  getPanel,
  press,
  renderWard,
  waitForPanelToClose,
} from '../../../test-utils/render-ward';
import { startWardServer } from '../../../test-utils/ward-server';

const visit = { place: 'Outpatients', start: hoursAgo(1), uuid: 'visit-marta' };
const hospitalization = 'Visit of type e4c8b6d9-7f3a-4e7b-91a2-58b9f6c2d4b5 in';

describe('Admitting a patient who was not requested for the ward', () => {
  it('admits whoever is chosen in the search', async () => {
    const { findPerson, sent } = startWardServer();
    findPerson('marta').visit = visit;
    renderWard();
    await findPatient('marta');

    expect(await getPanel().findByText('Marta Paz')).toBeInTheDocument();
    await choose('M-10 · Empty');
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({
          encounterType: 'admission-type',
          location: 'medicine',
          patient: 'marta',
          visit: 'visit-marta',
        }),
        request: 'POST encounter',
      },
      { body: { encounterUuid: 'saved-1', patientUuid: 'marta' }, request: 'POST beds/10' },
    ]);
    expect(await screen.findByRole('button', { name: 'Marta Paz' })).toBeInTheDocument();
    expect(getCard('Marta Paz')).toHaveTextContent('M-10');
  });

  it('starts first the visit of whoever has none', async () => {
    const { findPerson, sent } = startWardServer();
    renderWard();
    await findPatient('marta');

    expect(await getPanel().findByText('Patient has no active visit')).toBeInTheDocument();
    expect(getPanel().queryByRole('button', { name: 'Admit to this ward' })).not.toBeInTheDocument();
    await press('Start visit');
    // Nobody has to say that they come to a ward, nor the service that it belongs to.
    expect(getPanel().getByText(`${hospitalization} Hospitalization`)).toBeInTheDocument();
    findPerson('marta').visit = visit;
    await press('Save visit');

    await choose('No bed');
    await press('Admit to this ward');
    await waitForPanelToClose();
    expect(sent).toEqual([
      { body: expect.objectContaining({ patient: 'marta', visit: 'visit-marta' }), request: 'POST encounter' },
    ]);
  });

  it.each([
    ['Search companion', 'People who can come with the patient'],
    ['Register companion', 'New person who comes with the patient'],
  ])('can ask who comes with a minor when their visit starts: %s', async (button, panel) => {
    startWardServer();
    renderWard();
    await findPatient('marta');

    await press('Start visit');
    await press(button);
    expect(await getPanel().findByText(panel)).toBeInTheDocument();
  });

  it('can ask it too when the visit starts from the search', async () => {
    startWardServer();
    renderWard();

    await userEvent.click(await screen.findByRole('button', { name: 'Add patient to ward' }));
    await press('Start their visit');
    expect(getPanel().getByText(`${hospitalization} Hospitalization`)).toBeInTheDocument();
    await press('Search companion');
    expect(await getPanel().findByText('People who can come with the patient')).toBeInTheDocument();
  });

  it('leaves the service of the visit to be chosen when the ward belongs to none', async () => {
    startWardServer({ service: null });
    renderWard();
    await findPatient('marta');

    await press('Start visit');
    expect(getPanel().getByText(`${hospitalization} a service to be chosen`)).toBeInTheDocument();
  });

  it('transfers whoever is on another ward, and says it', async () => {
    const { sent } = startWardServer();
    renderWard();
    await findPatient('pedro');

    expect(await getPanel().findByText('Patient currently admitted to Surgery')).toBeInTheDocument();
    await choose('M-10 · Empty');
    await press('Transfer to this ward');
    await waitForPanelToClose();

    expect(sent[0].body).toEqual(expect.objectContaining({ encounterType: 'transfer-type', location: 'medicine' }));
  });

  it('does not admit again whoever is already on this ward', async () => {
    startWardServer();
    renderWard();
    await findPatient('juan');

    expect(await getPanel().findByText('Patient already admitted to current location')).toBeInTheDocument();
    expect(getPanel().getByRole('button', { name: 'Transfer to this ward' })).toBeDisabled();
    expect(getPanel().queryByRole('radio')).not.toBeInTheDocument();
  });

  it('says that another ward was asked for them, and lets go on', async () => {
    const { findPerson } = startWardServer();
    findPerson('marta').visit = visit;
    findPerson('marta').request = { at: hoursAgo(1), disposition: 'admit', from: 'Outpatients', ward: 'surgery' };
    renderWard();
    await findPatient('marta');

    expect(
      await getPanel().findByText('Patient already has a pending admission request to location Surgery'),
    ).toBeInTheDocument();
    await choose('No bed');
    await press('Admit to this ward');
    await waitForPanelToClose();
    // Once they are admitted, nobody waits for them on the other ward.
    expect(findPerson('marta').request).toBeUndefined();
  });

  it('puts right somebody who has a bed of the ward without being admitted', async () => {
    const { sent } = startWardServer();
    renderWard();

    await screen.findByText('No admission found');
    await userEvent.click(within(getCard('Rosa Díaz')).getByRole('button', { name: 'Register on this ward' }));
    expect(await getPanel().findByRole('radio', { name: 'M-02 · Current bed' })).toBeChecked();
    await press('Admit to this ward');
    await waitForPanelToClose();

    // Their bed is the same one: nobody moved.
    expect(sent.map(({ request }) => request)).toEqual(['POST encounter']);
    await waitFor(() => expect(screen.queryByText('No admission found')).not.toBeInTheDocument());
    expect(getCard('Rosa Díaz')).toHaveTextContent('Admitted less than a minute ago');
  });

  it.each([
    { hasDispositionConcepts: true, problem: 'their requests cannot be read', unreadable: ['requests'] },
    { hasDispositionConcepts: false, problem: 'the server lacks the concepts of a request', unreadable: [] },
  ])('admits also when $problem', async ({ hasDispositionConcepts, unreadable }) => {
    const { broken, findPerson, sent } = startWardServer({ hasDispositionConcepts });
    findPerson('marta').visit = visit;
    unreadable.forEach((part) => {
      broken.add(part);
    });
    renderWard();
    await findPatient('marta');

    await choose('M-10 · Empty');
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(sent[0].body).toEqual(expect.objectContaining({ encounterType: 'admission-type', patient: 'marta' }));
  });

  it('does not guess where they are when it cannot be read', async () => {
    const { broken, findPerson } = startWardServer();
    findPerson('marta').visit = visit;
    renderWard();
    await screen.findByRole('button', { name: 'Juan Vega' });
    broken.add('admissions');
    await findPatient('marta');

    expect(await getPanel().findByText('The form could not be loaded')).toBeInTheDocument();
    expect(getPanel().queryByRole('button', { name: /this ward/ })).not.toBeInTheDocument();
  });
});
