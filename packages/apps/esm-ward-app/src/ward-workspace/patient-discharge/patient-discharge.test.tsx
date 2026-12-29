import { showSnackbar } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import { hoursAgo } from '../../../test-utils/hospital';
import {
  choose,
  getCard,
  getPanel,
  openPatient,
  press,
  renderWard,
  waitForPanelToClose,
  write,
} from '../../../test-utils/render-ward';
import { startWardServer } from '../../../test-utils/ward-server';

describe('Discharging a patient', () => {
  it('records why they leave and frees their bed', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Discharge');

    expect(await getPanel().findByText('Give them their discharge report')).toBeInTheDocument();
    // Neither an admission nor a transfer is a way of leaving.
    expect(getPanel().getAllByRole('radio')).toHaveLength(2);
    await choose('Recovered');
    await write('Note (optional)', 'Control in a week');
    await press('Record discharge');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({
          encounterType: 'exit-type',
          location: 'medicine',
          obs: [
            {
              concept: 'disposition-set-concept',
              groupMembers: [
                { concept: 'disposition-concept', value: 'recovered-concept' },
                { concept: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', value: 'Control in a week' },
              ],
            },
          ],
          patient: 'juan',
          visit: 'visit-juan',
        }),
        request: 'POST encounter',
      },
      { request: 'DELETE beds/1' },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({
      kind: 'success',
      title: 'Discharge of Juan Vega recorded',
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Juan Vega' })).not.toBeInTheDocument());
  });

  it('needs a reason', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Discharge');

    await press('Record discharge');

    expect(await getPanel().findByText('Choose why they leave')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('proposes the reason that was already requested', async () => {
    const { findPerson } = startWardServer();
    findPerson('juan').request = { at: hoursAgo(1), disposition: 'referred', from: 'Medicine' };
    renderWard();

    expect(await screen.findByText('Pending discharge')).toBeInTheDocument();
    await openPatient('Juan Vega', 'Discharge');
    expect(await getPanel().findByRole('radio', { name: 'Referred' })).toBeChecked();
  });

  it('does not ask for the only reason that there is', async () => {
    const { sent } = startWardServer({
      dispositions: [
        { concept: 'admit-concept', name: 'Admit', type: 'ADMIT', uuid: 'admit' },
        { concept: 'transfer-concept', name: 'Transfer', type: 'TRANSFER', uuid: 'transfer' },
        { concept: 'discharge-concept', name: 'Discharge', type: 'DISCHARGE', uuid: 'discharge' },
      ],
    });
    renderWard();
    await openPatient('Juan Vega', 'Discharge');

    expect(await getPanel().findByRole('button', { name: 'Record discharge' })).toBeInTheDocument();
    expect(getPanel().queryByRole('radio')).not.toBeInTheDocument();
    await press('Record discharge');
    await waitForPanelToClose();

    expect(sent[0].body.obs).toEqual([
      {
        concept: 'disposition-set-concept',
        groupMembers: [{ concept: 'disposition-concept', value: 'discharge-concept' }],
      },
    ]);
  });

  it('is recorded without its reason on a server that lacks the concepts for it', async () => {
    const { sent } = startWardServer({ hasDispositionConcepts: false });
    renderWard();
    await openPatient('Juan Vega', 'Discharge');

    await press('Record discharge');
    await waitForPanelToClose();

    expect(sent[0].body).toEqual(expect.objectContaining({ encounterType: 'exit-type', obs: [], visit: 'visit-juan' }));
    expect(sent[1].request).toBe('DELETE beds/1');
  });

  it('says that their bed is still taken when only that could not be done', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Discharge');
    await choose('Recovered');

    refused.add('beds');
    await press('Record discharge');
    await waitForPanelToClose();

    expect(showSnackbar).toHaveBeenLastCalledWith({
      kind: 'warning',
      subtitle: 'Open their card again and choose that they have no bed.',
      title: 'The discharge is recorded, but their bed could not be freed',
    });
    await waitFor(() => expect(getCard('Juan Vega')).toHaveTextContent('No admission found'));
  });

  it('keeps the form when nothing could be saved', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Discharge');
    await choose('Recovered');

    refused.add('encounter');
    await press('Record discharge');

    expect(await getPanel().findByText('The discharge of Juan Vega could not be recorded')).toBeInTheDocument();
    expect(getPanel().getByRole('radio', { name: 'Recovered' })).toBeChecked();
    expect(getCard('Juan Vega')).toHaveTextContent('M-01');
  });

  it('is not possible without an active visit', async () => {
    startWardServer().findPerson('marta').bed = 10;
    renderWard();
    await openPatient('Marta Paz', 'Discharge');

    expect(await getPanel().findByText('Patient has no active visit')).toBeInTheDocument();
    expect(getPanel().queryByRole('button', { name: 'Record discharge' })).not.toBeInTheDocument();
  });
});
