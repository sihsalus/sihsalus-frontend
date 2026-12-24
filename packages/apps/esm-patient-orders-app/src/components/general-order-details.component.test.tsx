import type { Order } from '@openmrs/esm-patient-common-lib';
import { render, screen } from '@testing-library/react';
import { useLabEncounter } from '../lab-results/lab-results.resource';
import GeneralOrderDetails from './general-order-details.component';

vi.mock('../lab-results/lab-results.resource', () => ({ useLabEncounter: vi.fn() }));

const order = {
  uuid: 'imaging-order',
  concept: { uuid: 'exam', display: 'Knee X-ray' },
  encounter: { uuid: 'order-encounter' },
  fulfillerStatus: 'COMPLETED',
  instructions: 'Both knees ||priorityUuid:e724bdb6-2c75-4b6f-a00c-d43f2c372974||',
  orderReasonNonCoded: 'Suspected fracture',
  type: 'order',
} as Order;

const observation = (concept: string, value: unknown, changes: Record<string, unknown> = {}) => ({
  uuid: concept,
  concept: { uuid: concept, display: concept },
  obsDatetime: '2026-12-21T15:00:00.000+0000',
  order: { uuid: order.uuid },
  value,
  ...changes,
});

const mockEncounter = (response: { obs?: Array<unknown>; error?: Error; isLoading?: boolean }) =>
  vi.mocked(useLabEncounter).mockReturnValue({
    encounter: response.obs ? { obs: response.obs } : undefined,
    error: response.error,
    isLoading: Boolean(response.isLoading),
  } as unknown as ReturnType<typeof useLabEncounter>);

const detail = (term: string) => screen.getByText(term).nextElementSibling;

describe('GeneralOrderDetails', () => {
  it('shows every part of the report, in the same order each time', () => {
    mockEncounter({
      obs: [
        observation('Knee X-ray', null, {
          groupMembers: [
            observation('Hallazgos', 'No fracture lines'),
            observation('Diagnóstico', 'Normal knee'),
            observation('Diagnóstico previo', 'Fracture', { voided: true }),
          ],
        }),
      ],
    });
    render(<GeneralOrderDetails order={order} />);

    expect(useLabEncounter).toHaveBeenCalledWith('order-encounter');
    expect(detail('Hallazgos')).toHaveTextContent('No fracture lines');
    expect(detail('Diagnóstico')).toHaveTextContent('Normal knee');
    expect(screen.queryByText('Diagnóstico previo')).not.toBeInTheDocument();
    expect(detail('Result date')).toHaveTextContent('2026');
    expect(Array.from(document.querySelectorAll('dt')).map(({ textContent }) => textContent)).toEqual([
      'Presumptive diagnosis',
      'Instructions',
      'Diagnóstico',
      'Hallazgos',
      'Result date',
    ]);
  });

  it('shows texts, numbers and coded answers, and nothing of the other orders of that encounter', () => {
    mockEncounter({
      obs: [
        observation('Respuesta', { uuid: 'yes', display: 'Se acepta' }),
        observation('Sesiones', 0),
        observation('Otro examen', 'Of another order', { order: { uuid: 'another-order' } }),
        observation('Signos', 'Without an order', { order: null }),
      ],
    });
    render(<GeneralOrderDetails order={order} />);

    expect(detail('Respuesta')).toHaveTextContent('Se acepta');
    expect(detail('Sesiones')).toHaveTextContent('0');
    expect(screen.queryByText('Of another order')).not.toBeInTheDocument();
    expect(screen.queryByText('Without an order')).not.toBeInTheDocument();
  });

  it('repeats what was asked, without the mark of the priority', () => {
    mockEncounter({ obs: [] });
    render(<GeneralOrderDetails order={{ ...order, fulfillerStatus: 'RECEIVED' } as Order} />);

    expect(detail('Presumptive diagnosis')).toHaveTextContent('Suspected fracture');
    expect(detail('Instructions')).toHaveTextContent(/^Both knees$/);
    expect(screen.getByText('There is no result yet.')).toBeInTheDocument();
  });

  it('says why the order was cancelled', () => {
    mockEncounter({ obs: [] });
    const cancelled = { ...order, fulfillerStatus: 'DECLINED', fulfillerComment: 'The patient left' } as Order;
    render(<GeneralOrderDetails order={cancelled} />);

    expect(detail('Reason for cancellation')).toHaveTextContent('The patient left');
    expect(screen.queryByText('There is no result yet.')).not.toBeInTheDocument();
  });

  it('does not say that there is no result when it could not be read', () => {
    mockEncounter({ error: new Error('private detail') });
    render(<GeneralOrderDetails order={order} />);

    expect(screen.getByText('The result could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText('There is no result yet.')).not.toBeInTheDocument();
    expect(screen.queryByText(/private detail/)).not.toBeInTheDocument();
  });

  it('waits for the result', () => {
    mockEncounter({ isLoading: true });
    const { container } = render(<GeneralOrderDetails order={order} />);

    expect(container.querySelector('.cds--skeleton__text')).toBeInTheDocument();
    expect(screen.queryByText('There is no result yet.')).not.toBeInTheDocument();
  });
});
