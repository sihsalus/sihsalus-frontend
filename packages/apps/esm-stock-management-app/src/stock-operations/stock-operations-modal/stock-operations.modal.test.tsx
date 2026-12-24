import { type FetchResponse, openmrsFetch, showSnackbar } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { type OperationAction } from '../stock-operation.utils';
import StockOperationsModal from './stock-operations.modal';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const closeModal = vi.fn();

const operation = {
  uuid: 'receipt',
  destinationName: 'Main Store',
  operationNumber: 'MAI-RE-0001',
  operationTypeName: 'Receipt',
  sourceName: 'DIRIS',
} as StockOperationDTO;

const renderModal = (action: OperationAction) =>
  render(<StockOperationsModal action={action} closeModal={closeModal} operation={operation} />);

const sentAction = () => mockOpenmrsFetch.mock.lastCall[1].body;

describe('StockOperationsModal', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockResolvedValue({ data: {} } as FetchResponse);
  });

  it('says what will be done with which operation and does it', async () => {
    const user = userEvent.setup();
    renderModal('APPROVE');

    expect(screen.getByRole('heading', { name: 'Approve operation MAI-RE-0001' })).toBeInTheDocument();
    expect(screen.getByText('Receipt: DIRIS → Main Store')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    expect(sentAction()).toEqual({ name: 'APPROVE', reason: '', uuid: 'receipt' });
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', subtitle: 'MAI-RE-0001: COMPLETED' }),
    );
    expect(closeModal).toHaveBeenCalledOnce();
  });

  it.each(['CANCEL', 'REJECT', 'RETURN'] as const)('needs a reason to %s', async (action) => {
    const user = userEvent.setup();
    renderModal(action);
    const reason = screen.getByRole('textbox', { name: /reason/i });
    const submit = screen.getByRole('button', { name: new RegExp(`^${action}$`, 'i') });

    await user.type(reason, '   ');
    await user.click(submit);
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(reason).toHaveFocus();
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();

    await user.type(reason, 'Falta la guía de remisión ');
    await user.click(submit);
    expect(sentAction()).toEqual({ name: action, reason: 'Falta la guía de remisión', uuid: 'receipt' });
  });

  it('keeps the reason at hand when the server refuses the change', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockRejectedValue({
      responseBody: {
        error: { message: '[Cancelling a stock operation is only valid for new, returned and submitted operations]' },
      },
    });
    renderModal('RETURN');

    await user.type(screen.getByRole('textbox', { name: /reason/i }), 'Cantidad equivocada');
    await user.click(screen.getByRole('button', { name: 'Return' }));

    expect(await screen.findByText(/Somebody else changed this operation/)).toBeInTheDocument();
    expect(closeModal).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /reason/i })).toHaveValue('Cantidad equivocada');
    expect(screen.getByRole('button', { name: 'Return' })).toBeEnabled();
  });
});
