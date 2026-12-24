import { showModal, useConfig, userHasAccess } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockConfig, mockQueueEntry } from '../../../test-utils/queue-entry';
import type { Config } from '../../config-schema';
import { MODALS } from '../../constants';
import { type EmergencyQueueEntry, useEmergencyQueueEntries } from '../../resources/emergency.resource';
import EmergencyQueueTable from './emergency-queue-table.component';

vi.mock('../../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../../resources/emergency.resource')),
  useEmergencyQueueEntries: vi.fn(),
}));

const { concepts } = mockConfig;
const ana = mockQueueEntry('ANA QUISPE', { minutesInEmergency: 15, priorityUuid: concepts.emergencyConceptUuid });
const luis = mockQueueEntry('LUIS CANAYO', {
  minutesInEmergency: 45,
  priorityComment: 'Dolor abdominal',
  priorityUuid: concepts.priorityIIIConceptUuid,
  stage: 'inAttention',
});

function setPatients(queueEntries?: Array<EmergencyQueueEntry>, error?: Error) {
  vi.mocked(useEmergencyQueueEntries).mockReturnValue({ error, queueEntries });
}

const getNames = () => screen.queryAllByRole('link').map((link) => link.textContent);
const getFilter = (name: string) => screen.getByRole('combobox', { name });
const clearFilters = { name: 'Limpiar filtros' };

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
  vi.mocked(userHasAccess).mockReturnValue(true);
  setPatients([luis, ana]);
});

describe('EmergencyQueueTable', () => {
  it('shows where each patient is and what comes next', () => {
    render(<EmergencyQueueTable />);

    const table = screen.getByRole('table', { name: 'Pacientes' });
    const anaRow = within(table).getByRole('row', { name: /ANA QUISPE/ });
    expect(within(anaRow).getByText('Emergencia')).toBeInTheDocument();
    expect(within(anaRow).getByText('Espera triaje')).toBeInTheDocument();
    expect(within(anaRow).getByRole('button', { name: 'Iniciar triaje' })).toBeInTheDocument();
    const luisRow = within(table).getByRole('row', { name: /LUIS CANAYO/ });
    expect(within(luisRow).getByText('Prioridad III')).toBeInTheDocument();
    expect(within(luisRow).getByText('En atención')).toBeInTheDocument();
    expect(within(luisRow).getByRole('button', { name: 'Registrar atención' })).toBeInTheDocument();
  });

  it('does not show what another queue wrote as if it were the priority of a triage', () => {
    setPatients([mockQueueEntry('NORA TELLO', { priority: { uuid: 'not-urgent', display: 'No Urgente' } })]);
    render(<EmergencyQueueTable />);

    const row = screen.getByRole('row', { name: /NORA TELLO/ });
    expect(within(row).getByText('Por asignar')).toBeInTheDocument();
    expect(screen.queryByText('No Urgente')).not.toBeInTheDocument();
  });

  it('puts the most urgent first and, with the same priority, whoever arrived first', () => {
    setPatients([
      mockQueueEntry('FOURTH', {
        minutesInEmergency: 300,
        priorityUuid: concepts.priorityIVConceptUuid,
        stage: 'waitingAttention',
      }),
      mockQueueEntry('THIRD', { minutesInEmergency: 5 }),
      mockQueueEntry('SECOND', {
        minutesInEmergency: 9,
        priorityUuid: concepts.priorityIIConceptUuid,
        stage: 'waitingAttention',
      }),
      mockQueueEntry('FIRST', { minutesInEmergency: 1, priorityUuid: concepts.emergencyConceptUuid }),
    ]);
    render(<EmergencyQueueTable />);

    expect(getNames()).toEqual(['FIRST', 'SECOND', 'THIRD', 'FOURTH']);
  });

  it('includes whoever is in the general queue of the service', () => {
    setPatients([mockQueueEntry('ANA QUISPE', { queue: { uuid: 'general-queue', display: 'Cola de Emergencia' } })]);
    render(<EmergencyQueueTable />);

    expect(screen.getByRole('tab', { name: 'Triaje (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar triaje' })).toBeInTheDocument();
  });

  it('separates the patients of triage and the ones of the attention', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueTable />);
    expect(screen.getByRole('tab', { name: 'Todos (2)' })).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('tab', { name: 'Triaje (1)' }));
    expect(getNames()).toEqual(['ANA QUISPE']);

    await user.click(screen.getByRole('tab', { name: 'Atención (1)' }));
    expect(getNames()).toEqual(['LUIS CANAYO']);
  });

  it('says that nobody is in emergency, or in one of its stages', async () => {
    const user = userEvent.setup();
    setPatients([]);
    render(<EmergencyQueueTable />);
    expect(screen.getByText('No hay pacientes en emergencia.')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Triaje (0)' }));
    expect(screen.getByText('No hay pacientes en esta etapa.')).toBeInTheDocument();
  });

  it('reads only what the filters of Colas de servicio ask for', () => {
    const filters = { locationUuid: 'another-location' };
    render(<EmergencyQueueTable filters={filters} />);
    expect(useEmergencyQueueEntries).toHaveBeenCalledWith(filters);
  });
});

