import { showSnackbar, useLayoutType, Workspace2 } from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import { getPanelProps, startFamilyServer, typeUuids } from '../../../test-utils/family-server';
import { FamilyRelationshipForm, OtherRelationshipForm } from './relationship-form.workspace';

const renderForm = (Form: typeof FamilyRelationshipForm = FamilyRelationshipForm) => {
  const props = getPanelProps();
  renderWithSwr(<Form {...props} />);
  return props;
};

const getField = (name: string) => screen.getByRole('textbox', { name });
const findRelationship = () => screen.findByRole('combobox', { name: 'Relationship with the patient' });
const choose = async (user: UserEvent, name: string) => user.selectOptions(await findRelationship(), name);
const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save' }));

const writeSomebodyNew = async (user: UserEvent) => {
  await user.click(screen.getByRole('radio', { name: 'Somebody new' }));
  await user.type(getField('First name'), ' Ana ');
  await user.type(getField('First surname'), 'Pérez-Rojas');
  await user.click(screen.getByRole('radio', { name: 'Female' }));
};

const findPerson = async (user: UserEvent, typed: string, name: string) => {
  const search = screen.getByRole('combobox', { name: 'Person' });
  await user.clear(search);
  await user.type(search, typed);
  await user.click(await screen.findByText(name));
};

