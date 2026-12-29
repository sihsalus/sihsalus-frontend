import { openmrsFetch, showModal, showSnackbar, Workspace2 } from '@openmrs/esm-framework';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, startBedServer } from '../../test-utils/bed-server';
import BedTypeForm, { type BedTypeFormProps } from '../bed-type/bed-type-form.workspace';
import { type RemovalModalProps } from '../removal/removal.modal';
import BedForm, { type BedFormProps } from './bed-form.workspace';

const renderForm = (workspaceProps: BedFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<BedForm {...props} />);
  return props;
};

const findNumber = () => screen.findByRole('textbox', { name: 'Bed number' });
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('BedForm', () => {
  it('adds a bed after the last one of its ward, with its tags', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    const { closeWorkspace } = renderForm({});

    expect(await findNumber()).toHaveValue('');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ward' }), 'Men');
    expect(screen.getByRole('textbox', { name: 'Bed number' })).toHaveValue('M-11');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Bed type' }), 'Crib');
    await user.click(screen.getByText('Next to the window'));
    await user.click(screen.getByText('With oxígeno'));
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(sent[0]).toEqual({
      body: { bedNumber: 'M-11', bedType: 'Crib', column: 6, locationUuid: 'men', row: 1 },
      request: 'POST bed',
    });
    expect(hospital.beds.at(-1)).toMatchObject({ number: 'M-11', status: 'AVAILABLE', type: 'crib', ward: 'men' });
    expect(hospital.beds.at(-1).tags.map(({ tag }) => tag)).toEqual(['window', 'oxygen']);
    expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', subtitle: 'Men', title: 'Bed M-11 saved' });
  });

  it('keeps a number that somebody typed when another ward is chosen', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderForm({ wardUuid: 'men' });

    const number = await findNumber();
    await user.clear(number);
    await user.type(number, 'B-7');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ward' }), 'Women');
    expect(number).toHaveValue('B-7');
  });

  it('asks for what is missing next to its field', async () => {
    const user = userEvent.setup();
    const { sent } = startBedServer();
    renderForm({});

    await user.type(await findNumber(), '   ');
    await save(user);

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Bed number' })).toBeInvalid());
    expect(screen.getByRole('combobox', { name: 'Ward' })).toBeInvalid();
    expect(screen.getByRole('combobox', { name: 'Bed type' })).toBeInvalid();
    expect(sent).toEqual([]);
  });

  it('refuses a number that the ward already has, even if somebody has just added it', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    const { closeWorkspace } = renderForm({ wardUuid: 'men' });

    expect(await findNumber()).toHaveValue('M-11');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Bed type' }), 'Crib');
    hospital.beds.push({ ...hospital.beds[0], uuid: 'other', column: 6, number: 'm-11' });
    await save(user);

    expect(await screen.findByText('This ward already has a bed with this number')).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('keeps adding beds of the same kind, one after another', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ wardUuid: 'men' });

    await findNumber();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Bed type' }), 'Crib');
    await user.click(screen.getByText('Next to the window'));
    await user.click(screen.getByText('Keep adding beds'));
    await save(user);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Bed number' })).toHaveValue('M-12'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Bed number' })).toHaveFocus());
    await save(user);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Bed number' })).toHaveValue('M-13'));

    expect(hospital.beds.slice(-2)).toMatchObject([
      { column: 6, number: 'M-11', tags: [{ tag: 'window' }], type: 'crib', ward: 'men' },
      { column: 7, number: 'M-12', tags: [{ tag: 'window' }], type: 'crib', ward: 'men' },
    ]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('sends only what changes in a bed', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'm-01' });

    const number = await findNumber();
    expect(number).toHaveValue('M-01');
    expect(screen.getByRole('combobox', { name: 'Bed type' })).toHaveValue('standard');
    expect(screen.getByRole('checkbox', { name: 'With oxígeno' })).toBeChecked();
    await user.clear(number);
    await user.type(number, 'M-03');
    await user.click(screen.getByText('With oxígeno'));
    // Somebody else sends it to cleaning meanwhile.
    hospital.beds[0].status = 'CLEANING';
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent).toEqual([
      { body: { bedNumber: 'M-03', bedType: 'Standard bed' }, request: 'POST bed/m-01' },
      { request: 'DELETE bedTagMap/link' },
    ]);
    expect(hospital.beds[0]).toMatchObject({ number: 'M-03', status: 'CLEANING', tags: [], ward: 'men' });
  });

  it('moves a bed to a free position of another ward', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'm-10' });

    await findNumber();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ward' }), 'Women');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Available');
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds[2]).toMatchObject({ column: 2, row: 1, status: 'AVAILABLE', ward: 'women' });
  });

  it('leaves the ward and the status of a bed with a patient to Hospitalization', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'm-02' });

    const number = await findNumber();
    expect(screen.getByText('There is a patient in this bed')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Ward' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.getByText('An occupied bed cannot be removed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove bed' })).not.toBeInTheDocument();

    await user.clear(number);
    await user.type(number, 'M-04');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds[1]).toMatchObject({ number: 'M-04', patients: 1, status: 'OCCUPIED' });
  });

  it('does not free a bed that a patient has just taken', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'm-10' });

    await findNumber();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Available');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Bed type' }), 'Crib');
    Object.assign(hospital.beds[2], { patients: 1, status: 'OCCUPIED' });
    await save(user);

    expect(await screen.findByText('A patient was just assigned to this bed')).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument();

    // The rest of what was chosen is still there.
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds[2]).toMatchObject({ patients: 1, status: 'OCCUPIED', type: 'crib', ward: 'men' });
  });

  it('frees a bed that was marked as occupied and has nobody in it', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'w-01' });

    expect(await screen.findByText(/there is no patient in it/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Available');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds[3].status).toBe('AVAILABLE');
  });

  it('never offers to occupy a bed without a patient', async () => {
    startBedServer();
    renderForm({ bedUuid: 'm-01' });

    await findNumber();
    expect(screen.getByRole('option', { name: 'Isolation' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Occupied' })).not.toBeInTheDocument();
  });

  it('keeps what was typed when the server refuses it, and does not add the bed twice', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    const { closeWorkspace } = renderForm({ wardUuid: 'men' });

    await findNumber();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Bed type' }), 'Crib');
    await user.click(screen.getByText('Next to the window'));
    const answer = vi.mocked(openmrsFetch).getMockImplementation();
    vi.mocked(openmrsFetch).mockImplementation(async (url, options) => {
      if (url.includes('bedTagMap')) {
        throw new Error('Synthetic failure');
      }
      return answer(url, options);
    });
    await save(user);

    expect(await screen.findByText('The bed was saved, but not its tags')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Bed number' })).toHaveValue('M-11');
    expect(closeWorkspace).not.toHaveBeenCalled();

    vi.mocked(openmrsFetch).mockImplementation(answer);
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds).toHaveLength(5);
    expect(hospital.beds.at(-1)).toMatchObject({ number: 'M-11', tags: [{ tag: 'window' }] });
    expect(sent.map(({ request }) => request)).toEqual(['POST bed', 'POST bed/new-1', 'POST bedTagMap']);
  });

  it('adds the first type without leaving the form, and chooses it', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer({ beds: [], types: [] });
    const panel = getPanelProps();
    // The framework keeps a form open under the one that it opens.
    const Panels = () => {
      const [child, setChild] = useState<BedTypeFormProps | null>(null);
      const openChild = async (name: string, props: object) => {
        expect(name).toBe('bed-type-form-workspace');
        setChild(props as BedTypeFormProps);
        return true;
      };
      const closeChild = async () => {
        setChild(null);
        return true;
      };
      return (
        <>
          <BedForm {...panel} launchChildWorkspace={openChild} workspaceProps={{ wardUuid: 'babies' }} />
          {child ? <BedTypeForm {...panel} closeWorkspace={closeChild} workspaceProps={child} /> : null}
        </>
      );
    };
    renderWithSwr(<Panels />);

    await user.type(await findNumber(), 'N-01');
    await user.click(screen.getByRole('button', { name: 'Add bed type' }));
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Crib');
    await user.type(screen.getByRole('textbox', { name: 'Short name' }), 'Crib');
    await user.click(screen.getAllByRole('button', { name: 'Save' }).at(-1));

    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Bed type' })).toHaveDisplayValue('Crib'));
    expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(panel.closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds).toMatchObject([{ number: 'N-01', type: hospital.types[0].uuid, ward: 'babies' }]);
  });

  it('takes off a tag that no longer exists', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer({ tags: [] });
    const { closeWorkspace } = renderForm({ bedUuid: 'm-01' });

    await findNumber();
    await user.click(screen.getByText('Removed tag'));
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(hospital.beds[0].tags).toEqual([]);
  });

  it('removes a bed after asking', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'm-01' });

    await user.click(await screen.findByRole('button', { name: 'Remove bed' }));
    expect(showModal).toHaveBeenCalledWith(
      'bed-management-removal-modal',
      expect.objectContaining({ title: 'Remove bed M-01?' }),
    );
    expect(hospital.beds).toHaveLength(4);

    const { onRemove } = vi.mocked(showModal).mock.lastCall[1] as unknown as RemovalModalProps;
    await act(async () => {
      await onRemove();
    });
    expect(hospital.beds.map(({ uuid }) => uuid)).toEqual(['m-02', 'm-10', 'w-01']);
    expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true });
  });

  it('warns before losing what was typed', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderForm({ bedUuid: 'm-01' });
    const hasChanges = () => vi.mocked(Workspace2).mock.lastCall[0].hasUnsavedChanges;

    const number = await findNumber();
    expect(hasChanges()).toBe(false);
    await user.type(number, 'B');
    expect(hasChanges()).toBe(true);
  });

  it('says that somebody else removed the bed', async () => {
    const user = userEvent.setup();
    startBedServer();
    const { closeWorkspace } = renderForm({ bedUuid: 'removed' });

    expect(await screen.findByText('This is no longer here')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(closeWorkspace).toHaveBeenCalled();
  });
});
