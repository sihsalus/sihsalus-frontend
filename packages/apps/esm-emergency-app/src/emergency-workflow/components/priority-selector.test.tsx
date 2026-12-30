import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Config, configSchema } from '../../config-schema';
import PrioritySelector from './priority-selector.component';

const config = getDefaultsFromConfigSchema(configSchema) as Config;

describe('PrioritySelector', () => {
  beforeEach(() => {
    vi.mocked(useConfig<Config>).mockReturnValue(config);
  });

  it('describes each priority of the standard and how long the patient can wait', () => {
    render(<PrioritySelector onChange={vi.fn()} value={null} />);

    const priorities = screen.getAllByRole('radio');
    expect(priorities).toHaveLength(5);
    for (const priority of priorities) expect(priority).not.toBeChecked();
    expect(priorities[0]).toHaveAccessibleName(/Prioridad I.*Gravedad súbita extrema.*Atención inmediata/);
    expect(priorities[1]).toHaveAccessibleName(/Prioridad II.*Emergencia.*Hasta 10 min/);
    expect(priorities[2]).toHaveAccessibleName(/Prioridad III.*Urgencia.*Hasta 30 min/);
    expect(priorities[3]).toHaveAccessibleName(/Prioridad IV.*Urgencia menor.*Hasta 1 h/);
    expect(priorities[4]).toHaveAccessibleName(/Prioridad V.*No urgencia.*Hasta 2 h.*Consulta Externa/);
  });

  it('informs the chosen priority', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PrioritySelector onChange={onChange} value="II" />);

    await user.click(screen.getAllByRole('radio')[2]);

    expect(onChange).toHaveBeenCalledWith('III');
  });

  it('leaves out a priority that is not configured', () => {
    vi.mocked(useConfig<Config>).mockReturnValue({ ...config, priorityConfigs: config.priorityConfigs.slice(0, 4) });
    render(<PrioritySelector onChange={vi.fn()} value={null} />);
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });
});
