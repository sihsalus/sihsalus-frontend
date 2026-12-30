import { getDefaultsFromConfigSchema, useConfig, usePatient } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { configSchema, type ImmunizationConfigObject } from '../config-schema';
import type { ExistingDoses, ImmunizationGrouped } from '../types';
import ScheduledDoses from './scheduled-doses.component';

vi.mock('../hooks/useImmunizationsConceptSet', () => ({
  useImmunizationsConceptSet: () => ({
    immunizationsConceptSet: {
      uuid: 'set',
      display: 'Vacunas',
      answers: [{ uuid: 'rotavirus', display: 'Rotavirus' }],
    },
  }),
}));

const definitions = [
  {
    vaccineConceptUuid: 'rotavirus',
    sequences: [
      {
        sequenceLabel: '1ra Dosis',
        sequenceNumber: 1,
        minAgeInMonths: 2,
        catchUpEndsAtMonths: 8,
        minsaLabel: '2 meses',
      },
      {
        sequenceLabel: '2da Dosis',
        sequenceNumber: 2,
        minAgeInMonths: 4,
        catchUpEndsAtMonths: 8,
        minsaLabel: '4 meses',
      },
    ],
  },
];

function renderAtAge(
  months: number,
  onRecordDose?: (vaccineUuid: string, doseNumber: number) => void,
  recordedDoses: Array<number> = [],
) {
  const birthDate = dayjs().subtract(months, 'month');
  const immunizations = [
    {
      vaccineUuid: 'rotavirus',
      vaccineName: 'Rotavirus',
      existingDoses: recordedDoses.map((doseNumber) => ({
        doseNumber,
        immunizationObsUuid: `dose-${doseNumber}`,
        occurrenceDateTime: birthDate.add(doseNumber * 2, 'month').toISOString(),
        status: 'completed',
      })) as Array<ExistingDoses>,
    },
  ] as Array<ImmunizationGrouped>;
  vi.mocked(usePatient).mockReturnValue({
    patient: { resourceType: 'Patient', birthDate: birthDate.format('YYYY-MM-DD') },
    patientUuid: 'child',
    isLoading: false,
    error: null,
  } as ReturnType<typeof usePatient>);
  render(
    <ScheduledDoses
      patientUuid="child"
      definitions={definitions}
      immunizations={immunizations}
      onRecordDose={onRecordDose}
    />,
  );
}

describe('ScheduledDoses', () => {
  beforeEach(() => {
    vi.mocked(useConfig<ImmunizationConfigObject>).mockReturnValue(
      getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject,
    );
  });

  it('opens the form for an unrecorded dose, but not for an upcoming one', async () => {
    const user = userEvent.setup();
    const onRecordDose = vi.fn();
    renderAtAge(3, onRecordDose);

    expect(within(screen.getByRole('row', { name: /1ra Dosis/ })).getByText('Not recorded')).toBeInTheDocument();
    const upcoming = within(screen.getByRole('row', { name: /2da Dosis/ }));
    expect(upcoming.getByText('Upcoming')).toBeInTheDocument();
    expect(upcoming.queryByRole('button')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Record Rotavirus: 1ra Dosis' }));
    expect(onRecordDose).toHaveBeenCalledWith('rotavirus', 1);
  });

  it('groups the doses by age and shows the recorded ones only on demand', async () => {
    const user = userEvent.setup();
    renderAtAge(3, vi.fn(), [1]);

    expect(screen.getByRole('row', { name: /4 meses/ })).toBeInTheDocument();
    expect(screen.queryByText(/2 meses/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All' }));
    expect(screen.getByRole('row', { name: /2 meses/ })).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /1ra Dosis/ })).getByText('Recorded')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says that there is nothing to record', () => {
    renderAtAge(5, vi.fn(), [1, 2]);
    expect(screen.getByText('There are no doses to record')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('is read-only for users who cannot record vaccines', () => {
    renderAtAge(3);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is not shown once the child schedule ends at twelve years', () => {
    renderAtAge(144);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
