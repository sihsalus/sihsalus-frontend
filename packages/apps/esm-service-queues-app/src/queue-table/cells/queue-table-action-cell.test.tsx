import {
  launchWorkspace2,
  navigate,
  showModal,
  showSnackbar,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { fetchFreshPatientVitalStatus } from '@openmrs/esm-patient-common-lib';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockQueueEntryAlice, mockSession } from 'test-utils';

import {
  admissionPrivilege,
  serviceQueuesEditPrivilege,
  serviceQueuesPrivilege,
  vitalsEditPrivilege,
} from '../../constants';
import { useMutateQueueEntries } from '../../hooks/useQueueEntries';
import {
  getAppointmentTriageConfig,
  revalidateCurrentSisState,
  transitionTriagedPatient,
} from '../../triage-workflow/triage-workflow.resource';

import { QueueTableActionCell } from './queue-table-action-cell.component';

const mockShowModal = vi.mocked(showModal);
const mockFetchFreshPatientVitalStatus = vi.mocked(fetchFreshPatientVitalStatus);
const mockUseLayoutType = vi.mocked(useLayoutType);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockGetAppointmentTriageConfig = vi.mocked(getAppointmentTriageConfig);
const mockRevalidateCurrentSisState = vi.mocked(revalidateCurrentSisState);
const mockTransitionTriagedPatient = vi.mocked(transitionTriagedPatient);
const mockNavigate = vi.mocked(navigate);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseMutateQueueEntries = vi.mocked(useMutateQueueEntries);
const mockMutateQueueEntries = vi.fn();

vi.mock('../../hooks/useQueueEntries', async () => ({
  ...(await vi.importActual('../../hooks/useQueueEntries')),
  useMutateQueueEntries: vi.fn(),
}));

vi.mock('../../triage-workflow/triage-workflow.resource', () => ({
  getAppointmentTriageConfig: vi.fn(),
  revalidateCurrentSisState: vi.fn(),
  transitionTriagedPatient: vi.fn(),
}));

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  fetchFreshPatientVitalStatus: vi.fn(),
}));