describe('forms that add a relationship', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  afterEach(() => vi.useRealTimers());

  it('registers somebody new, who may have only one surname, on the side of the relationship where they are', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = renderForm();

    await choose(user, 'Mother');
    await writeSomebodyNew(user);
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1990-03-05' } });
    expect(screen.getByLabelText('Date of birth')).toHaveValue('05/03/1990');
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(sent).toEqual([
      {
        body: {
          attributes: [],
          birthdate: '1990-03-05',
          birthdateEstimated: false,
          dead: false,
          gender: 'F',
          names: [{ familyName: 'Pérez-Rojas', givenName: 'Ana', preferred: true }],
        },
        request: 'POST person',
      },
      {
        body: { personA: 'new-person', personB: 'patient', relationshipType: typeUuids.mother },
        request: 'POST relationship',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
  });

  it('tells apart the relationships that have the same name', async () => {
    startFamilyServer();
    renderForm();

    const names = within(await findRelationship())
      .getAllByRole('option')
      .map(({ textContent }) => textContent);
    expect(names).toEqual([
      'Select an option',
      'Child (this patient is Father)',
      'Child (this patient is Mother)',
      'Father',
      'Mother',
      'Partner',
      'Sibling',
    ]);
  });

  it('works out the date of birth of a small child from the age', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T15:00:00Z'), toFake: ['Date'] });
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = renderForm();

    await choose(user, 'Child (this patient is Father)');
    await writeSomebodyNew(user);
    await user.click(screen.getByRole('radio', { name: 'No, only the approximate age' }));
    await user.type(getField('Years'), '2');
    await user.type(getField('Months'), '3');
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent[0].body).toMatchObject({ birthdate: '2024-09-29', birthdateEstimated: true });
    expect(sent[1].body).toMatchObject({ personA: 'patient', personB: 'new-person' });
  });

  it('says what is missing or wrong next to each field, and saves nothing', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = renderForm();

    await findRelationship();
    await user.click(screen.getByRole('radio', { name: 'Somebody new' }));
    await user.click(screen.getByRole('radio', { name: 'No, only the approximate age' }));
    await user.type(getField('Months'), '15');
    await save(user);

    expect(await screen.findByText('From 0 to 11')).toBeInTheDocument();
    // The relationship, the first name, the first surname and the sex.
    expect(screen.getAllByText('Required')).toHaveLength(4);
    const relationship = await findRelationship();
    await waitFor(() => expect(relationship).toHaveFocus());
    await user.type(getField('Years'), '130');
    expect(await screen.findByText('From 0 to 120')).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('refuses a date of birth in the future', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    renderForm();

    await choose(user, 'Sibling');
    await writeSomebodyNew(user);
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '2999-01-01' } });
    await save(user);

    expect(await screen.findByText('It cannot be a date in the future')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('does not register the same person twice when only the relationship fails', async () => {
    const user = userEvent.setup();
    const { refused, sent } = startFamilyServer();
    const { closeWorkspace } = renderForm();

    await choose(user, 'Sibling');
    await writeSomebodyNew(user);
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1990-03-05' } });
    refused.add('POST relationship');
    await save(user);

    expect(await screen.findByText('The person was registered, but not the relationship')).toBeInTheDocument();
    expect(screen.getByText('The person is already registered')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'First name' })).not.toBeInTheDocument();
    expect(closeWorkspace).not.toHaveBeenCalled();

    refused.clear();
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent.map(({ request }) => request)).toEqual(['POST person', 'POST relationship', 'POST relationship']);
    expect(sent[2].body).toMatchObject({ personA: 'new-person', personB: 'patient' });
  });

  it('keeps what was written when the person cannot be registered', async () => {
    const user = userEvent.setup();
    const { refused } = startFamilyServer();
    renderForm();

    await choose(user, 'Sibling');
    await writeSomebodyNew(user);
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1990-03-05' } });
    refused.add('POST person');
    await save(user);

    expect(await screen.findByText('The relationship could not be saved')).toBeInTheDocument();
    expect(getField('First surname')).toHaveValue('Pérez-Rojas');
  });

  it('finds somebody who is registered, and does not repeat a relationship that they already have', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = renderForm();

    await choose(user, 'Mother');
    await findPerson(user, 'maria', 'Maria Lopez');
    await save(user);
    expect(await screen.findByText('This person is already registered with this relationship')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await findPerson(user, 'rosa', 'Rosa Paz');
    await waitFor(() =>
      expect(screen.queryByText('This person is already registered with this relationship')).not.toBeInTheDocument(),
    );
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        body: { personA: 'sister', personB: 'patient', relationshipType: typeUuids.mother },
        request: 'POST relationship',
      },
    ]);
  });

  it('says that nobody was found, and that a search failed', async () => {
    const user = userEvent.setup();
    const { refused } = startFamilyServer();
    renderForm();

    await findRelationship();
    await user.type(screen.getByRole('combobox', { name: 'Person' }), 'nobody');
    expect(await screen.findByText(/^Nobody was found/)).toBeInTheDocument();

    refused.add('GET person');
    await user.type(screen.getByRole('combobox', { name: 'Person' }), ' else');
    expect(await screen.findByText('The search could not be done. Try again.')).toBeInTheDocument();
  });

  it('adds other relationships with their dates, which must be in order', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = renderForm(OtherRelationshipForm);

    await choose(user, 'Guardian');
    expect(screen.queryByRole('option', { name: 'Mother' })).not.toBeInTheDocument();
    await findPerson(user, 'rosa', 'Rosa Paz');
    fireEvent.change(screen.getByLabelText('Since (optional)'), { target: { value: '2020-02-10' } });
    fireEvent.change(screen.getByLabelText('Until (optional)'), { target: { value: '2019-02-10' } });
    await save(user);
    expect(await screen.findByText('It cannot be before the date when it started')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Until (optional)'), { target: { value: '2021-02-10' } });
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        body: {
          endDate: new Date(2021, 1, 10).toISOString(),
          personA: 'sister',
          personB: 'patient',
          relationshipType: typeUuids.guardian,
          startDate: new Date(2020, 1, 10).toISOString(),
        },
        request: 'POST relationship',
      },
    ]);
  });

  it('asks before losing what was written', async () => {
    const user = userEvent.setup();
    startFamilyServer();
    renderForm();

    await choose(user, 'Sibling');
    await waitFor(() =>
      expect(vi.mocked(Workspace2).mock.lastCall[0]).toMatchObject({ hasUnsavedChanges: true, title: 'Add relative' }),
    );
  });
});
