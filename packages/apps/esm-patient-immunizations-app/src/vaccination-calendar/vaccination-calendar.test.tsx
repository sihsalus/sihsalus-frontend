import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configSchema, type ImmunizationConfigObject } from '../config-schema';
import { useImmunizationsConceptSet } from '../hooks/useImmunizationsConceptSet';
import VaccinationCalendar from './vaccination-calendar.component';
import { useActiveCalendar } from './vaccination-calendar.resource';

const access = vi.hoisted(() => ({ allowed: true }));

vi.mock('@sihsalus/esm-rbac', () => ({
  modulePrivileges: { vaccineSchedulingBuilder: 'app:gestorCalendarioVacunacion' },
  RequireModulePrivilege: ({ children }) => (access.allowed ? children : null),
}));

vi.mock('../hooks/useImmunizationsConceptSet', () => ({ useImmunizationsConceptSet: vi.fn() }));

vi.mock('./vaccination-calendar.resource', () => ({ useActiveCalendar: vi.fn() }));

const mockUseActiveCalendar = vi.mocked(useActiveCalendar);
const mockUseConceptSet = vi.mocked(useImmunizationsConceptSet);
const config = getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject;
const [first, second] = config.sequenceDefinitions;
const answers = [
  { uuid: first.vaccineConceptUuid, display: 'BCG' },
  { uuid: second.vaccineConceptUuid, display: 'Hepatitis B pediátrica' },
];
const conceptSet = {
  error: undefined,
  immunizationsConceptSet: { uuid: 'set', display: 'Vacunas', answers },
  isLoading: false,
  selectableVaccines: answers,
} as unknown as ReturnType<typeof useImmunizationsConceptSet>;

const vaccineRows = () => screen.getAllByRole('row').slice(1);

describe('VaccinationCalendar', () => {
  beforeEach(() => {
    access.allowed = true;
    vi.mocked(useConfig).mockReturnValue(config);
    mockUseConceptSet.mockReturnValue(conceptSet);
    mockUseActiveCalendar.mockReturnValue({
      isLoading: false,
      publishedVersion: null,
      sequenceDefinitions: config.sequenceDefinitions,
    });
  });

  it('asks for nothing until access to the module is granted', () => {
    access.allowed = false;
    render(<VaccinationCalendar />);

    expect(mockUseConceptSet).not.toHaveBeenCalled();
  });

  it('shows the calendar that the charts use, with the norm it comes from, and nothing to change it', () => {
    render(<VaccinationCalendar />);

    expect(screen.getByText(new RegExp(config.minsaReference.approvedBy))).toBeInTheDocument();
    expect(vaccineRows()).toHaveLength(config.sequenceDefinitions.length);
    const bcg = within(screen.getByRole('row', { name: /^BCG/ }));
    expect(bcg.getAllByRole('listitem')).toHaveLength(first.sequences.length);
    expect(bcg.getByText(first.sequences[0].minsaLabel)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save|guardar/i })).not.toBeInTheDocument();
  });

  it('says which vaccines of the calendar are missing from the catalog', () => {
    render(<VaccinationCalendar />);

    expect(screen.getAllByText('Not in the catalog of vaccines')).toHaveLength(config.sequenceDefinitions.length - 2);
  });

  it('says when the calendar is the one that the facility published', () => {
    mockUseActiveCalendar.mockReturnValue({
      isLoading: false,
      publishedVersion: { version: 4, status: 'published', updatedAt: '2026-06-01T12:00:00.000Z', entries: [] },
      sequenceDefinitions: [first],
    });
    render(<VaccinationCalendar />);

    expect(screen.getByText(/^Calendar published by this facility on .*, version 4\.$/)).toBeInTheDocument();
    expect(vaccineRows()).toHaveLength(1);
  });

  it('finds a vaccine without its accents', async () => {
    const user = userEvent.setup();
    render(<VaccinationCalendar />);

    await user.type(screen.getByRole('searchbox', { name: 'Search by vaccine or age' }), 'pediatrica');
    expect(vaccineRows()).toHaveLength(1);

    await user.type(screen.getByRole('searchbox'), ' zzz');
    expect(screen.getByText('No vaccine matches the search.')).toBeInTheDocument();
  });

  it('does not show a calendar without names when the catalog does not load', () => {
    mockUseConceptSet.mockReturnValue({ ...conceptSet, error: new Error('503') });
    render(<VaccinationCalendar />);

    expect(screen.getByText('Error State')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
