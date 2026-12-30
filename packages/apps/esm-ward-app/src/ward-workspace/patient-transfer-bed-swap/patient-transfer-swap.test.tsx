import { showSnackbar } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  choose,
  getCard,
  getPanel,
  openPatient,
  openRequest,
  press,
  renderWard,
  waitForPanelToClose,
  write,
} from '../../../test-utils/render-ward';
import { startWardServer } from '../../../test-utils/ward-server';

const openTab = async (name: string) => userEvent.click(await getPanel().findByRole('tab', { name }));

describe('Asking another ward for a place', () => {
  it('requests the transfer of whoever is admitted, with a note for the ward', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');

    expect(await getPanel().findByRole('radio', { name: 'Isolation' })).toBeInTheDocument();
    // They are already here.
    expect(getPanel().queryByRole('radio', { name: /Medicine/ })).not.toBeInTheDocument();
    await choose('Surgery · 1 free bed');
    await write('Note for the ward (optional)', 'Surgery & rest');
    await press('Send request');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({
          encounterType: 'request-type',
          location: 'medicine',
          obs: [
            {
              concept: 'disposition-set-concept',
              groupMembers: [
                { concept: 'disposition-concept', value: 'transfer-concept' },
                { concept: 'transfer-ward-concept', value: 'surgery' },
                { concept: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', value: 'Surgery & rest' },
              ],
            },
          ],
          patient: 'juan',
          visit: 'visit-juan',
        }),
        request: 'POST encounter',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({
      kind: 'success',
      title: 'Request for Juan Vega sent to Surgery',
    });
    await waitFor(() => expect(getCard('Juan Vega')).toHaveTextContent('Pending transfer to Surgery'));
  });

  it('requests the admission of whoever is not admitted yet', async () => {
    const { sent } = startWardServer();
    renderWard();
    await screen.findByText('No admission found');
    await openPatient('Rosa Díaz', 'Transfer');

    await choose('Isolation');
    await press('Send request');
    await waitForPanelToClose();

    expect(sent[0].body.obs).toEqual([
      {
        concept: 'disposition-set-concept',
        groupMembers: [
          { concept: 'disposition-concept', value: 'admit-concept' },
          { concept: 'admission-ward-concept', value: 'isolation' },
        ],
      },
    ]);
  });

  it('sends elsewhere somebody who was requested for this ward', async () => {
    const { findPerson } = startWardServer();
    renderWard();
    await openRequest('Pedro Luna', 'Request another ward');

    expect(await getPanel().findByText('It replaces the pending request for Medicine')).toBeInTheDocument();
    // Neither this ward nor the one where they are.
    expect(getPanel().getAllByRole('radio')).toHaveLength(1);
    await choose('Isolation');
    await press('Send request');
    await waitForPanelToClose();

    expect(findPerson('pedro').request).toEqual(
      expect.objectContaining({ disposition: 'transfer', ward: 'isolation' }),
    );
    expect(await screen.findByText('1 admission request')).toBeInTheDocument();
  });

  it('needs a ward', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');

    await press('Send request');

    expect(await getPanel().findByText('Choose a ward')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('keeps what was written when it could not be sent', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');
    await choose('Isolation');
    await write('Note for the ward (optional)', 'Fever');

    refused.add('encounter');
    await press('Send request');

    expect(await getPanel().findByText('The request for Juan Vega could not be sent')).toBeInTheDocument();
    expect(getPanel().getByRole('radio', { name: 'Isolation' })).toBeChecked();
    expect(getPanel().getByRole('textbox', { name: 'Note for the ward (optional)' })).toHaveValue('Fever');
  });

  it('says beforehand that the server lacks the concepts of a request', async () => {
    startWardServer({ hasDispositionConcepts: false });
    renderWard();
    await openPatient('Juan Vega', 'Transfer');

    expect(await getPanel().findByText('The server is not ready to save this')).toBeInTheDocument();
    expect(getPanel().getByRole('button', { name: 'Send request' })).toBeDisabled();
  });

  it('has nowhere to send them when there is no other ward', async () => {
    startWardServer({ wards: [{ display: 'Medicine', uuid: 'medicine' }] });
    renderWard();
    await openPatient('Juan Vega', 'Transfer');

    expect(await getPanel().findByText('There is no other ward')).toBeInTheDocument();
    expect(getPanel().getByRole('button', { name: 'Send request' })).toBeDisabled();
  });
});

describe('Changing the bed of a patient', () => {
  it('is the first thing for whoever has none', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Luis Soto', 'Transfer');

    expect(await getPanel().findByRole('tab', { name: 'Bed in this ward' })).toHaveAttribute('aria-selected', 'true');
    await press('Save bed');
    expect(await getPanel().findByText('Choose a bed')).toBeInTheDocument();
    await choose('M-10 · Empty');
    await press('Save bed');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({ encounterType: 'bed-assignment-type', location: 'medicine', patient: 'luis' }),
        request: 'POST encounter',
      },
      { body: { encounterUuid: 'saved-1', patientUuid: 'luis' }, request: 'POST beds/10' },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({ kind: 'success', title: 'Luis Soto is now in bed M-10' });
    await waitFor(() => expect(getCard('Luis Soto')).toHaveTextContent('M-10'));
  });

  it('can leave them without one', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');
    await openTab('Bed in this ward');

    expect(getPanel().getByRole('radio', { name: 'M-01 · Current bed' })).toBeChecked();
    await press('Save bed');
    expect(await getPanel().findByText('Choose another bed')).toBeInTheDocument();
    await choose('No bed');
    await press('Save bed');
    await waitForPanelToClose();

    // Nothing happens to them that has to be told in their visit.
    expect(sent).toEqual([{ request: 'DELETE beds/1' }]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({ kind: 'success', title: 'Juan Vega no longer has a bed' });
    await waitFor(() => expect(getCard('Juan Vega')).toHaveTextContent('No bed'));
  });

  it('leaves no trace in the visit when the bed is refused', async () => {
    const { refused, sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');
    await openTab('Bed in this ward');
    await choose('M-10 · Empty');

    refused.add('beds');
    await press('Save bed');

    expect(await getPanel().findByText('The bed of Juan Vega could not be changed')).toBeInTheDocument();
    expect(sent.map(({ request }) => request)).toEqual(['POST encounter', 'POST beds/10', 'DELETE encounter/saved-1']);
    expect(getPanel().getByRole('radio', { name: 'M-10 · Empty' })).toBeChecked();
  });

  it('needs a visit to give them a bed, but not to take it from them', async () => {
    const { findPerson, sent } = startWardServer();
    findPerson('marta').bed = 10;
    renderWard();
    await openPatient('Marta Paz', 'Transfer');

    expect(await getPanel().findByText('Patient has no active visit')).toBeInTheDocument();
    await openTab('Bed in this ward');
    await choose('M-03 · Empty · In cleaning');
    await press('Save bed');
    // Now both parts of the panel say it.
    await waitFor(() => expect(getPanel().getAllByText('Patient has no active visit')).toHaveLength(2));
    expect(sent).toEqual([]);

    await choose('No bed');
    await press('Save bed');
    await waitForPanelToClose();
    expect(sent).toEqual([{ request: 'DELETE beds/10' }]);
  });

  it('does not lose what was written for another ward', async () => {
    startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Transfer');
    await write('Note for the ward (optional)', 'Fever');

    await openTab('Bed in this ward');
    expect(getPanel().queryByRole('textbox')).not.toBeInTheDocument();
    await openTab('Another ward');

    expect(getPanel().getByRole('textbox', { name: 'Note for the ward (optional)' })).toHaveValue('Fever');
  });

  it('says that there are no beds yet', async () => {
    startWardServer({ beds: [] });
    renderWard();
    await openPatient('Juan Vega', 'Transfer');

    expect(await getPanel().findByText('No beds configured for this location')).toBeInTheDocument();
    expect(getPanel().getByRole('button', { name: 'Save bed' })).toBeDisabled();
  });
});
