import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { mockOrigin, mockPatientUuid, mockStudy } from '../../../test-utils/imaging';
import type { DicomStudy, StudiesWithScores } from '../../types';
import { useImagingAccess } from '../utils/use-imaging-access';
import AssignStudiesTable from './assign-studies-table.component';

vi.mock('./series-details-table.component', () => ({
  default: (props: { studyInstanceUID: string; orthancConfig: { id: number }; canDelete?: boolean }) => (
    <div data-testid="series">
      {`Series of ${props.studyInstanceUID} on server ${props.orthancConfig.id}${props.canDelete ? ' with deletion' : ''}`}
    </div>
  ),
}));
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

const freeStudy: DicomStudy = {
  ...mockStudy,
  id: 1,
  studyInstanceUID: '1.1',
  patientName: 'FREE^STUDY',
  mrsPatientUuid: null,
};
const linkedStudy: DicomStudy = { ...mockStudy, id: 2, studyInstanceUID: '1.2', patientName: 'LINKED^STUDY' };
const foreignStudy: DicomStudy = {
  ...mockStudy,
  id: 3,
  studyInstanceUID: '1.3',
  patientName: 'FOREIGN^STUDY',
  mrsPatientUuid: 'another-patient',
};

const linkButton = 'Link: FREE STUDY, Chest X-ray, 29-Aug-2025';
const unlinkButton = 'Unlink: FREE STUDY, Chest X-ray, 29-Aug-2025';

function buildTable(
  data: StudiesWithScores,
  assignStudyFunction = vi.fn<(study: DicomStudy, isAssign: boolean) => Promise<boolean>>(),
  patientUuid = mockPatientUuid,
) {
  return <AssignStudiesTable assignStudyFunction={assignStudyFunction} data={data} patientUuid={patientUuid} />;
}

function buildPendingSave() {
  let resolve: (succeeded: boolean) => void;
  const save = vi.fn<(study: DicomStudy, isAssign: boolean) => Promise<boolean>>(
    () =>
      new Promise<boolean>((done) => {
        resolve = done;
      }),
  );
  return { save, finish: (succeeded: boolean) => act(async () => resolve(succeeded)) };
}

describe('AssignStudiesTable', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.stubGlobal('location', { origin: mockOrigin });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('says when the server has no studies', () => {
    render(buildTable({ studies: [], scores: {} }));
    expect(screen.getByRole('heading', { name: 'Studies' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it.each([
    ['an object', { '1.1': 80, '1.2': 95 }],
    [
      'a map',
      new Map([
        ['1.1', 80],
        ['1.2', 95],
      ]),
    ],
  ])('lists the best match first, with scores in %s', (_, scores) => {
    render(buildTable({ studies: [foreignStudy, freeStudy, linkedStudy], scores }));
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('LINKED STUDY')).toBeInTheDocument();
    expect(within(rows[0]).getByText('95%')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Linked')).toBeInTheDocument();
    expect(within(rows[1]).getByText('FREE STUDY')).toBeInTheDocument();
    expect(within(rows[1]).getByText('80%')).toBeInTheDocument();
    expect(within(rows[2]).getByText('FOREIGN STUDY')).toBeInTheDocument();
  });

  it('links a study, and offers to unlink it once the server confirms', async () => {
    const save = vi.fn<(study: DicomStudy, isAssign: boolean) => Promise<boolean>>().mockResolvedValue(true);
    render(buildTable({ studies: [freeStudy], scores: {} }, save));
    fireEvent.click(screen.getByRole('button', { name: linkButton }));
    // The second argument decides the message shown by the caller, so it must be a real boolean.
    expect(save).toHaveBeenCalledWith(freeStudy, true);
    fireEvent.click(await screen.findByRole('button', { name: unlinkButton }));
    expect(save).toHaveBeenLastCalledWith(freeStudy, false);
    expect(await screen.findByRole('button', { name: linkButton })).toBeInTheDocument();
  });

  it('does not change shared data, repeat a write in progress or show an unconfirmed link', async () => {
    const study = Object.freeze({ ...freeStudy });
    const { save, finish } = buildPendingSave();
    render(buildTable({ studies: [study], scores: {} }, save));
    fireEvent.click(screen.getByRole('button', { name: linkButton }));
    fireEvent.click(screen.getByRole('button', { name: linkButton }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: linkButton })).toBeDisabled();
    await finish(false);
    expect(screen.getByRole('button', { name: linkButton })).toBeEnabled();
    expect(screen.queryByText('Linked')).not.toBeInTheDocument();
    expect(study.mrsPatientUuid).toBeNull();
  });

  it('discards a confirmation that arrives after the patient changes', async () => {
    const { save, finish } = buildPendingSave();
    const data = { studies: [freeStudy], scores: {} };
    const { rerender } = render(buildTable(data, save));
    fireEvent.click(screen.getByRole('button', { name: linkButton }));
    rerender(buildTable(data, save, 'another-patient'));
    await finish(true);
    await waitFor(() => expect(screen.getByRole('button', { name: linkButton })).toBeEnabled());
    expect(screen.queryByText('Linked')).not.toBeInTheDocument();
  });

  it('explains why a study of another patient cannot be linked', () => {
    render(buildTable({ studies: [foreignStudy], scores: {} }));
    expect(
      screen.getByText('Linked to another patient. If it is a mistake, unlink it first in that chart.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Link|Unlink):/ })).not.toBeInTheDocument();
  });

  it('does not let a read-only user link studies', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: true });
    render(buildTable({ studies: [freeStudy], scores: {} }));
    expect(screen.getByRole('button', { name: linkButton })).toBeDisabled();
  });

  it('shows the series of the chosen study without letting the user delete them', () => {
    render(buildTable({ studies: [freeStudy, linkedStudy], scores: {} }));
    fireEvent.click(screen.getByRole('button', { name: 'Details of FREE STUDY, Chest X-ray, 29-Aug-2025' }));
    expect(screen.getByTestId('series')).toHaveTextContent(/^Series of 1\.1 on server 1$/);
  });
});
