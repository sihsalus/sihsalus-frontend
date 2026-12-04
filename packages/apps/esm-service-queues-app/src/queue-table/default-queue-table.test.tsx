import { getDefaultsFromConfigSchema, useConfig, useSession } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  mockLocationSurgery,
  mockLocationTriage,
  mockQueueEntries,
  mockQueueRooms,
  mockSession,
  mockStatusInService,
  mockStatusWaiting,
  mockStatusWaitingForTransfer,
  renderWithSwr,
} from 'test-utils';

import { useQueueRooms } from '../add-provider-queue-room-modal/add-provider-queue-room.resource';
import { type ConfigObject, configSchema } from '../config-schema';
import { useQueueLocations } from '../create-queue-entry/hooks/useQueueLocations';
import { useQueueEntries } from '../hooks/useQueueEntries';
import useQueueStatuses from '../hooks/useQueueStatuses';
import DefaultQueueTable from '../queue-table/default-queue-table.component';
import { getQueueEntryDateCriteria } from '../store/queue-entry-date';
import { updateSelectedQueueStatus, updateSelectedService, useServiceQueuesStore } from '../store/store';
import { useQueueWorkflowMetadata } from '../triage-workflow/triage-workflow.resource';

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseQueueEntries = vi.mocked(useQueueEntries);
const mockQueueLocations = vi.mocked(useQueueLocations);
const mockUseQueueRooms = vi.mocked(useQueueRooms);
const mockUseSession = vi.mocked(useSession);
const mockUseQueueStatuses = vi.mocked(useQueueStatuses);
const mockUpdateSelectedQueueStatus = vi.mocked(updateSelectedQueueStatus);
const mockUpdateSelectedService = vi.mocked(updateSelectedService);
const mockUseServiceQueuesStore = vi.mocked(useServiceQueuesStore);
const mockUseQueueWorkflowMetadata = vi.mocked(useQueueWorkflowMetadata);
const sharedTriageQueueUuid = 'shared-triage-queue';

vi.mock('../create-queue-entry/hooks/useQueueLocations', async () => ({
  ...(await vi.importActual('../create-queue-entry/hooks/useQueueLocations')),
  useQueueLocations: vi.fn(),
}));

vi.mock('../add-provider-queue-room-modal/add-provider-queue-room.resource', async () => ({
  ...(await vi.importActual('../add-provider-queue-room-modal/add-provider-queue-room.resource')),
  useQueueRooms: vi.fn(),
}));

vi.mock('../hooks/useQueueEntries', async () => ({
  ...(await vi.importActual('../hooks/useQueueEntries')),
  useQueueEntries: vi.fn(),
}));

vi.mock('../hooks/useQueueStatuses', () => ({
  default: vi.fn(),
}));

vi.mock('../store/store', () => ({
  updateSelectedQueueStatus: vi.fn(),
  updateSelectedService: vi.fn(),
  useServiceQueuesStore: vi.fn(),
}));

vi.mock('../triage-workflow/triage-workflow.resource', () => ({
  useQueueWorkflowMetadata: vi.fn(),
}));

vi.mock('./queue-table.scss', () => ({
  default: new Proxy({}, { get: (_target, property) => String(property) }),
}));

