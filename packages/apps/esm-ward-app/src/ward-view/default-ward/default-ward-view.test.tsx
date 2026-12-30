import { useFeatureFlag } from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { findCard, getCard, getPanel, openPatient, readFact, renderWard } from '../../../test-utils/render-ward';
import { signIn, startWardServer } from '../../../test-utils/ward-server';
import { wardPrivilege } from '../../constant';

const readMetric = (name: string) => readFact(screen.getByRole('main'), name);
const pressRetry = async () => userEvent.click(screen.getByRole('button', { name: 'Retry' }));

describe('A ward', () => {
  it('shows who is in it, in which bed, and how many beds are free', async () => {
    startWardServer();
    renderWard();

    const juan = await findCard('Juan Vega');
    expect(juan).toHaveTextContent('M-01');
    expect(juan).toHaveTextContent('Admitted 2 day ago');
    expect(await within(juan).findByText('Labs: 2 pending')).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Medicine' })).toBeInTheDocument();
    expect(screen.getByText('Empty bed')).toBeInTheDocument();
    expect(screen.getByText('Empty bed · In cleaning')).toBeInTheDocument();
    expect(readMetric('Patients')).toBe('3');
    // The bed that is being cleaned is empty too, but it cannot receive anybody yet.
    expect(readMetric('Free beds')).toBe('1');
    expect(readMetric('Total beds')).toBe('4');
    expect(readMetric('Pending out')).toBe('1');
  });

  it('puts first whoever has no bed yet, and says where they are waiting to go', async () => {
    startWardServer();
    renderWard();

    const luis = await findCard('Luis Soto');
    expect(within(screen.getByRole('main')).getAllByRole('listitem')[0]).toBe(luis);
    expect(luis).toHaveTextContent('No bed');
    expect(luis).toHaveTextContent('Admitted 4 day ago');
    expect(luis).toHaveTextContent('Time on this ward: 3 hour');
    expect(luis).toHaveTextContent('Pending transfer to Surgery');
  });

  it('shows together two patients who share a bed', async () => {
    startWardServer().findPerson('luis').bed = 1;
    renderWard();

    const luis = await findCard('Luis Soto');
    expect(luis).toBe(getCard('Juan Vega'));
    expect(within(luis).getByText('Bed share')).toBeInTheDocument();
  });

  it('warns about somebody who has a bed without being admitted, and lets put it right', async () => {
    startWardServer().findPerson('pedro').bed = 10;
    renderWard();

    expect(await screen.findByText('Admitted to Surgery')).toBeInTheDocument();
    expect(getCard('Pedro Luna')).toHaveTextContent('Admitted to Surgery');
    expect(getCard('Rosa Díaz')).toHaveTextContent('No admission found');

    await userEvent.click(within(getCard('Rosa Díaz')).getByRole('button', { name: 'Register on this ward' }));
    expect(getPanel().getByRole('heading', { name: 'Admit patient' })).toBeInTheDocument();
    expect(await getPanel().findByText('Rosa Díaz')).toBeInTheDocument();
  });

  it('says what it could not read instead of showing less than there is, and reads it again', async () => {
    const { broken } = startWardServer();
    broken.add('admissions').add('requests');
    renderWard();

    expect(await findCard('Juan Vega')).toHaveTextContent('M-01');
    expect(screen.getByText('The ward could not be read completely')).toBeInTheDocument();
    expect(screen.getByText('Missing or out of date: admitted patients, admission requests.')).toBeInTheDocument();
    // What the server says about it is not for whoever attends the ward.
    expect(screen.queryByText(/A concept with a mapping is missing/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^\d+ admission request/)).not.toBeInTheDocument();
    expect(readMetric('Patients')).toBe('–');
    expect(readMetric('Free beds')).toBe('1');
    // They have a bed. Whether they were admitted is what is not known.
    expect(screen.queryByText('No admission found')).not.toBeInTheDocument();

    broken.clear();
    await pressRetry();

    expect(await findCard('Luis Soto')).toHaveTextContent('No bed');
    expect(await screen.findByText('2 admission request')).toBeInTheDocument();
    expect(screen.queryByText('The ward could not be read completely')).not.toBeInTheDocument();
    expect(readMetric('Patients')).toBe('3');
  });

  it('keeps those who were in sight when a later reading fails', async () => {
    const { broken } = startWardServer();
    broken.add('beds');
    renderWard();

    expect(await findCard('Luis Soto')).toHaveTextContent('Pending transfer to Surgery');
    expect(screen.getByText('Missing or out of date: beds.')).toBeInTheDocument();
    expect(readMetric('Total beds')).toBe('–');
    expect(screen.queryByText('No beds configured for this location')).not.toBeInTheDocument();

    broken.clear();
    broken.add('admissions');
    await pressRetry();

    expect(await screen.findByText('Missing or out of date: admitted patients.')).toBeInTheDocument();
    expect(getCard('Luis Soto')).toHaveTextContent('Pending transfer to Surgery');
    expect(getCard('Juan Vega')).toHaveTextContent('M-01');
  });

  it('still shows who is in each bed on a server that lacks the concepts of the requests', async () => {
    startWardServer({ hasDispositionConcepts: false });
    renderWard();

    expect(await findCard('Juan Vega')).toHaveTextContent('M-01');
    expect(getCard('Rosa Díaz')).toHaveTextContent('M-02');
    expect(screen.getByText('The ward could not be read completely')).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ admission request/)).not.toBeInTheDocument();
  });

  it('shows who is admitted where beds are not registered', async () => {
    startWardServer();
    vi.mocked(useFeatureFlag).mockReturnValue(false);
    renderWard();

    expect(await findCard('Luis Soto')).not.toHaveTextContent('No bed');
    expect(screen.getByRole('button', { name: 'Juan Vega' })).toBeInTheDocument();
    expect(screen.queryByText('Free beds')).not.toBeInTheDocument();
    expect(screen.queryByText('No beds configured for this location')).not.toBeInTheDocument();
  });

  it('says that it has no beds yet, without hiding its patients', async () => {
    startWardServer({ beds: [] });
    renderWard();

    expect(await findCard('Juan Vega')).toHaveTextContent('No bed');
    expect(screen.getByText('No beds configured for this location')).toBeInTheDocument();
    expect(screen.getByText('Beds are added in Bed management.')).toBeInTheDocument();
  });

  it('says that there is nobody', async () => {
    startWardServer({ beds: [], people: [] });
    renderWard();

    expect(await screen.findByText('There are no patients on this ward')).toBeInTheDocument();
    expect(readMetric('Patients')).toBe('0');
    expect(screen.queryByRole('button', { name: 'Review requests' })).not.toBeInTheDocument();
  });

  it('can only be looked at by whoever cannot change it', async () => {
    startWardServer();
    signIn({ privileges: [wardPrivilege] });
    renderWard();

    expect(await screen.findByText('No admission found')).toBeInTheDocument();
    expect(screen.getByText('Pending transfer to Surgery')).toBeInTheDocument();
    for (const name of ['Add patient to ward', 'Cancel request', 'Register on this ward']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }

    // Their menu only has their own panel.
    await openPatient('Juan Vega');
    expect(within(screen.getByRole('navigation')).getAllByRole('button')).toHaveLength(1);
  });
});

