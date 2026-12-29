import { showModal } from '@openmrs/esm-framework';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, readRows, startBedServer } from '../../test-utils/bed-server';
import { type RemovalModalProps } from '../removal/removal.modal';
import BedTagAdministrationTable from './bed-tag-administration-table.component';
import BedTagForm, { type BedTagFormProps } from './bed-tag-form.workspace';

const renderForm = (workspaceProps: BedTagFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<BedTagForm {...props} />);
  return props;
};

const findName = () => screen.findByRole('textbox', { name: 'Name' });
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('BedTagForm', () => {
  it('adds a tag', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({});

    await user.type(await findName(), ' Near the nurses ');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(hospital.tags.at(-1)).toEqual({ uuid: 'new-1', name: 'Near the nurses' });
  });

  it('refuses the name of another tag, however it is written', async () => {
    const user = userEvent.setup();
    const { sent } = startBedServer();
    renderForm({ tagUuid: 'window' });

    const name = await findName();
    await user.clear(name);
    await user.type(name, 'with OXIGENO');
    await save(user);
    expect(await screen.findByText('This name is already in use')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    const { closeWorkspace } = renderForm({ tagUuid: 'window' });

    const name = await findName();
    await user.type(name, ' of the garden');
    // The answer of the server no longer has the list of tags.
    Object.assign(hospital, { tags: undefined });
    await save(user);
    expect(await screen.findByText('The tag could not be saved')).toBeInTheDocument();
    expect(name).toHaveValue('Next to the window of the garden');
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('takes a tag off its beds before removing it', async () => {
    const user = userEvent.setup();
    const { hospital, sent } = startBedServer();
    renderForm({ tagUuid: 'oxygen' });

    await user.click(await screen.findByRole('button', { name: 'Remove tag' }));
    const { explanation, onRemove } = vi.mocked(showModal).mock.lastCall[1] as unknown as RemovalModalProps;
    expect(explanation).toBe('1 beds will lose it.');
    // Another bed got it while the window was open.
    hospital.beds[2].tags.push({ uuid: 'late-link', tag: 'oxygen' });
    await act(async () => {
      await onRemove();
    });
    expect(sent.map(({ request }) => request)).toEqual([
      'DELETE bedTagMap/link',
      'DELETE bedTagMap/late-link',
      'DELETE bedTag/oxygen',
    ]);
    expect(hospital.beds.flatMap(({ tags }) => tags)).toEqual([]);
  });
});

describe('BedTagAdministrationTable', () => {
  it('shows each tag with the number of its beds', async () => {
    startBedServer();
    renderWithSwr(<BedTagAdministrationTable />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['Next to the window', '0'],
        ['With oxígeno', '1'],
      ]),
    );
  });
});
