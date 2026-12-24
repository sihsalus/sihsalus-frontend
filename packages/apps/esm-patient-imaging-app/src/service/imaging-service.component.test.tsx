import { openmrsFetch } from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';
import { mockImagingServer, mockOrder, signIn } from '../../test-utils/imaging-service';
import { imagingServiceEditPrivilege, imagingServicePrivilege } from '../imaging/constants';
import ImagingService from './imaging-service.component';

const performedOrder = { ...mockOrder, uuid: 'performed-order', fulfillerStatus: 'IN_PROGRESS' };
const getTable = (name: string) => screen.getByRole('table', { name });
const openTab = (name: string | RegExp) => fireEvent.click(screen.getByRole('tab', { name }));

/** Addresses of the lists that were read, for one state of the exams. */
const getReads = (status: string) =>
  vi
    .mocked(openmrsFetch)
    .mock.calls.map(([url]) => url)
    .filter((url) => url.includes(`fulfillerStatus=${status}`));

describe('ImagingService', () => {
  beforeEach(() => signIn(imagingServicePrivilege, imagingServiceEditPrivilege));

  it('says how many exams wait to be performed and to be reported', async () => {
    mockImagingServer(mockOrder, { ...mockOrder, uuid: 'another-order' }, performedOrder);
    renderWithSwr(<ImagingService />);

    expect(await screen.findByRole('tab', { name: 'To perform (2)' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'To report (1)' })).toBeInTheDocument();
    expect(within(getTable('To perform')).getAllByRole('row')).toHaveLength(3);
  });

  it('moves an exam to the next list when it is performed', async () => {
    mockImagingServer(mockOrder);
    renderWithSwr(<ImagingService />);
    fireEvent.click(await screen.findByRole('button', { name: /^Mark as performed/ }));

    expect(await screen.findByRole('tab', { name: 'To report (1)' })).toBeInTheDocument();
    expect(screen.getByText('There are no exams to perform.')).toBeInTheDocument();
    openTab('To report (1)');
    expect(within(getTable('To report')).getByText('Knee X-ray')).toBeInTheDocument();
  });

  it('reads the finished exams only when somebody looks for them, in the chosen period', async () => {
    mockImagingServer({ ...mockOrder, fulfillerStatus: 'DECLINED' });
    renderWithSwr(<ImagingService />);
    await screen.findByText('There are no exams to perform.');
    expect(getReads('COMPLETED')).toEqual([]);

    openTab('Finished');
    await waitFor(() => expect(getTable('Finished')).toBeInTheDocument());

    fireEvent.change(screen.getByRole('combobox', { name: 'Requested' }), { target: { value: '365' } });
    const getStart = (url: string) => new Date(new URLSearchParams(url).get('activatedOnOrAfterDate')).valueOf();
    await waitFor(() => {
      const [lastMonth, ...others] = getReads('COMPLETED').map(getStart);
      expect(others.at(-1)).toBeLessThan(lastMonth);
    });
  });

  it('does not say that there are no exams when they could not be read', async () => {
    const server = mockImagingServer(mockOrder);
    server.unavailable = /RECEIVED/;
    renderWithSwr(<ImagingService />);

    expect(await screen.findByText('There are no exams to report.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
    expect(screen.queryByText('There are no exams to perform.')).not.toBeInTheDocument();
    expect(screen.queryByText(/private server detail/)).not.toBeInTheDocument();
  });
});