describe('DefaultQueueTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const config = getDefaultsFromConfigSchema<ConfigObject>(configSchema);
    mockUseConfig.mockReturnValue({
      ...config,
      appointmentTriage: {
        ...config.appointmentTriage,
        triageRouting: { ...config.appointmentTriage.triageRouting, queueUuid: sharedTriageQueueUuid },
      },
      customPatientChartUrl: 'someUrl',
      visitQueueNumberAttributeUuid: 'c61ce16f-272a-41e7-9924-4c555d0932c5',
    });
    mockUseSession.mockReturnValue(mockSession.data);
    mockUseQueueStatuses.mockReturnValue({
      statuses: [mockStatusInService, mockStatusWaiting, mockStatusWaitingForTransfer],
      isLoadingQueueStatuses: false,
      queueStatusesError: undefined,
    });
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: null,
      selectedQueueLocationUuid: null,
      selectedQueueStatusUuid: null,
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockUseQueueWorkflowMetadata.mockImplementation((entries) => ({
      appointmentConfig: undefined,
      entries: entries.map((entry) => ({
        ...entry,
        workflow: {
          isTriageQueue: false,
          sisState: 'notApplicable',
          isSisStateResolved: true,
          triageState: 'notRequired',
        },
      })),
      error: undefined,
      isLoading: false,
    }));
  });

  it('passes the selected entry day to the native reader without changing service or status', () => {
    mockUseServiceQueuesStore.mockReturnValue({
      ...mockUseServiceQueuesStore(),
      selectedQueueEntryDate: '2026-10-11',
      selectedServiceUuid: 'synthetic-service',
      selectedQueueStatusUuid: 'synthetic-status',
    });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      isValidating: false,
      totalCount: 0,
      mutate: vi.fn(),
    });
    renderWithSwr(<DefaultQueueTable />);
    expect(mockUseQueueEntries).toHaveBeenCalledWith({
      service: 'synthetic-service',
      status: 'synthetic-status',
      location: null,
      isEnded: false,
      ...getQueueEntryDateCriteria('2026-10-11'),
    });
  });

  it('renders an empty state view if data is unavailable', async () => {
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      totalCount: 0,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    await screen.findByRole('table');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText(/patients in queue/i)).toBeInTheDocument();
    expect(screen.getByText(/no patients to display/i)).toBeInTheDocument();

    const queueTableCard = screen.getByTestId('queue-table-card');
    expect(queueTableCard).toHaveClass('container');
    expect(within(queueTableCard).getByRole('table')).toBeInTheDocument();
    expect(within(queueTableCard).getByTestId('queue-empty-state')).toBeInTheDocument();
  });

  it('omits UPSS, service and status constraints when every queue filter is All', () => {
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      totalCount: 0,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    expect(mockUseQueueEntries).toHaveBeenCalledWith({
      service: null,
      location: null,
      isEnded: false,
      status: null,
    });
  });

  it('renders queue statuses above the card and updates the selected status', async () => {
    const user = userEvent.setup();
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      totalCount: 0,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    const statusSwitcher = await screen.findByRole('tablist', { name: /queue status/i });
    const queueTableCard = screen.getByTestId('queue-table-card');
    expect(statusSwitcher.nextElementSibling).toBe(queueTableCard);
    expect(within(statusSwitcher).getByRole('tab', { name: /all/i })).toHaveAttribute('aria-selected', 'true');
    expect(within(statusSwitcher).getByRole('tab', { name: /in service/i })).toBeInTheDocument();
    expect(within(statusSwitcher).getByRole('tab', { name: /^waiting$/i })).toBeInTheDocument();
    expect(within(statusSwitcher).getByRole('tab', { name: /waiting for transfer/i })).toBeInTheDocument();
    expect(screen.queryByText(/show patients with status/i)).not.toBeInTheDocument();

    await user.click(within(statusSwitcher).getByRole('tab', { name: /^waiting$/i }));

    expect(mockUpdateSelectedQueueStatus).toHaveBeenCalledWith(mockStatusWaiting.uuid, mockStatusWaiting.display);

    await user.click(within(statusSwitcher).getByRole('tab', { name: /all/i }));

    expect(mockUpdateSelectedQueueStatus).toHaveBeenLastCalledWith(null, 'All');
  });

  it('renders rows safely after selecting a status tab and omits the redundant status column', async () => {
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: null,
      selectedQueueLocationUuid: null,
      selectedQueueStatusUuid: mockStatusWaiting.uuid,
      selectedQueueStatusDisplay: mockStatusWaiting.display,
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: mockQueueEntries,
      isLoading: false,
      error: undefined,
      totalCount: mockQueueEntries.length,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    expect(await screen.findByRole('link', { name: /Alice Johnson/i })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /^(status|estado)$/i })).not.toBeInTheDocument();
  });

  it('restores a persisted status selection and resolves the selected UPSS operationally', async () => {
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: 'service-uuid',
      selectedQueueLocationUuid: 'location-uuid',
      selectedQueueStatusUuid: mockStatusWaiting.uuid,
      selectedQueueStatusDisplay: mockStatusWaiting.display,
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      totalCount: 0,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    expect(await screen.findByRole('tab', { name: /^waiting$/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: `Patients: ${mockStatusWaiting.display}` })).toBeInTheDocument();
    expect(mockUseQueueEntries).toHaveBeenCalledWith({
      service: 'service-uuid',
      location: null,
      isEnded: false,
      status: mockStatusWaiting.uuid,
    });
  });

  it('shows a shared triage queue entry under the UPSS of its visit', async () => {
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: null,
      selectedQueueLocationUuid: 'upss-consulta-externa',
      selectedQueueStatusUuid: null,
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [
        {
          ...mockQueueEntries[0],
          queue: {
            ...mockQueueEntries[0].queue,
            uuid: sharedTriageQueueUuid,
            location: { ...mockQueueEntries[0].queue.location, uuid: 'hospital' },
          },
          visit: {
            ...mockQueueEntries[0].visit,
            location: { uuid: 'upss-consulta-externa' },
          },
        },
        {
          ...mockQueueEntries[1],
          queue: {
            ...mockQueueEntries[1].queue,
            uuid: sharedTriageQueueUuid,
            location: { ...mockQueueEntries[1].queue.location, uuid: 'hospital' },
          },
          visit: {
            ...mockQueueEntries[1].visit,
            location: { uuid: 'upss-rehabilitacion' },
          },
        },
      ],
      isLoading: false,
      error: undefined,
      totalCount: 2,
      isValidating: false,
      mutate: vi.fn(),
    });

    rendeDefaultQueueTable();

    expect(await screen.findByRole('link', { name: /Brian Johnson/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Alice Johnson/i })).not.toBeInTheDocument();
    expect(mockUseQueueEntries).toHaveBeenCalledWith({
      service: null,
      location: null,
      isEnded: false,
      status: null,
    });
  });

  it.each(['upss-hospitalizacion', 'upss-emergencia'])(
    'shows a transfer from %s under Centro Obstetrico, using the receiving queue location',
    async (originLocationUuid) => {
      mockUseServiceQueuesStore.mockReturnValue({
        queueLocationSelectionInitialized: true,
        selectedServiceUuid: null,
        selectedQueueLocationUuid: 'upss-centro-obstetrico',
        selectedQueueStatusUuid: null,
        selectedAppointmentStatus: '',
        selectedQueueRoomTimestamp: new Date(),
        isPermanentProviderQueueRoom: false,
      });
      mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
      mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
      mockUseQueueEntries.mockReturnValue({
        queueEntries: [
          {
            ...mockQueueEntries[0],
            queue: {
              ...mockQueueEntries[0].queue,
              uuid: 'centro-obstetrico-queue',
              location: { ...mockQueueEntries[0].queue.location, uuid: 'upss-centro-obstetrico' },
            },
            visit: {
              ...mockQueueEntries[0].visit,
              location: { uuid: originLocationUuid },
            },
          },
          {
            ...mockQueueEntries[1],
            queue: {
              ...mockQueueEntries[1].queue,
              location: { ...mockQueueEntries[1].queue.location, uuid: originLocationUuid },
            },
            visit: {
              ...mockQueueEntries[1].visit,
              location: { uuid: 'upss-centro-obstetrico' },
            },
          },
        ],
        isLoading: false,
        error: undefined,
        totalCount: 2,
        isValidating: false,
        mutate: vi.fn(),
      });

      rendeDefaultQueueTable();

      expect(await screen.findByRole('link', { name: /Brian Johnson/i })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Alice Johnson/i })).not.toBeInTheDocument();
      expect(mockUseQueueEntries).toHaveBeenCalledWith({
        service: null,
        location: null,
        isEnded: false,
        status: null,
      });
    },
  );

  it('clears a persisted status only after the available statuses finish loading', async () => {
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: null,
      selectedQueueLocationUuid: null,
      selectedQueueStatusUuid: 'removed-status-uuid',
      selectedQueueStatusDisplay: 'Removed status',
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockUseQueueStatuses.mockReturnValue({
      statuses: [],
      isLoadingQueueStatuses: true,
      queueStatusesError: undefined,
    });
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      isLoading: false,
      error: undefined,
      totalCount: 0,
      isValidating: false,
      mutate: vi.fn(),
    });

    const { rerender } = renderWithSwr(<DefaultQueueTable />);

    expect(mockUpdateSelectedQueueStatus).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Removed status' })).toHaveAttribute('aria-selected', 'true');

    mockUseQueueStatuses.mockReturnValue({
      statuses: [],
      isLoadingQueueStatuses: false,
      queueStatusesError: new Error('Unable to load queues'),
    });
    rerender(<DefaultQueueTable />);

    expect(mockUpdateSelectedQueueStatus).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Removed status' })).toHaveAttribute('aria-selected', 'true');

    mockUseQueueStatuses.mockReturnValue({
      statuses: [],
      isLoadingQueueStatuses: false,
      queueStatusesError: undefined,
    });
    rerender(<DefaultQueueTable />);

    await waitFor(() => expect(mockUpdateSelectedQueueStatus).toHaveBeenCalledWith(null, 'All'));
  });

  it('renders a tabular overview of visit queue entry data when available', async () => {
    mockQueueLocations.mockReturnValue({
      queueLocations: [mockLocationSurgery, mockLocationTriage].map(({ uuid, name }) => ({
        resourceType: 'Location',
        id: uuid,
        name,
      })),
      isLoading: false,
      error: null,
    });
    mockUseQueueRooms.mockReturnValue({ rooms: mockQueueRooms.data.results, isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: mockQueueEntries,
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      totalCount: 2,
    });

    rendeDefaultQueueTable();

    await screen.findByRole('table');

    expect(screen.getByText(/patients in queue/i)).toBeInTheDocument();
    expect(screen.queryByText(/no patients to display/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Brian Johnson/i })).toBeInTheDocument();
    const john = screen.getByRole('link', { name: /Alice Johnson/i });
    expect(john).toBeInTheDocument();
    expect(john).toHaveAttribute('href', 'someUrl');

    const expectedColumnHeaders = [
      /name/i,
      /hora de cita|appointment time/i,
      /triaje|triage/i,
      /sis/i,
      /priority/i,
      /status/i,
      /^queue$/i,
      /wait time/i,
      /actions/i,
    ];
    expectedColumnHeaders.forEach((header) => {
      expect(
        screen.getByRole('columnheader', {
          name: header,
        }),
      ).toBeInTheDocument();
    });
  });

  it('uses the standard full-width table filter and filters queue patients', async () => {
    const user = userEvent.setup();
    mockQueueLocations.mockReturnValue({ queueLocations: [], isLoading: false, error: null });
    mockUseQueueRooms.mockReturnValue({ rooms: [], isLoading: false, error: undefined });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: mockQueueEntries,
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      totalCount: 2,
    });

    rendeDefaultQueueTable();

    const search = await screen.findByRole('searchbox', { name: /filter table/i });
    expect(search).toHaveAttribute('placeholder', 'Filter table');

    await user.type(search, 'Alice');

    expect(screen.getByRole('link', { name: /Alice Johnson/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Brian Johnson/i })).not.toBeInTheDocument();
  });

  it('clears the stale service constraint when showing completed triage patients', async () => {
    const user = userEvent.setup();
    mockUseServiceQueuesStore.mockReturnValue({
      queueLocationSelectionInitialized: true,
      selectedServiceUuid: 'triage-service-uuid',
      selectedServiceDisplay: 'Triaje',
      selectedQueueLocationUuid: null,
      selectedQueueStatusUuid: null,
      selectedAppointmentStatus: '',
      selectedQueueRoomTimestamp: new Date(),
      isPermanentProviderQueueRoom: false,
    });
    mockUseQueueEntries.mockReturnValue({
      queueEntries: [],
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      totalCount: 0,
    });

    rendeDefaultQueueTable();

    await user.click(screen.getByRole('combobox', { name: /triaje|triage/i }));
    await user.click(screen.getByRole('option', { name: /realizado|completed/i }));

    expect(mockUpdateSelectedService).toHaveBeenCalledWith(null, 'All');
  });
});

function rendeDefaultQueueTable() {
  renderWithSwr(<DefaultQueueTable />);
}
