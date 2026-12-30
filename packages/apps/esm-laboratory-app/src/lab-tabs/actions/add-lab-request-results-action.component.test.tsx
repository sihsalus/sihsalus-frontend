import {
  getDefaultsFromConfigSchema,
  launchWorkspace2,
  type Order,
  type Patient,
  showModal,
  useConfig,
  useSession,
  userHasAccess,
} from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Config, configSchema } from '../../config-schema';
import AddLabRequestResultsAction from './add-lab-request-results-action.component';

const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockUseConfig = vi.mocked(useConfig<Config>);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

const mockOrder = {
  patient: {
    uuid: 'patient-uuid',
    person: {
      display: 'John Doe',
    },
  } as Partial<Patient>,
  encounter: {
    uuid: 'encounter-uuid',
    visit: {
      uuid: 'visit-uuid',
    },
  },
} as unknown as Order;

describe('AddLabRequestResultsAction', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      laboratoryOrderTypeUuid: 'lab-order-type-uuid',
    });
    mockUseSession.mockReturnValue({ user: { uuid: 'user-1' } } as ReturnType<typeof useSession>);
    mockUserHasAccess.mockReturnValue(true);
  });

  it('opens the results workspace with the same-window lab-order workspace configured', async () => {
    const user = userEvent.setup();

    render(<AddLabRequestResultsAction order={mockOrder} />);

    await user.click(screen.getByRole('button', { name: /Add lab results/i }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'lab-app-test-results-form-workspace',
      expect.objectContaining({
        patient: mockOrder.patient,
        order: mockOrder,
        invalidateLabOrders: expect.any(Function),
        labOrderWorkspaceName: 'lab-app-test-results-add-lab-order-workspace',
      }),
      {
        patient: mockOrder.patient,
        patientUuid: mockOrder.patient.uuid,
        encounterUuid: mockOrder.encounter.uuid,
        visitContext: mockOrder.encounter.visit,
      },
    );
  });

  it('lets the laboratory print the result as soon as it is saved', async () => {
    const user = userEvent.setup();
    render(<AddLabRequestResultsAction order={mockOrder} />);
    await user.click(screen.getByRole('button', { name: /Add lab results/i }));

    (mockLaunchWorkspace2.mock.lastCall[1] as { printResults: () => void }).printResults();

    expect(showModal).toHaveBeenCalledWith(
      'print-lab-results-modal',
      expect.objectContaining({ orders: [{ ...mockOrder, fulfillerStatus: 'COMPLETED' }] }),
    );
  });
});
