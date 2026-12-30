import { showSnackbar } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  findCard,
  getCard,
  getPanel,
  openRequest,
  press,
  renderWard,
  waitForPanelToClose,
  write,
} from '../../../test-utils/render-ward';
import { signIn, startWardServer } from '../../../test-utils/ward-server';
import { wardPrivilege } from '../../constant';

const openFromCard = async (name: string) =>
  userEvent.click(within(await findCard(name)).getByRole('button', { name: 'Cancel request' }));

describe('Cancelling the request of a place on a ward', () => {
  it('withdraws the pending transfer of a patient of the ward, saying why', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openFromCard('Luis Soto');

    await write('Reason', 'Improved & stays here');
    await press('Cancel request');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({
          encounterProviders: [{ encounterRole: 'clinician-role', provider: 'provider' }],
          encounterType: 'cancelled-request-type',
          location: 'medicine',
          obs: [
            { concept: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', value: 'Improved & stays here' },
            { concept: 'decision-concept', value: 'denied-concept' },
          ],
          patient: 'luis',
          visit: 'visit-luis',
        }),
        request: 'POST encounter',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({
      kind: 'success',
      title: 'Request for Luis Soto cancelled',
    });
    await waitFor(() => expect(getCard('Luis Soto')).not.toHaveTextContent('Pending transfer'));
  });

  it('takes a request out of those for the ward', async () => {
    const { sent } = startWardServer();
    renderWard();
    expect(await screen.findByText('2 admission request')).toBeInTheDocument();
    await openRequest('Elena Ríos', 'Cancel request');

    await write('Reason', 'Went home');
    await press('Cancel request');
    await waitForPanelToClose();

    expect(sent[0].body).toEqual(
      expect.objectContaining({ encounterType: 'cancelled-request-type', patient: 'elena', visit: 'visit-elena' }),
    );
    expect(await screen.findByText('1 admission request')).toBeInTheDocument();
  });

  it('needs to know why', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openFromCard('Luis Soto');

    await write('Reason', '   ');
    await press('Cancel request');

    expect(await getPanel().findByText('Write why it is cancelled')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('keeps what was written when it could not be saved', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openFromCard('Luis Soto');
    await write('Reason', 'Improved');

    refused.add('encounter');
    await press('Cancel request');

    expect(await getPanel().findByText('The request for Luis Soto could not be cancelled')).toBeInTheDocument();
    expect(getPanel().getByRole('textbox', { name: 'Reason' })).toHaveValue('Improved');
    expect(getCard('Luis Soto')).toHaveTextContent('Pending transfer to Surgery');
  });

  it('is not offered to whoever can only look at the ward', async () => {
    startWardServer();
    signIn({ privileges: [wardPrivilege] });
    renderWard();

    const luis = await findCard('Luis Soto');
    expect(luis).toHaveTextContent('Pending transfer to Surgery');
    expect(within(luis).queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument();
  });
});
