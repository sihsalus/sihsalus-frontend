import { showModal, UserHasAccess } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type RecordPermission } from '../core/api/types/RecordPermission';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationType } from '../core/api/types/stockOperation/StockOperationType';
import StockOperationActions from './stock-operation-actions.component';

const mockUserHasAccess = vi.mocked(UserHasAccess);

vi.mock('./stock-operations-modal/stock-operations-issue-stock-button.component', () => ({
  default: () => <button type="button">Issue stock</button>,
}));
vi.mock('./stock-operations-modal/stock-operations-print-button.component', () => ({
  default: () => <button type="button">Print</button>,
}));

const renderActions = (permission: Partial<RecordPermission>, operationType = 'adjustment') => {
  const stockOperation = { operationType, permission, uuid: 'operation' } as StockOperationDTO;
  render(
    <StockOperationActions
      stockOperation={stockOperation}
      stockOperationType={{ operationType } as StockOperationType}
    />,
  );
  return stockOperation;
};

const buttonNames = () => screen.queryAllByRole('button').map(({ textContent }) => textContent);

describe('StockOperationActions', () => {
  beforeEach(() => {
    mockUserHasAccess.mockReset();
  });

  it('offers what the server allows in each moment of the operation', () => {
    renderActions({ canApprove: true, canEdit: false });
    expect(buttonNames()).toEqual(['Cancel', 'Reject', 'Return', 'Approve']);
  });

  it('dispatches instead of approving what somebody else has to receive', () => {
    renderActions({ canApprove: true, canEdit: false }, 'stockissue');
    expect(buttonNames()).toEqual(['Cancel', 'Reject', 'Return', 'Dispatch', 'Print']);
  });

  it('receives or returns what was dispatched', () => {
    renderActions({ canEdit: false, canReceiveItems: true }, 'stockissue');
    expect(buttonNames()).toEqual(['Return', 'Complete dispatch', 'Print']);
  });

  it('only cancels what is still being written', () => {
    renderActions({ canApprove: true, canEdit: true });
    expect(buttonNames()).toEqual(['Cancel']);
  });

  it('issues the stock of an approved requisition', () => {
    renderActions({ isRequisitionAndCanIssueStock: true }, 'requisition');
    expect(buttonNames()).toEqual(['Issue stock', 'Print']);
  });

  it('only prints for whoever cannot change operations', () => {
    mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
    renderActions({ canApprove: true, canEdit: false }, 'stockissue');
    expect(buttonNames()).toEqual(['Print']);
  });

  it('asks for confirmation of the chosen action', async () => {
    const user = userEvent.setup();
    const stockOperation = renderActions({ canEdit: false, canReceiveItems: true }, 'stockissue');

    await user.click(screen.getByRole('button', { name: 'Complete dispatch' }));

    expect(showModal).toHaveBeenCalledWith('stock-operations-modal', {
      action: 'COMPLETE',
      closeModal: expect.any(Function),
      operation: stockOperation,
    });
  });
});
