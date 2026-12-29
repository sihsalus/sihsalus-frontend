import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockLocationInpatientWard, mockPatientAlice } from 'test-utils';
import { mockAdmissionLocation } from '../../test-utils/mocks';
import useWardLocation from '../hooks/useWardLocation';
import { type BedStatus } from '../types';
import { bedLayoutToBed, filterBeds } from '../ward-view/ward-view.resource';
import BedSelector from '../ward-workspace/bed-selector.component';
import EmptyBed from './empty-bed.component';

vi.mock('../hooks/useWardLocation', () => ({ default: vi.fn() }));

const getEmptyBed = (status: BedStatus) => ({ ...filterBeds(mockAdmissionLocation)[0], patients: [], status });

describe('Status of an empty bed', () => {
  it.each<[BedStatus, string]>([
    ['AVAILABLE', 'Empty bed'],
    ['CLEANING', 'Empty bed · In cleaning'],
    ['ISOLATION', 'Empty bed · In isolation'],
    ['MAINTENANCE', 'Empty bed · In maintenance'],
  ])('shows a bed that is %s as "%s"', (status, text) => {
    render(<EmptyBed bed={bedLayoutToBed(getEmptyBed(status))} />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('is in sight when a bed is chosen for a patient, and does not prevent it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const bed = getEmptyBed('CLEANING');
    vi.mocked(useWardLocation).mockReturnValue({
      errorFetchingLocation: null,
      invalidLocation: false,
      isLoadingLocation: false,
      isValidatingLocation: false,
      location: mockLocationInpatientWard,
      mutateLocation: vi.fn(),
    });
    render(
      <BedSelector
        beds={[bed]}
        currentPatient={mockPatientAlice}
        error={undefined}
        isLoadingBeds={false}
        onChange={onChange}
        selectedBedId={0}
      />,
    );

    await user.click(screen.getByText(`${bed.bedNumber} · Empty · In cleaning`));
    expect(onChange.mock.lastCall[0]).toBe(bed.bedId);
  });
});
