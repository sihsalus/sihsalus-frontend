import { useLayoutType } from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import {
  getPanelProps,
  mother,
  patient,
  sister,
  startFamilyServer,
  typeUuids,
} from '../../../test-utils/family-server';
import RelationshipUpdateForm from './relationships-update-form.workspace';

const renderForm = (relationShipUuid: string) => {
  const props = { ...getPanelProps(), workspaceProps: { patientUuid: patient.uuid, relationShipUuid } };
  renderWithSwr(<RelationshipUpdateForm {...props} />);
  return props;
};

const findRelationship = () => screen.findByRole('combobox', { name: 'Relationship with the patient' });

describe('RelationshipUpdateForm', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('says what the relative is to the patient, and not the other way round', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer({
      relationships: [
        { uuid: 'of-mother', endDate: '2024-05-06T00:00:00', personA: mother, personB: patient, type: 'mother' },
      ],
    });
    const { closeWorkspace } = renderForm('of-mother');

    expect(await screen.findByRole('heading', { name: 'Maria Lopez' })).toBeInTheDocument();
    expect(await findRelationship()).toHaveDisplayValue('Mother');
    expect(screen.queryByRole('option', { name: /^Child/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Until (optional)')).toHaveValue('06/05/2024');

    await user.selectOptions(await findRelationship(), 'Guardian');
    fireEvent.change(screen.getByLabelText('Until (optional)'), { target: { value: '2025-07-08' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(sent).toEqual([
      {
        body: {
          endDate: new Date(2025, 6, 8).toISOString(),
          relationshipType: typeUuids.guardian,
          startDate: null,
        },
        request: 'POST relationship/of-mother',
      },
    ]);
  });

  it('offers only what the relative can be on their side of the relationship', async () => {
    startFamilyServer({
      relationships: [{ uuid: 'of-child', personA: patient, personB: sister, type: 'father' }],
    });
    renderForm('of-child');

    expect(await findRelationship()).toHaveDisplayValue('Child (this patient is Father)');
    expect(
      within(await findRelationship())
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual([
      'Child (this patient is Father)',
      'Child (this patient is Mother)',
      'Other',
      'Partner',
      'Sibling',
      'Ward',
    ]);
  });

  it('keeps what was chosen when the server refuses it', async () => {
    const user = userEvent.setup();
    const { refused } = startFamilyServer();
    const { closeWorkspace } = renderForm('of-mother');

    await user.selectOptions(await findRelationship(), 'Sibling');
    refused.add('POST relationship/of-mother');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The relationship could not be saved')).toBeInTheDocument();
    expect(await findRelationship()).toHaveDisplayValue('Sibling');
    expect(closeWorkspace).not.toHaveBeenCalled();
  });
});
