import { UserHasAccess, useLayoutType } from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import {
  attributeTypes,
  getPanelProps,
  mother,
  patient,
  readRows,
  sister,
  startFamilyServer,
  typeUuids,
} from '../../test-utils/family-server';
import ContactList from './contact-list.component';
import { BOOLEAN_NO, BOOLEAN_YES, IPV_OUTCOME_POSITIVE } from './contact-list.resource';
import ContactListForm from './contact-list.workspace';

const allTypes = Object.values(attributeTypes);

const renderForm = async (user: UserEvent) => {
  const props = getPanelProps();
  renderWithSwr(<ContactListForm {...props} />);
  await user.selectOptions(await screen.findByRole('combobox', { name: 'Relationship with the patient' }), 'Partner');
  return props;
};

const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save' }));
const agree = (user: UserEvent) => user.click(screen.getByRole('checkbox', { name: /^The person agrees/ }));

const writeSomebodyNew = async (user: UserEvent) => {
  await user.click(screen.getByRole('radio', { name: 'Somebody new' }));
  await user.type(screen.getByRole('textbox', { name: 'First name' }), 'Ana');
  await user.type(screen.getByRole('textbox', { name: 'First surname' }), 'Rojas');
  await user.click(screen.getByRole('radio', { name: 'Female' }));
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1990-03-05' } });
};

describe('form of a sexual contact', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('does not ask, nor send, what the server cannot keep', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    const { closeWorkspace } = await renderForm(user);

    await agree(user);
    await writeSomebodyNew(user);
    expect(screen.queryByRole('combobox', { name: 'HIV status (optional)' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Partner violence' })).not.toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent.map(({ request }) => request)).toEqual(['POST person', 'POST relationship']);
    expect(sent[0].body.attributes).toEqual([{ attributeType: attributeTypes.dataConsent, value: BOOLEAN_YES }]);
    expect(sent[1].body).toEqual({
      personA: 'new-person',
      personB: 'patient',
      relationshipType: typeUuids.partner,
    });
  });

  it('keeps everything about a contact when the server can, and only the outcome of the violence questions', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer({ attributeTypes: allTypes });
    const { closeWorkspace } = await renderForm(user);

    await agree(user);
    await writeSomebodyNew(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Lives with the patient? (optional)' }), 'No');
    const questions = screen.getAllByRole('radio', { name: 'Yes' });
    await user.click(questions.at(-1));
    expect(await screen.findByText('The answers point to partner violence')).toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent[0].body.attributes).toEqual([
      { attributeType: attributeTypes.contactCreated, value: BOOLEAN_YES },
      { attributeType: attributeTypes.livingWithContact, value: BOOLEAN_NO },
      { attributeType: attributeTypes.contactipvOutcome, value: IPV_OUTCOME_POSITIVE },
      { attributeType: attributeTypes.dataConsent, value: BOOLEAN_YES },
    ]);
  });

  it('registers nobody without their consent', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer();
    await renderForm(user);

    await writeSomebodyNew(user);
    await save(user);
    expect(await screen.findByText('Without this consent the contact cannot be registered')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });
});

describe('list of sexual contacts', () => {
  const attribute = (uuid: string, display: string, value: unknown = display) => ({
    uuid: `${uuid}-value`,
    attributeType: { uuid },
    display,
    value,
  });
  const contacts = [
    {
      uuid: 'of-partner',
      personA: {
        ...mother,
        attributes: [
          attribute(attributeTypes.dataConsent, 'Yes', { uuid: BOOLEAN_YES, display: 'Yes' }),
          attribute(attributeTypes.telephone, '987654321'),
          attribute(attributeTypes.contactipvOutcome, 'Positive'),
        ],
        display: 'Julia Mamani',
      },
      personB: patient,
      startDate: '2020-02-10T00:00:00',
      type: 'partner' as const,
    },
    { uuid: 'of-other', personA: patient, personB: sister, type: 'other' as const },
    {
      uuid: 'of-guardian',
      personA: { ...sister, display: 'Somebody else' },
      personB: patient,
      type: 'guardian' as const,
    },
  ];

  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('says who agreed to the use of their data', async () => {
    startFamilyServer({ relationships: contacts });
    renderWithSwr(<ContactList patientUuid="patient" />);

    expect(await screen.findByText('Julia Mamani')).toBeInTheDocument();
    const rows = readRows().map((cells) => cells.join('|'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('PartnerSince');
    expect(rows[0]).toContain('61 yearsFemale|Authorized');
    expect(rows[1]).toContain('Rosa Paz');
    expect(rows[1]).toContain('Not recorded');
  });

  it('keeps private data out of sight, and does not ask the server for them, until somebody needs them', async () => {
    const user = userEvent.setup();
    // A screening that has no result yet.
    startFamilyServer({ relationships: contacts, screenings: [{ uuid: 'screening', obs: [] }] });
    renderWithSwr(<ContactList patientUuid="patient" />);

    await user.click(await screen.findByRole('button', { name: 'Details of Julia Mamani' }));
    expect(screen.getByText('987654321')).toBeInTheDocument();
    expect(screen.queryByText('Positive')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show: Partner violence' }));
    expect(screen.getByText('Positive')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide: Partner violence' }));
    expect(screen.queryByText('Positive')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show: HIV status' }));
    expect(await screen.findByText('Unknown')).toBeInTheDocument();
  });

  it('does not offer changes to who cannot make them', async () => {
    vi.mocked(UserHasAccess).mockImplementation(() => null);
    startFamilyServer({ relationships: contacts });
    renderWithSwr(<ContactList patientUuid="patient" />);

    expect(await screen.findByText('Julia Mamani')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add contact' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit: Julia Mamani' })).not.toBeInTheDocument();
    vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
  });
});
