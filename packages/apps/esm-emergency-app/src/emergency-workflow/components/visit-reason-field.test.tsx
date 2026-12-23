import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { type Config, configSchema } from '../../config-schema';
import type { TriageProblem } from '../triage-problems';
import VisitReasonField from './visit-reason-field.component';

const problems: Array<TriageProblem> = [
  { name: 'Hemorragia digestiva aguda alta o baja', priority: 'I' },
  { name: 'Hemorragia ocular', priority: 'II' },
  { name: 'Odontalgia', priority: 'III' },
];

function ControlledField() {
  const [value, setValue] = useState('');
  return <VisitReasonField onChange={setValue} problems={problems} value={value} />;
}

const getField = () => screen.getByRole('textbox', { name: 'Motivo de consulta' });
const queryMatches = () => screen.queryByRole('list', { name: 'Problemas que coinciden' });

describe('VisitReasonField', () => {
  beforeEach(() => {
    vi.mocked(useConfig<Config>).mockReturnValue(getDefaultsFromConfigSchema(configSchema) as Config);
  });

  it('offers the problems of the standard that match, with their priority', async () => {
    const user = userEvent.setup();
    render(<ControlledField />);

    await user.type(getField(), 'he');
    expect(queryMatches()).not.toBeInTheDocument();

    await user.type(getField(), 'morragia');
    expect(
      within(queryMatches())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Hemorragia digestiva aguda alta o bajaPrioridad I', 'Hemorragia ocularPrioridad II']);
  });

  it('keeps exactly what the professional wrote', async () => {
    const user = userEvent.setup();
    render(<ControlledField />);

    await user.type(getField(), 'Hemorragia nasal');
    await user.tab();

    expect(getField()).toHaveValue('Hemorragia nasal');
    expect(queryMatches()).not.toBeInTheDocument();
  });

  it('goes back to the field when a problem is chosen with the keyboard', async () => {
    const user = userEvent.setup();
    render(<ControlledField />);

    await user.type(getField(), 'odont');
    await user.tab();
    await user.keyboard('{Enter}');

    expect(getField()).toHaveValue('Odontalgia');
    expect(getField()).toHaveFocus();
    expect(queryMatches()).not.toBeInTheDocument();
  });
});
