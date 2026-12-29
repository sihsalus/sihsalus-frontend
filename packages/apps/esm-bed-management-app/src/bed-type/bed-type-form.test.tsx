import { showModal, showSnackbar } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, readRows, startBedServer } from '../../test-utils/bed-server';
import BedTypeAdministrationTable from './bed-type-administration-table.component';
import BedTypeForm, { type BedTypeFormProps } from './bed-type-form.workspace';

const renderForm = (workspaceProps: BedTypeFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<BedTypeForm {...props} />);
  return props;
};

const findField = (name: string) => screen.findByRole('textbox', { name });
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('BedTypeForm', () => {
  it('adds a type, and says how long its short name can be', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ onSave });

    await user.type(await findField('Name'), ' Stretcher with wheels ');
    expect(screen.getByText(/up to 10 letters/i)).toBeInTheDocument();
    expect(await findField('Short name')).toHaveAttribute('maxlength', '10');
    await user.type(await findField('Short name'), 'Stretcher');
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(hospital.types.at(-1)).toEqual({
      uuid: 'new-1',
      description: '',
      displayName: 'Stretcher',
      name: 'Stretcher with wheels',
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'new-1' }));
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Stretcher with wheels',
      title: 'Bed type saved',
    });
  });

  it('changes a type and can empty its description', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ typeUuid: 'electric' });

    expect(await findField('Name')).toHaveValue('Electric bed');
    await user.clear(await findField('Description (optional)'));
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.types[1]).toEqual({
      uuid: 'electric',
      description: '',
      displayName: 'Electric',
      name: 'Electric bed',
    });
  });

  it('refuses the name of another type, because a bed takes its type by the name', async () => {
    const user = userEvent.setup();
    const { sent } = startBedServer();
    const { closeWorkspace } = renderForm({ typeUuid: 'crib' });

    const name = await findField('Name');
    await user.clear(name);
    await user.type(name, 'standard BED');
    await save(user);

    expect(await screen.findByText('This name is already in use')).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('asks for both names', async () => {
    const user = userEvent.setup();
    const { sent } = startBedServer();
    renderForm({});

    await user.type(await findField('Name'), '  ');
    await save(user);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toBeInvalid());
    expect(screen.getByRole('textbox', { name: 'Short name' })).toBeInvalid();
    expect(sent).toEqual([]);
  });

  it('removes only a type that no bed uses', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ typeUuid: 'crib' });

    await user.click(await screen.findByRole('button', { name: 'Remove type' }));
    const { onRemove } = vi.mocked(showModal).mock.lastCall[1] as unknown as RemovalModalProps;
    await act(async () => {
      await onRemove('');
    });
    expect(hospital.types.map(({ uuid }) => uuid)).toEqual(['standard', 'electric']);
    expect(closeWorkspace).toHaveBeenCalled();
  });

  it('says how many beds keep a type from being removed', async () => {
    startBedServer();
    renderForm({ typeUuid: 'standard' });

    expect(await screen.findByText('It cannot be removed while 3 beds use it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove type' })).not.toBeInTheDocument();
  });
});

describe('BedTypeAdministrationTable', () => {
  it('shows each type with the number of its beds', async () => {
    startBedServer();
    renderWithSwr(<BedTypeAdministrationTable />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['Crib', '0', 'Crib'],
        ['Electric bedWith a remote control', '1', 'Electric'],
        ['Standard bed', '3', 'Standard'],
      ]),
    );
  });
});