describe('reading the list', () => {
  it('shows a failure as such, not as an empty service', () => {
    setPatients(undefined, new Error('synthetic failure'));
    render(<EmergencyQueueTable />);

    expect(screen.getByText('Error State')).toBeInTheDocument();
    expect(screen.queryByText('No hay pacientes en emergencia.')).not.toBeInTheDocument();
  });

  it('keeps the patients when a later reading fails, and warns that they may be out of date', () => {
    setPatients([ana], new Error('synthetic failure'));
    render(<EmergencyQueueTable />);

    expect(getNames()).toEqual(['ANA QUISPE']);
    expect(screen.getByText('No se pudo actualizar la lista. Puede estar desactualizada.')).toBeInTheDocument();
  });

  it('does not say that nobody is in emergency before reading it', () => {
    setPatients(undefined);
    render(<EmergencyQueueTable />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('No hay pacientes en emergencia.')).not.toBeInTheDocument();
  });
});

describe('search and filters', () => {
  it.each([
    ['the words of the name in another order', '  quispe ANA '],
    ['the HC number', '100046W'],
    ['the reason for the visit', 'dificultad'],
  ])('finds a patient by %s', async (_data, text) => {
    const user = userEvent.setup();
    setPatients([
      luis,
      mockQueueEntry('ANA QUISPE', {
        patient: {
          uuid: 'ana',
          display: '100046W - ANA QUISPE',
          person: { uuid: 'ana', display: 'ANA QUISPE', gender: 'F', age: 30, birthdate: '1996-01-01' },
          identifiers: [
            {
              uuid: 'hc',
              display: '100046W',
              identifier: '100046W',
              identifierType: { uuid: 'hc-type', display: 'N° Historia Clínica' },
            },
          ],
        },
        priorityComment: 'Dificultad respiratoria',
      }),
    ]);
    render(<EmergencyQueueTable />);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar en esta lista' }), text);

    expect(getNames()).toEqual(['ANA QUISPE']);
  });

  it('does not find patients by something that the list does not show', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueTable />);

    // It is the identification status of everybody, which is only shown when something is missing.
    await user.type(screen.getByRole('searchbox'), 'confirmado');

    expect(getNames()).toEqual([]);
    expect(screen.getByText('Ningún paciente coincide con la búsqueda o los filtros.')).toBeInTheDocument();
  });

  it.each([
    ['Estado', 'Espera triaje'],
    ['Prioridad', 'Emergencia'],
    ['Tiempo en emergencia', 'De 10 a 20 min'],
  ])('filters by %s, and shows everybody again', async (name, option) => {
    const user = userEvent.setup();
    render(<EmergencyQueueTable />);
    expect(screen.queryByRole('button', clearFilters)).not.toBeInTheDocument();

    await user.selectOptions(getFilter(name), option);
    expect(getNames()).toEqual(['ANA QUISPE']);

    await user.click(screen.getByRole('button', clearFilters));
    expect(getFilter(name)).toHaveValue('');
    expect(getNames()).toEqual(['ANA QUISPE', 'LUIS CANAYO']);
    // The button is not there any more.
    expect(screen.getByRole('heading', { name: 'Pacientes' })).toHaveFocus();
  });

  it('filters by whoever is not identified yet', async () => {
    const user = userEvent.setup();
    const attributeType = { display: 'Estado de Identificación en Admisión' };
    const { pendingUuid } = mockConfig.patientRegistration.identificationStatusConcepts;
    const person = { uuid: 'unknown', display: 'DESCONOCIDO (100045V)', gender: 'U', age: null, birthdate: null };
    setPatients([
      ana,
      mockQueueEntry('DESCONOCIDO', {
        patient: {
          uuid: 'unknown',
          display: person.display,
          person: { ...person, attributes: [{ attributeType, value: { uuid: pendingUuid } }] },
        },
      }),
    ]);
    render(<EmergencyQueueTable />);

    await user.selectOptions(getFilter('Identificación'), 'Pendiente');

    expect(getNames()).toEqual(['DESCONOCIDO (100045V)']);
  });

  it('clears the search and the filters together', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueTable />);
    await user.selectOptions(getFilter('Estado'), 'En atención');
    await user.type(screen.getByRole('searchbox'), 'quispe');
    expect(getNames()).toEqual([]);

    await user.click(screen.getByRole('button', clearFilters));

    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(getNames()).toEqual(['ANA QUISPE', 'LUIS CANAYO']);
  });

  it('forgets a state that the chosen stage does not have', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueTable />);
    await user.selectOptions(getFilter('Estado'), 'Espera triaje');

    await user.click(screen.getByRole('tab', { name: 'Atención (1)' }));

    expect(getFilter('Estado')).toHaveValue('');
    expect(getNames()).toEqual(['LUIS CANAYO']);
  });

  it('offers the health professionals only when somebody has one, and keeps the chosen one', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<EmergencyQueueTable />);
    expect(screen.queryByRole('combobox', { name: 'Personal de salud' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Personal de salud' })).not.toBeInTheDocument();

    setPatients([ana, { ...luis, providerWaitingFor: { uuid: 'provider', display: 'ROSA HUAMANI' } }]);
    rerender(<EmergencyQueueTable />);
    await user.selectOptions(getFilter('Personal de salud'), 'ROSA HUAMANI');
    expect(getNames()).toEqual(['LUIS CANAYO']);

    // Otherwise the list would stay empty without a visible reason.
    setPatients([ana, luis]);
    rerender(<EmergencyQueueTable />);
    expect(getFilter('Personal de salud')).toHaveValue('ROSA HUAMANI');
    expect(getNames()).toEqual([]);
  });
});

