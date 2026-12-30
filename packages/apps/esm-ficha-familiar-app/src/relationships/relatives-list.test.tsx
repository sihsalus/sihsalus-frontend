import { showModal, showSnackbar, useLayoutType } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import { mother, patient, readRows, sister, startFamilyServer } from '../../test-utils/family-server';
import FamilyHistory from '../family-partner-history/family-history.component';
import { OtherRelationships } from '../other-relationships/other-relationships.component';

const relationships = [
  { uuid: 'of-sister', personA: sister, personB: patient, type: 'sibling' as const },
  { uuid: 'of-mother', personA: mother, personB: patient, type: 'mother' as const },
  {
    uuid: 'of-guardian',
    endDate: '2024-05-06T00:00:00',
    personA: { ...sister, display: 'Julia Mamani' },
    personB: patient,
    type: 'guardian' as const,
  },
];

describe('lists of relatives', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('shows the closest family first, with the day of birth of each one', async () => {
    startFamilyServer({ relationships });
    renderWithSwr(<FamilyHistory patientUuid="patient" />);

    expect(await screen.findByText('Maria Lopez')).toBeInTheDocument();
    const rows = readRows().map((cells) => cells.join('|'));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/^Maria Lopez\|MotherConsanguinity: 1°\|.*Born on .*1965.*\|Alive/);
    expect(rows[1]).toMatch(/^Rosa PazNo clinical record · Register as patient\|SiblingConsanguinity: 2°\|40 years/);
    expect(rows[1]).toContain('Date of birth not available');
  });

  it('shows everybody else apart, and until when they were related', async () => {
    startFamilyServer({ relationships });
    renderWithSwr(<OtherRelationships patientUuid="patient" />);

    expect(await screen.findByText('Julia Mamani')).toBeInTheDocument();
    const rows = readRows().map((cells) => cells.join('|'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/GuardianUntil .*2024/);
  });

  it('asks before removing a relationship, and says whose it is', async () => {
    const user = userEvent.setup();
    const { sent } = startFamilyServer({ relationships });
    renderWithSwr(<FamilyHistory patientUuid="patient" />);

    await user.click(await screen.findByRole('button', { name: 'Delete: Maria Lopez' }));
    expect(sent).toEqual([]);
    const [name, props] = vi.mocked(showModal).mock.lastCall;
    expect(name).toBe('ficha-familiar-removal-modal');
    expect(props.explanation).toContain('Maria Lopez will no longer appear as “Mother” of this patient.');

    await (props.onRemove as () => Promise<void>)();
    expect(sent).toEqual([{ request: 'DELETE relationship/of-mother' }]);
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', subtitle: 'Maria Lopez' }));
  });

  it('says when a patient has no registered relatives', async () => {
    startFamilyServer({ relationships: [] });
    renderWithSwr(<FamilyHistory patientUuid="patient" />);

    expect(await screen.findByText('This patient has no registered relatives.')).toBeInTheDocument();
  });
});
