import { getUserFacingErrorMessage, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';
import { fireEvent, render, screen } from '@testing-library/react';

import { usePublishedForms } from '../../utils/published-forms';
import MissedFollowUp from './missed-follow-up.component';
import { useMissedFollowUp } from './missed-follow-up.resource';

vi.mock('./missed-follow-up.resource', () => ({ useMissedFollowUp: vi.fn() }));
vi.mock('../../utils/published-forms', () => ({ usePublishedForms: vi.fn() }));
vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual<typeof import('@openmrs/esm-patient-common-lib')>('@openmrs/esm-patient-common-lib')),
  launchPatientWorkspace: vi.fn(),
}));

const mutate = vi.fn();
const empty = { encounters: [], isLoading: false, isValidating: false, error: undefined, mutate };
const tracingForm = { uuid: 'synthetic-tracing-form', name: 'Synthetic tracing form', published: true };

function mockPublishedForms(forms: Array<typeof tracingForm>) {
  vi.mocked(usePublishedForms).mockReturnValue({
    findForm: (name) => forms.find((form) => form.name === name),
    error: undefined,
    isLoading: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useMissedFollowUp).mockReturnValue(empty);
  mockPublishedForms([tracingForm]);
  vi.mocked(useConfig).mockReturnValue({
    concepts: { missedAppointmentDateUuid: 'missed-date' },
    formsList: { defaulterTracingFormUuid: tracingForm.name },
  });
  vi.mocked(useSession).mockReturnValue({ user: { uuid: 'synthetic-reader', privileges: [] } } as ReturnType<
    typeof useSession
  >);
  vi.mocked(userHasAccess).mockReturnValue(false);
});

it('shows a loading skeleton without offering a new follow-up', () => {
  vi.mocked(useMissedFollowUp).mockReturnValue({ ...empty, isLoading: true });
  const { container } = render(<MissedFollowUp patientUuid="synthetic-patient" />);
  expect(container.querySelector('.cds--skeleton')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
  expect(launchPatientWorkspace).not.toHaveBeenCalled();
});

it.each([401, 403, 500])('renders the shared safe error state for %s, not an empty history', (status) => {
  const error = Object.assign(new Error('Synthetic private backend detail'), { response: { status } });
  vi.mocked(useMissedFollowUp).mockReturnValue({ ...empty, error });
  render(<MissedFollowUp patientUuid="synthetic-patient" />);
  expect(screen.getByRole('heading', { name: 'Pérdida en el seguimiento' })).toBeInTheDocument();
  expect(getUserFacingErrorMessage).toHaveBeenCalledWith(error, expect.any(String), { log: false });
  expect(screen.queryByText(/Synthetic private backend detail|There are no/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
});

it('shows an empty history without a creation action for read-only access', () => {
  render(<MissedFollowUp patientUuid="synthetic-patient" />);
  expect(screen.getByText(/There are no/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
  expect(userHasAccess).toHaveBeenCalledWith('app:hoja.clinica.perdidaSeguimiento.editar', expect.anything());
  expect(launchPatientWorkspace).not.toHaveBeenCalled();
});

it('launches the configured form for the current patient only when modification is allowed', () => {
  vi.mocked(userHasAccess).mockImplementation(
    (privilege) => privilege === 'app:hoja.clinica.perdidaSeguimiento.editar',
  );
  const { rerender } = render(<MissedFollowUp patientUuid="patient-a" />);
  rerender(<MissedFollowUp patientUuid="patient-b" />);
  fireEvent.click(screen.getByRole('button', { name: /record/i }));
  expect(launchPatientWorkspace).toHaveBeenCalledExactlyOnceWith('patient-form-entry-workspace', {
    workspaceTitle: 'Pérdida en el seguimiento',
    mutateForm: mutate,
    formInfo: {
      encounterUuid: '',
      formUuid: 'synthetic-tracing-form',
      patientUuid: 'patient-b',
      visitTypeUuid: '',
      visitUuid: '',
    },
  });
});

it('explains that the form is missing instead of offering an action that would fail', () => {
  mockPublishedForms([]);
  vi.mocked(userHasAccess).mockReturnValue(true);
  render(<MissedFollowUp patientUuid="synthetic-patient" />);
  expect(screen.getByText('There is no form to record this follow-up')).toBeInTheDocument();
  expect(screen.getByText(/There are no/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
});

it('does not present the day of the follow-up as the day of the missed appointment', () => {
  vi.mocked(userHasAccess).mockReturnValue(true);
  const encounter = { uuid: 'without-date', encounterDatetime: '2026-10-05T15:00:00.000+0000', obs: [] };
  vi.mocked(useMissedFollowUp).mockReturnValue({
    ...empty,
    encounters: [encounter] as unknown as ReturnType<typeof useMissedFollowUp>['encounters'],
  });
  render(<MissedFollowUp patientUuid="synthetic-patient" />);
  const [missedDate, followUpDate] = screen.getAllByRole('cell');
  expect(missedDate).toHaveTextContent('--');
  expect(followUpDate).toHaveTextContent(/2026/);

  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(launchPatientWorkspace).toHaveBeenCalledExactlyOnceWith(
    'patient-form-entry-workspace',
    expect.objectContaining({ formInfo: expect.objectContaining({ encounterUuid: 'without-date' }) }),
  );
});