describe('QueueTableActionCell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLayoutType.mockReturnValue('small-desktop');
    mockUseSession.mockReturnValue(mockSession.data);
    mockUserHasAccess.mockReturnValue(true);
    mockFetchFreshPatientVitalStatus.mockResolvedValue({ dead: false, deathDate: null, isDeceased: false });
    mockRevalidateCurrentSisState.mockResolvedValue('active');
    mockMutateQueueEntries.mockResolvedValue(undefined);
    mockUseMutateQueueEntries.mockReturnValue({ mutateQueueEntries: mockMutateQueueEntries });
  });

  it('labels the overflow menu as actions instead of Carbon default options', async () => {
    const user = userEvent.setup();

    render(<QueueTableActionCell queueEntry={mockQueueEntryAlice} />);

    const actionsButton = screen.getByRole('button', { name: 'Actions' });
    expect(actionsButton).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Options' })).not.toBeInTheDocument();

    await user.click(actionsButton);
    await user.click(screen.getByText('Edit'));

    expect(mockShowModal).toHaveBeenCalledWith(
      'edit-queue-entry-modal',
      expect.objectContaining({ queueEntry: mockQueueEntryAlice, closeModal: expect.any(Function) }),
    );
    expect(mockUserHasAccess).toHaveBeenCalledWith(serviceQueuesEditPrivilege, mockSession.data.user);
  });

  it('does not expose queue actions without the edit privilege', () => {
    mockUserHasAccess.mockReturnValue(false);

    render(<QueueTableActionCell queueEntry={mockQueueEntryAlice} />);

    expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('does not expose patient status actions to an admission-only user', () => {
    mockUserHasAccess.mockImplementation(
      (privilege) =>
        privilege === admissionPrivilege ||
        privilege === serviceQueuesEditPrivilege ||
        privilege === 'Get Queue Entries' ||
        privilege === 'Get Queues' ||
        privilege === 'Manage Queue Entries',
    );

    render(<QueueTableActionCell queueEntry={mockQueueEntryAlice} />);

    expect(screen.queryByRole('button', { name: 'Transition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('does not expose a generic queue action while the triage contract is loading', () => {
    const loadingEntry = {
      ...mockQueueEntryAlice,
      workflow: {
        isTriageQueue: false,
        sisState: 'notConsulted' as const,
        isSisStateResolved: false,
        triageState: 'loading' as const,
      },
    };

    render(<QueueTableActionCell queueEntry={loadingEntry} />);

    expect(screen.queryByRole('button', { name: 'Transition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
  });

  it('no pide Caja mientras la cobertura del paciente aun no se pudo leer', async () => {
    // Regresion: con la cobertura sin resolver (carga inicial o fallo de red)
    // sisState cae a 'notConsulted' y la fila mostraba "Derivar a Caja",
    // mandando a Caja pacientes con SIS vigente.
    const unresolvedEntry = {
      ...mockQueueEntryAlice,
      visit: {
        ...mockQueueEntryAlice.visit,
        uuid: 'visit-uuid',
        location: { uuid: 'visit-location-uuid' },
      },
      workflow: {
        isTriageQueue: true,
        sisState: 'notConsulted' as const,
        isSisStateResolved: false,
        triageState: 'pending' as const,
      },
    };

    render(<QueueTableActionCell queueEntry={unresolvedEntry} />);

    expect(screen.queryByRole('button', { name: /Derivar a Caja|Requiere Caja/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Realizar triaje' })).toBeDisabled();
  });

  it('opens the triage workspace for a patient waiting in the triage queue', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: {
        ...mockQueueEntryAlice.visit,
        uuid: 'visit-uuid',
        location: { uuid: 'visit-location-uuid' },
      },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockGetAppointmentTriageConfig.mockResolvedValue({
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    });

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'service-queues-patient-vitals-workspace',
      expect.objectContaining({
        encounterTypeUuid: 'triage-encounter-type-uuid',
        locationUuid: 'triage-location-uuid',
        expectedVisitUuid: 'visit-uuid',
        onVitalsSaved: expect.any(Function),
      }),
      null,
      { patientUuid: mockQueueEntryAlice.patient.uuid },
    );
  });

  it('opens triage for explicitly known non-SIS financing without sending the patient to cashier', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'notApplicable' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockRevalidateCurrentSisState.mockResolvedValue('notApplicable');
    mockGetAppointmentTriageConfig.mockResolvedValue({
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    });

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);

    expect(screen.queryByRole('button', { name: /Derivar a Caja|Requiere Caja/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));

    expect(mockRevalidateCurrentSisState).toHaveBeenCalledWith(triageQueueEntry, true);
    expect(mockLaunchWorkspace2).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('allows a nurse to perform triage without exposing administrative queue actions', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockUserHasAccess.mockImplementation(
      (privilege) => privilege === serviceQueuesPrivilege || privilege === vitalsEditPrivilege,
    );
    mockGetAppointmentTriageConfig.mockResolvedValue({
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    });

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);

    expect(mockUserHasAccess).toHaveBeenCalledWith(vitalsEditPrivilege, mockSession.data.user);
    expect(mockUserHasAccess).toHaveBeenCalledWith(serviceQueuesPrivilege, mockSession.data.user);
    expect(mockUserHasAccess).not.toHaveBeenCalledWith('Manage Queue Entries', mockSession.data.user);
    expect(screen.queryByRole('button', { name: 'Actions' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));
    expect(mockLaunchWorkspace2).toHaveBeenCalled();
  });

  it('does not offer triage for a deceased patient returned by the queue API', () => {
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      patient: {
        ...mockQueueEntryAlice.patient,
        person: { uuid: 'person-uuid', dead: true, deathDate: '2026-08-12T15:41:28.000Z' },
      },
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockUserHasAccess.mockImplementation((privilege) => privilege !== serviceQueuesEditPrivilege);

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);

    expect(screen.queryByRole('button', { name: 'Realizar triaje' })).not.toBeInTheDocument();
  });

  it('keeps only administrative cleanup actions for a deceased patient', async () => {
    const user = userEvent.setup();
    const deceasedQueueEntry = {
      ...mockQueueEntryAlice,
      patient: {
        ...mockQueueEntryAlice.patient,
        person: { uuid: 'person-uuid', dead: true, deathDate: '2026-08-12T15:41:28.000Z' },
      },
    };

    render(<QueueTableActionCell queueEntry={deceasedQueueEntry} />);

    expect(screen.queryByRole('button', { name: 'Transition' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.queryByText('Undo transition')).not.toBeInTheDocument();
    expect(screen.getByText('Remove patient')).toBeInTheDocument();
  });

  it('fresh-checks vital status before opening triage and blocks a concurrent death', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockFetchFreshPatientVitalStatus.mockResolvedValueOnce({
      dead: true,
      deathDate: '2026-08-12T15:41:28.000Z',
      isDeceased: true,
    });

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));

    expect(mockFetchFreshPatientVitalStatus).toHaveBeenCalledWith(mockQueueEntryAlice.patient.uuid);
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'error',
        title: 'Triaje no disponible',
      }),
    );
  });

  const savedTriage = {
    patientUuid: mockQueueEntryAlice.patient.uuid,
    visitUuid: 'visit-uuid',
    encounterTypeUuid: 'triage-encounter-type-uuid',
  };

  it.each(['patientUuid', 'visitUuid', 'encounterTypeUuid'])('does not route a different saved %s', async (key) => {
    const entry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: savedTriage.visitUuid },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockGetAppointmentTriageConfig.mockResolvedValue({
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: savedTriage.encounterTypeUuid,
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    });
    render(<QueueTableActionCell queueEntry={entry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Realizar triaje' }));
    const options = mockLaunchWorkspace2.mock.calls[0][1] as {
      onVitalsSaved: (saved: typeof savedTriage) => Promise<{ feedbackHandled: true }>;
    };
    await expect(options.onVitalsSaved({ ...savedTriage, [key]: 'different-uuid' })).resolves.toEqual({
      feedbackHandled: true,
    });
    expect(mockTransitionTriagedPatient).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'error',
        title: 'Derivación detenida',
      }),
    );
  });

  it('fresh-checks again after vitals and does not route a patient who died while triage was open', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockGetAppointmentTriageConfig.mockResolvedValue({
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    });
    mockFetchFreshPatientVitalStatus
      .mockResolvedValueOnce({ dead: false, deathDate: null, isDeceased: false })
      .mockResolvedValueOnce({
        dead: true,
        deathDate: '2026-08-12T15:41:28.000Z',
        isDeceased: true,
      });

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));
    const workspaceOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onVitalsSaved: (saved: typeof savedTriage) => Promise<{ feedbackHandled: true }>;
    };
    await expect(workspaceOptions.onVitalsSaved(savedTriage)).resolves.toEqual({ feedbackHandled: true });

    expect(mockFetchFreshPatientVitalStatus).toHaveBeenCalledTimes(2);
    expect(mockTransitionTriagedPatient).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', title: 'Triaje guardado. Pase sin confirmar' }),
    );
  });

  it('blocks triage and directs a patient without active SIS financing to the cashier', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'inactive' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);
    expect(screen.queryByRole('button', { name: 'Realizar triaje' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Derivar a Caja/ }));

    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Triaje bloqueado por financiamiento', kind: 'warning' }),
    );
    expect(mockNavigate).toHaveBeenCalledWith({ to: '/openmrs/spa/home/billing' });
  });

  it('revalidates current coverage and blocks a stale active row before opening triage', async () => {
    const user = userEvent.setup();
    const triageQueueEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: 'visit-uuid' },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    mockRevalidateCurrentSisState.mockResolvedValue('inactive');

    render(<QueueTableActionCell queueEntry={triageQueueEntry} />);
    await user.click(screen.getByRole('button', { name: 'Realizar triaje' }));

    expect(mockRevalidateCurrentSisState).toHaveBeenCalledWith(triageQueueEntry, true);
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockFetchFreshPatientVitalStatus).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Triaje bloqueado por financiamiento', kind: 'warning' }),
    );
  });

  describe('single submission of the pass to care', () => {
    const triageConfig = {
      appointmentArrivalRules: [],
      appointmentVisitAttributeTypeUuid: 'appointment-attribute-type-uuid',
      triageRouting: {
        enabled: true,
        encounterTypeUuid: savedTriage.encounterTypeUuid,
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
    };
    const pendingTriageEntry = {
      ...mockQueueEntryAlice,
      visit: { ...mockQueueEntryAlice.visit, uuid: savedTriage.visitUuid },
      workflow: {
        isTriageQueue: true,
        sisState: 'active' as const,
        isSisStateResolved: true,
        triageState: 'pending' as const,
      },
    };
    const completedTriageEntry = {
      ...pendingTriageEntry,
      workflow: { ...pendingTriageEntry.workflow, triageState: 'completed' as const },
    };

    it('routes once when the pass is confirmed twice in the same tick', async () => {
      render(<QueueTableActionCell queueEntry={completedTriageEntry} />);
      const sendToCare = screen.getByRole('button', { name: 'Enviar a atención' });

      // Los dos clics llegan antes de que React renderice el botón deshabilitado.
      act(() => {
        sendToCare.click();
        sendToCare.click();
      });

      await waitFor(() =>
        expect(mockShowSnackbar).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'success', title: 'Triaje realizado' }),
        ),
      );
      expect(mockRevalidateCurrentSisState).toHaveBeenCalledTimes(1);
      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(1);
      expect(mockTransitionTriagedPatient).toHaveBeenCalledWith(completedTriageEntry);
    });

    it('routes once when the saved-vitals callback fires twice without waiting', async () => {
      mockGetAppointmentTriageConfig.mockResolvedValue(triageConfig);
      render(<QueueTableActionCell queueEntry={pendingTriageEntry} />);
      await userEvent.click(screen.getByRole('button', { name: 'Realizar triaje' }));
      const options = mockLaunchWorkspace2.mock.calls[0][1] as {
        onVitalsSaved: (saved: typeof savedTriage) => Promise<{ feedbackHandled: true }>;
      };

      const results = await Promise.all([options.onVitalsSaved(savedTriage), options.onVitalsSaved(savedTriage)]);

      expect(results).toEqual([{ feedbackHandled: true }, { feedbackHandled: true }]);
      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(1);
    });

    it('refreshes the queue, keeps the error notice and allows a retry when the pass fails', async () => {
      const user = userEvent.setup();
      mockTransitionTriagedPatient.mockRejectedValueOnce(new Error('Synthetic routing failure'));
      render(<QueueTableActionCell queueEntry={completedTriageEntry} />);
      const sendToCare = screen.getByRole('button', { name: 'Enviar a atención' });

      await user.click(sendToCare);

      await waitFor(() => expect(sendToCare).toBeEnabled());
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'Triaje guardado. Pase sin confirmar' }),
      );
      // Un refresco tras revalidar la cobertura y otro tras el fallo del pase.
      expect(mockMutateQueueEntries).toHaveBeenCalledTimes(2);

      await user.click(sendToCare);

      await waitFor(() =>
        expect(mockShowSnackbar).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'success', title: 'Triaje realizado' }),
        ),
      );
      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(2);

      // Después de un éxito la protección también queda libre.
      await waitFor(() => expect(sendToCare).toBeEnabled());
      await user.click(sendToCare);

      await waitFor(() => expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(3));
    });

    it('refreshes the queue and lets saved vitals retry after a failed pass', async () => {
      mockGetAppointmentTriageConfig.mockResolvedValue(triageConfig);
      mockTransitionTriagedPatient.mockRejectedValueOnce(new Error('Synthetic routing failure'));
      render(<QueueTableActionCell queueEntry={pendingTriageEntry} />);
      await userEvent.click(screen.getByRole('button', { name: 'Realizar triaje' }));
      const options = mockLaunchWorkspace2.mock.calls[0][1] as {
        onVitalsSaved: (saved: typeof savedTriage) => Promise<{ feedbackHandled: true }>;
      };
      mockMutateQueueEntries.mockClear();

      await expect(options.onVitalsSaved(savedTriage)).resolves.toEqual({ feedbackHandled: true });

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'Triaje guardado. Pase sin confirmar' }),
      );
      expect(mockMutateQueueEntries).toHaveBeenCalledTimes(1);

      await expect(options.onVitalsSaved(savedTriage)).resolves.toEqual({ feedbackHandled: true });

      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(2);
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'success', title: 'Triaje realizado' }),
      );
    });

    it('shows a single notice and allows a retry when the refresh after a failed pass also fails', async () => {
      const user = userEvent.setup();
      mockTransitionTriagedPatient.mockRejectedValueOnce(new Error('Synthetic routing failure'));
      // El primer refresco es el que sigue a la revalidación de cobertura; falla el del pase.
      mockMutateQueueEntries
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('Synthetic refresh failure'));
      render(<QueueTableActionCell queueEntry={completedTriageEntry} />);
      const sendToCare = screen.getByRole('button', { name: 'Enviar a atención' });

      await user.click(sendToCare);

      await waitFor(() => expect(sendToCare).toBeEnabled());
      expect(mockMutateQueueEntries).toHaveBeenCalledTimes(2);
      expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'Triaje guardado. Pase sin confirmar' }),
      );

      await user.click(sendToCare);

      await waitFor(() =>
        expect(mockShowSnackbar).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'success', title: 'Triaje realizado' }),
        ),
      );
      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(2);
    });

    it('does not reject the saved-vitals callback when the refresh after a failed pass also fails', async () => {
      mockGetAppointmentTriageConfig.mockResolvedValue(triageConfig);
      mockTransitionTriagedPatient.mockRejectedValueOnce(new Error('Synthetic routing failure'));
      render(<QueueTableActionCell queueEntry={pendingTriageEntry} />);
      await userEvent.click(screen.getByRole('button', { name: 'Realizar triaje' }));
      const options = mockLaunchWorkspace2.mock.calls[0][1] as {
        onVitalsSaved: (saved: typeof savedTriage) => Promise<{ feedbackHandled: true }>;
      };
      mockMutateQueueEntries.mockRejectedValueOnce(new Error('Synthetic refresh failure'));

      await expect(options.onVitalsSaved(savedTriage)).resolves.toEqual({ feedbackHandled: true });

      expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'Triaje guardado. Pase sin confirmar' }),
      );

      await expect(options.onVitalsSaved(savedTriage)).resolves.toEqual({ feedbackHandled: true });

      expect(mockTransitionTriagedPatient).toHaveBeenCalledTimes(2);
    });
  });
});
