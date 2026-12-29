import { showSnackbar, Workspace2 } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { hoursAgo } from '../../../test-utils/hospital';
import { getPanel, openPatient, press, renderWard, waitForPanelToClose, write } from '../../../test-utils/render-ward';
import { startWardServer } from '../../../test-utils/ward-server';

const menuName = /^More options for the note of /;

/** The notes of Juan: two of the ward, the last one already changed, and one of the consultation where it all began. */
function startServerWithNotes() {
  const server = startWardServer();
  server.findPerson('juan').notes = [
    { at: hoursAgo(55), author: 'Carmen Flores', text: 'Arrived with fever', type: 'visit-note-type', uuid: 'first' },
    { at: hoursAgo(30), author: 'Rita Luz', text: 'No fever', uuid: 'second' },
    {
      at: hoursAgo(4),
      author: 'Ana Sol',
      text: 'Slept well',
      uuid: 'third',
      versions: [{ at: hoursAgo(5), author: 'Rita Luz', text: 'Did not sleep' }],
    },
  ];
  return server;
}

const findNote = async (text: string) => (await getPanel().findByText(text)).closest('li');

/** Opens the menu of a note, which hides its options until it has a size. Nothing has one in these tests. */
async function openMenu(note: HTMLElement) {
  const layout = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 40));
  await userEvent.click(within(note).getByRole('button', { name: menuName }));
  layout.mockRestore();
}

async function chooseFor(note: HTMLElement, option: string) {
  await openMenu(note);
  await userEvent.click(await screen.findByRole('menuitem', { name: option }));
}

const rewrite = async (text: string) => {
  const field = await getPanel().findByRole('textbox', { name: 'Edit note' });
  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.click(within(field.closest('form')).getByRole('button', { name: 'Save note' }));
};

const asksBeforeClosing = () => vi.mocked(Workspace2).mock.lastCall[0].hasUnsavedChanges;

