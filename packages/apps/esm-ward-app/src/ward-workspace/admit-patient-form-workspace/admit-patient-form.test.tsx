import { showSnackbar, useFeatureFlag } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import {
  choose,
  getCard,
  getPanel,
  openRequest,
  press,
  renderWard,
  waitForPanelToClose,
} from '../../../test-utils/render-ward';
import { signIn, startWardServer } from '../../../test-utils/ward-server';

const getSaveButton = () => getPanel().getByRole('button', { name: 'Admit to this ward' });

describe('Admitting a patient who was requested for the ward', () => {
  it('registers the admission in their visit and gives them the chosen bed', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    expect(getPanel().getByRole('heading', { name: 'Admit patient' })).toBeInTheDocument();
    expect(getPanel().getByText('Elena Ríos')).toBeInTheDocument();
    expect(getPanel().getByRole('radio', { name: 'M-01 · Juan Vega' })).toBeInTheDocument();
    expect(getPanel().getByRole('radio', { name: 'M-03 · Empty · In cleaning' })).toBeEnabled();
    await choose('M-10 · Empty');
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: {
          encounterProviders: [{ encounterRole: 'clinician-role', provider: 'provider' }],
          encounterType: 'admission-type',
          location: 'medicine',
          obs: [],
          patient: 'elena',
          visit: 'visit-elena',
        },
        request: 'POST encounter',
      },
      { body: { encounterUuid: 'saved-1', patientUuid: 'elena' }, request: 'POST beds/10' },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({ kind: 'success', title: 'Elena Ríos is now on Medicine' });
    expect(await screen.findByText('1 admission request')).toBeInTheDocument();
    expect(getCard('Elena Ríos')).toHaveTextContent('M-10');
  });

  it('is a transfer for whoever comes from another ward, where their bed is left free', async () => {
    const { findPerson, sent } = startWardServer();
    renderWard();
    await openRequest('Pedro Luna', 'Receive patient');

    await choose('No bed');
    await press('Transfer to this ward');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({ encounterType: 'transfer-type', location: 'medicine', visit: 'visit-pedro' }),
        request: 'POST encounter',
      },
      { request: 'DELETE beds/21' },
    ]);
    expect(findPerson('pedro').bed).toBeUndefined();
    expect(await screen.findByRole('button', { name: 'Pedro Luna' })).toBeInTheDocument();
    expect(getCard('Pedro Luna')).toHaveTextContent('No bed');
  });

  it('asks for the bed, or to say that there is none', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    await press('Admit to this ward');

    expect(await getPanel().findByText('Choose a bed, or say that there is none yet')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it.each([
    { hasBedManagement: true, where: 'on a ward that has none' },
    { hasBedManagement: false, where: 'where they are not registered' },
  ])('does not ask for a bed $where', async ({ hasBedManagement }) => {
    const { sent } = startWardServer({ beds: [] });
    vi.mocked(useFeatureFlag).mockReturnValue(hasBedManagement);
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    expect(getPanel().queryByRole('radio')).not.toBeInTheDocument();
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(sent.map(({ request }) => request)).toEqual(['POST encounter']);
    expect(await screen.findByRole('button', { name: 'Elena Ríos' })).toBeInTheDocument();
  });

  it('keeps the form with what was chosen when nothing could be saved', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');
    await choose('M-10 · Empty');

    refused.add('encounter');
    await press('Admit to this ward');
    expect(await getPanel().findByText('Failed to admit Elena Ríos')).toBeInTheDocument();
    expect(getPanel().getByText('Nothing was saved. Try again in a moment.')).toBeInTheDocument();
    expect(getPanel().getByRole('radio', { name: 'M-10 · Empty' })).toBeChecked();
    expect(showSnackbar).not.toHaveBeenCalled();

    refused.clear();
    await press('Admit to this ward');
    await waitForPanelToClose();
    expect(await screen.findByRole('button', { name: 'Elena Ríos' })).toBeInTheDocument();
  });

  it('does not ask again for the admission when only the bed could not be saved', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');
    await choose('M-10 · Empty');

    refused.add('beds');
    await press('Admit to this ward');
    await waitForPanelToClose();

    expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', title: 'Elena Ríos is now on Medicine' });
    expect(showSnackbar).toHaveBeenLastCalledWith({
      kind: 'warning',
      subtitle: 'Choose the bed again from the card of the patient.',
      title: 'The patient is on the ward, but their bed could not be saved',
    });
    expect(await screen.findByRole('button', { name: 'Elena Ríos' })).toBeInTheDocument();
    expect(getCard('Elena Ríos')).toHaveTextContent('No bed');
  });

  it('says beforehand that it cannot be saved without the settings of the server', async () => {
    startWardServer().broken.add('configuration');
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    expect(await getPanel().findByText('The form could not be loaded')).toBeInTheDocument();
    expect(getSaveButton()).toBeDisabled();
  });

  it('says beforehand that whoever is signed in cannot attend patients', async () => {
    startWardServer();
    signIn({ isProvider: false });
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    expect(await getPanel().findByText('Your user is not registered as health personnel')).toBeInTheDocument();
    expect(getSaveButton()).toBeDisabled();
  });

  it('goes back to the requests without saving anything', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openRequest('Elena Ríos', 'Admit patient');

    await press('Cancel');

    expect(getPanel().getByRole('heading', { name: 'Admission requests' })).toBeInTheDocument();
    expect(sent).toEqual([]);
  });
});