describe('pages', () => {
  const nextPage = { name: 'Next page' };
  const getPatients = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      mockQueueEntry(`PATIENT ${index + 1}`, { minutesInEmergency: 100 - index }),
    );

  it('goes back to the first page when the search changes', async () => {
    const user = userEvent.setup();
    setPatients(getPatients(25));
    render(<EmergencyQueueTable />);
    await user.click(screen.getByRole('button', nextPage));
    expect(getNames()).toHaveLength(5);

    await user.type(screen.getByRole('searchbox'), 'p');

    expect(getNames()[0]).toBe('PATIENT 1');
  });

  it('stays in the page when somebody else arrives', async () => {
    const user = userEvent.setup();
    setPatients(getPatients(25));
    const { rerender } = render(<EmergencyQueueTable />);
    await user.click(screen.getByRole('button', nextPage));

    setPatients(getPatients(26));
    rerender(<EmergencyQueueTable />);

    expect(getNames()).toHaveLength(6);
  });

  it('shows the last page that is left when the patients of the current one leave', async () => {
    const user = userEvent.setup();
    setPatients(getPatients(21));
    const { rerender } = render(<EmergencyQueueTable />);
    await user.click(screen.getByRole('button', nextPage));
    expect(getNames()).toEqual(['PATIENT 21']);

    setPatients(getPatients(20));
    rerender(<EmergencyQueueTable />);

    expect(getNames()).toHaveLength(20);
  });
});

describe('removing several patients', () => {
  it('asks about the ones who match the filters, and only them', async () => {
    const user = userEvent.setup();
    const rosa = mockQueueEntry('ROSA HUAMANI', { minutesInEmergency: 12 });
    setPatients([ana, luis, rosa]);
    render(<EmergencyQueueTable />);

    await user.click(screen.getByRole('tab', { name: 'Triaje (2)' }));
    await user.click(screen.getByRole('button', { name: 'Retirar de la cola a estos 2 pacientes' }));

    expect(showModal).toHaveBeenCalledWith(
      MODALS.REMOVE_QUEUE_ENTRIES,
      expect.objectContaining({ queueEntries: [ana, rosa] }),
    );
  });

  it('is not for whoever can only consult', () => {
    vi.mocked(userHasAccess).mockReturnValue(false);
    render(<EmergencyQueueTable />);
    expect(getNames()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Retirar de la cola/ })).not.toBeInTheDocument();
  });
});