describe('The requests for a ward', () => {
  const openRequests = async () => userEvent.click(await screen.findByRole('button', { name: 'Review requests' }));

  it('say who is waiting, where they come from and why', async () => {
    startWardServer();
    renderWard();

    expect(await screen.findByText('2 admission request')).toBeInTheDocument();
    await openRequests();
    expect(getPanel().getByRole('heading', { name: 'Admission requests' })).toBeInTheDocument();
    const [elena, pedro] = getPanel().getAllByRole('listitem');

    expect(within(elena).getByText('Elena Ríos')).toBeInTheDocument();
    expect(readFact(elena, 'Requested on')).toMatch(/\d/);
    expect(readFact(elena, 'Comes from')).toBe('Emergency');
    expect(readFact(elena, 'Requested by')).toBe('Carmen Flores');
    expect(readFact(elena, 'Note')).toBe('Needs oxygen & fluids');
    expect(within(elena).getByRole('button', { name: 'Admit patient' })).toBeInTheDocument();

    expect(within(pedro).getByText('Pedro Luna')).toBeInTheDocument();
    expect(readFact(pedro, 'Comes from')).toBe('Surgery');
    expect(within(pedro).queryByText('Note')).not.toBeInTheDocument();
    expect(within(pedro).getByRole('button', { name: 'Receive patient' })).toBeInTheDocument();
  });

  it('can be read by whoever cannot attend them', async () => {
    startWardServer();
    signIn({ privileges: [wardPrivilege] });
    renderWard();

    await openRequests();
    expect(getPanel().getByText('Needs oxygen & fluids')).toBeInTheDocument();
    expect(getPanel().queryByRole('button')).not.toBeInTheDocument();
  });

  it('stay in sight, with a warning, when they cannot be read again', async () => {
    const { broken } = startWardServer();
    broken.add('beds');
    renderWard();
    await openRequests();

    broken.clear();
    broken.add('requests');
    await pressRetry();

    expect(await getPanel().findByText('Error loading patient admission requests')).toBeInTheDocument();
    expect(getPanel().getByText('There may be others, or some may already be attended.')).toBeInTheDocument();
    expect(getPanel().getAllByRole('listitem')).toHaveLength(2);
  });

  it('say when nobody is waiting any more', async () => {
    const { broken, hospital } = startWardServer();
    broken.add('beds');
    renderWard();
    await openRequests();

    broken.clear();
    hospital.people = hospital.people.filter(({ request }) => request?.ward !== 'medicine');
    await pressRetry();

    expect(await getPanel().findByText('No pending admission requests')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review requests' })).not.toBeInTheDocument();
  });
});
