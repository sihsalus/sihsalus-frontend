import { launchWorkspace2, showModal, showSnackbar } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, readRows, startBillingServer } from '../../../test-utils/billing-server';
import CashPointForm, { type CashPointFormProps } from './cash-point-form.workspace';
import CashPoints from './cash-points.component';

const renderForm = (workspaceProps: CashPointFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<CashPointForm {...props} />);
  return props;
};

const findField = (name: string) => screen.findByRole('textbox', { name });
const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('CashPoints', () => {
  it('shows where each cash point is, and opens it to be changed', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<CashPoints />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['Main cash pointBeside the entrance', 'Admission'],
        ['Night cash point', 'Emergency'],
      ]),
    );
    await user.click(screen.getByRole('button', { name: 'Night cash point' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('cash-point-form', { cashPointUuid: 'night' });
    await user.click(screen.getByRole('button', { name: 'Add cash point' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('cash-point-form', {});
  });
});

describe('CashPointForm', () => {
  it('adds a cash point, which must have a place', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({});

    await user.type(await findField('Name'), 'Pharmacy cash point');
    await save(user);
    expect(await screen.findByText('Required')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Location' }), 'Admission');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(desk.cashPoints.at(-1)).toEqual({
      uuid: 'new-1',
      description: '',
      name: 'Pharmacy cash point',
      place: 'admission',
    });
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Pharmacy cash point',
      title: 'Cash point saved',
    });
  });

  it('changes a cash point, but not to the name of another one', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ cashPointUuid: 'night' });

    const name = await findField('Name');
    expect(screen.getByRole('combobox', { name: 'Location' })).toHaveValue('emergency');
    await user.clear(name);
    await user.type(name, 'main CASH point');
    await save(user);
    expect(await screen.findByText('This name is already in use')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await user.clear(name);
    await user.type(name, 'Late cash point');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent[0].request).toBe('POST billing/cashPoint/night');
    expect(desk.cashPoints[1]).toMatchObject({ uuid: 'night', name: 'Late cash point', place: 'emergency' });
  });

  it('is removed with the reason that the server asks for', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ cashPointUuid: 'night' });

    await user.click(await screen.findByRole('button', { name: 'Remove cash point' }));
    expect(showModal).toHaveBeenCalledWith(
      'billing-removal-modal',
      expect.objectContaining({ asksReason: true, title: 'Remove Night cash point?' }),
    );
    const { onRemove } = vi.mocked(showModal).mock.lastCall[1] as unknown as RemovalModalProps;
    await act(async () => {
      await onRemove('No longer open & empty');
    });
    expect(sent).toEqual([{ request: 'DELETE billing/cashPoint/night' }]);
    expect(desk.cashPoints.map(({ uuid }) => uuid)).toEqual(['main']);
    expect(closeWorkspace).toHaveBeenCalled();
  });

  it('is not removed when it is the only one', async () => {
    startBillingServer({ cashPoints: [{ uuid: 'main', name: 'Main cash point', place: 'admission' }] });
    renderForm({ cashPointUuid: 'main' });

    expect(await screen.findByText(/cannot be removed because it is the only one/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove cash point' })).not.toBeInTheDocument();
  });
});