describe('Writing a note about a patient', () => {
  it('records it on the ward where they are now, although their visit began somewhere else', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Luis Soto', 'Patient Note');

    expect(await getPanel().findByText('There are no notes in this visit yet')).toBeInTheDocument();
    await write('Note', 'Stable & afebrile');
    await press('Save note');
    await waitForPanelToClose();

    expect(sent).toEqual([
      {
        body: expect.objectContaining({
          encounterType: 'note-type',
          location: 'medicine',
          obs: [{ concept: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', value: 'Stable & afebrile' }],
          patient: 'luis',
          visit: 'visit-luis',
        }),
        request: 'POST encounter',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({ kind: 'success', title: 'Patient note saved' });

    // There may be more to do for the same patient.
    await userEvent.click(screen.getByRole('button', { name: 'Patient Note' }));
    expect(await findNote('Stable & afebrile')).toHaveTextContent('Test User');
  });

  it('needs something written', async () => {
    const { sent } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');

    await write('Note', '   ');
    await press('Save note');

    expect(await getPanel().findByText('Clinical note is required')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('keeps what was written when it could not be saved', async () => {
    const { refused } = startWardServer();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');
    await write('Note', 'Stable');

    refused.add('encounter');
    await press('Save note');

    expect(await getPanel().findByText('Error saving patient note')).toBeInTheDocument();
    expect(getPanel().getByRole('textbox', { name: 'Note' })).toHaveValue('Stable');
    expect(asksBeforeClosing()).toBe(true);
  });

  it('is not possible without an active visit', async () => {
    startWardServer().findPerson('marta').bed = 10;
    renderWard();
    await openPatient('Marta Paz', 'Patient Note');

    expect(await getPanel().findByText('Patient has no active visit')).toBeInTheDocument();
    expect(getPanel().queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('The notes of the visit of a patient', () => {
  it('go from the last one to the first, and only those of the ward can be changed', async () => {
    startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');

    await findNote('Slept well');
    const [last, second, first] = getPanel().getAllByRole('listitem');
    expect(last).toHaveTextContent('Slept well');
    // Who wrote it and who changed it.
    expect(last).toHaveTextContent('Rita Luz');
    expect(last).toHaveTextContent('Edited by Ana Sol');
    expect(second).toHaveTextContent('No fever');
    expect(second).not.toHaveTextContent('Edited by');
    expect(within(second).getByRole('button', { name: menuName })).toBeInTheDocument();
    expect(first).toHaveTextContent('Arrived with fever');
    expect(within(first).queryByRole('button')).not.toBeInTheDocument();
  });

  it('can be corrected one at a time', async () => {
    const { sent } = startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');
    expect(asksBeforeClosing()).toBe(false);

    await chooseFor(await findNote('No fever'), 'Edit');

    expect(getPanel().getByRole('textbox', { name: 'Edit note' })).toHaveValue('No fever');
    expect(asksBeforeClosing()).toBe(true);
    await openMenu(await findNote('Slept well'));
    expect(screen.getAllByRole('menuitem').map(({ textContent }) => textContent)).toEqual(['View edit history']);

    await rewrite('Fever at night');

    const corrected = await findNote('Fever at night');
    expect(corrected).toHaveTextContent('Rita Luz');
    expect(corrected).toHaveTextContent('Edited by Test User');
    expect(sent).toEqual([{ body: { value: 'Fever at night' }, request: 'POST obs/second-obs' }]);
    await waitFor(() => expect(asksBeforeClosing()).toBe(false));
  });

  it('stay as they were when nothing was corrected', async () => {
    const { sent } = startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');
    await chooseFor(await findNote('No fever'), 'Edit');

    await rewrite('No fever ');
    await waitFor(() => expect(getPanel().queryByRole('textbox', { name: 'Edit note' })).not.toBeInTheDocument());
    expect(await findNote('No fever')).not.toHaveTextContent('Edited by');
    expect(sent).toEqual([]);
  });

  it('cannot be left blank, and keep what was corrected when it could not be saved', async () => {
    const { refused, sent } = startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');
    await chooseFor(await findNote('No fever'), 'Edit');

    await rewrite('   ');
    expect(await getPanel().findByText('Clinical note is required')).toBeInTheDocument();
    expect(sent).toEqual([]);

    refused.add('obs');
    await rewrite('Fever at night');
    expect(await getPanel().findByText('Error saving patient note')).toBeInTheDocument();
    expect(getPanel().getByRole('textbox', { name: 'Edit note' })).toHaveValue('Fever at night');
  });

  it('keep what they said before', async () => {
    startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');

    await chooseFor(await findNote('Slept well'), 'View edit history');

    const history = within(await screen.findByRole('dialog'));
    expect(history.getByRole('heading', { name: 'Note edit history' })).toBeInTheDocument();
    const [present, former] = history.getAllByRole('listitem');
    expect(present).toHaveTextContent('Slept well');
    expect(present).toHaveTextContent('Ana Sol');
    expect(former).toHaveTextContent('Did not sleep');
    expect(former).toHaveTextContent('Rita Luz');
  });

  it('are deleted only after asking', async () => {
    const { refused, sent } = startServerWithNotes();
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');

    await chooseFor(await findNote('No fever'), 'Delete');
    const question = within(await screen.findByRole('dialog'));
    expect(question.getByRole('heading', { name: 'Delete this note?' })).toBeInTheDocument();
    expect(sent).toEqual([]);

    refused.add('encounter');
    await userEvent.click(question.getByRole('button', { name: 'Delete' }));
    expect(await question.findByText('Error deleting note')).toBeInTheDocument();
    expect(await findNote('No fever')).toBeInTheDocument();

    refused.clear();
    await userEvent.click(question.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent.map(({ request }) => request)).toEqual(['DELETE encounter/second', 'DELETE encounter/second']);
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({ kind: 'success', title: 'Note deleted successfully' });
    await waitFor(() => expect(getPanel().queryByText('No fever')).not.toBeInTheDocument());
  });

  it('are not taken for none when they cannot be read', async () => {
    startServerWithNotes().broken.add('notes');
    renderWard();
    await openPatient('Juan Vega', 'Patient Note');

    expect(await getPanel().findByText("Patient notes didn't load")).toBeInTheDocument();
    expect(getPanel().queryByText('There are no notes in this visit yet')).not.toBeInTheDocument();
  });
});
