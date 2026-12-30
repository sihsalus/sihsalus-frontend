import { LineChart } from '@carbon/charts-react';
import { age, useLayoutType, userHasAccess, useSession } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { neonatalCareEditPrivilege, neonatalCarePrivilege, neonatalCareWritePrivileges } from '../../constants';
import GrowthChartOverview from './growth-chart-overview.component';
import { useBiometrics } from './hooks/useBiometrics';

vi.mock('./hooks/useBiometrics', () => ({
  useBiometrics: vi.fn(),
}));
vi.mock('@carbon/charts-react', () => ({ LineChart: vi.fn(() => null) }));

const mockUseBiometrics = vi.mocked(useBiometrics);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

const sessionWithEditPrivilege = {
  authenticated: true,
  user: { privileges: [{ display: neonatalCarePrivilege }, { display: neonatalCareEditPrivilege }] },
} as unknown as ReturnType<typeof useSession>;

const sessionWithoutPrivileges = {
  authenticated: true,
  user: { privileges: [] },
} as unknown as ReturnType<typeof useSession>;

const sessionWithOnlyEditPrivilege = {
  authenticated: true,
  user: { privileges: [{ display: neonatalCareEditPrivilege }] },
} as unknown as ReturnType<typeof useSession>;

const patient = {
  id: 'patient-1',
  gender: 'female',
  birthDate: '2025-06-01',
  name: [{ given: ['Niña'], family: 'Prueba' }],
} as unknown as fhir.Patient;

describe('GrowthChartOverview', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
    mockUseBiometrics.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useBiometrics>);
    mockUserHasAccess.mockImplementation((privilege, user) =>
      (Array.isArray(privilege) ? privilege : [privilege]).every((required) =>
        user?.privileges?.some(({ display }) => display === required),
      ),
    );
  });

  it('shows school BMI and height references without offering preschool weight or head curves', () => {
    mockUseBiometrics.mockReturnValue({
      data: [
        {
          eventDate: new Date('2026-01-01T00:00:00Z'),
          encounterReference: 'Encounter/synthetic',
          dataValues: { weight: '24', height: '120', headCircumference: '' },
        },
      ],
      isLoading: false,
      error: null,
    } as ReturnType<typeof useBiometrics>);
    render(<GrowthChartOverview patient={{ ...patient, birthDate: '2018-01-01' }} patientUuid="patient-1" />);
    expect(
      within(screen.getByRole('tablist', { name: 'Indicadores de crecimiento' })).getAllByRole('tab'),
    ).toHaveLength(2);
    const props = vi.mocked(LineChart).mock.calls.at(-1)?.[0];
    expect(props).toBeDefined();
    const points = props?.data as Array<{ date: number; value: number; isPatientMeasurement?: boolean }>;
    expect(
      points.filter((point) => !point.isPatientMeasurement).every((point) => point.date >= 60 && point.date <= 228),
    ).toBe(true);
    expect(points.find((point) => point.isPatientMeasurement)?.value).toBeCloseTo(24 / 1.2 ** 2, 6);
  });

  it('offers the indicators in a list on a phone', async () => {
    const user = userEvent.setup();
    vi.mocked(useLayoutType).mockReturnValue('phone');
    mockUseBiometrics.mockReturnValue({
      data: [{ eventDate: new Date(), encounterReference: 'Encounter/synthetic', dataValues: { weight: '12' } }],
      isLoading: false,
      error: null,
    } as ReturnType<typeof useBiometrics>);
    render(<GrowthChartOverview patient={patient} patientUuid="patient-1" />);

    expect(screen.queryByRole('tablist', { name: 'Indicadores de crecimiento' })).not.toBeInTheDocument();
    const indicators = screen.getByRole('combobox', { name: 'Indicador' });
    await user.selectOptions(indicators, 'Peso (kg) para la edad');

    expect(indicators).toHaveValue('wfa_g');
    expect(vi.mocked(LineChart).mock.lastCall?.[0].options?.title).toBe('Peso (kg) para la edad');
  });

  it.each([60, 60.5, 60.99, 61])(
    'plots measurements at %s WHO months without excluding the current control',
    (ageInMonths) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const birth = new Date(2021, 0, 1);
      const measured = new Date(birth.getTime() + ageInMonths * 30.4375 * 86400000);
      vi.setSystemTime(measured);
      mockUseBiometrics.mockReturnValue({
        data: [
          {
            eventDate: measured,
            encounterReference: 'Encounter/synthetic',
            dataValues: { weight: '20', height: '110' },
          },
        ],
        isLoading: false,
        error: null,
      } as ReturnType<typeof useBiometrics>);
      render(<GrowthChartOverview patient={{ ...patient, birthDate: '2021-01-01' }} patientUuid="patient-1" />);
      const points = vi.mocked(LineChart).mock.calls.at(-1)?.[0]?.data as Array<{
        date: number;
        isPatientMeasurement?: boolean;
      }>;
      expect(points.find((point) => point.isPatientMeasurement)?.date).toBeCloseTo(ageInMonths, 5);
      expect(points.filter((point) => !point.isPatientMeasurement).every((point) => point.date >= 60)).toBe(true);
    },
  );

  it('preserves the calendar birth date for age and growth references west of UTC', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const today = new Date(2026, 9, 10, 14);
    vi.setSystemTime(today);
    mockUseBiometrics.mockReturnValue({
      data: [{ eventDate: today, dataValues: { weight: '10.8', height: '81', headCircumference: '46.5' } }],
      isLoading: false,
      error: null,
    } as ReturnType<typeof useBiometrics>);

    render(<GrowthChartOverview patient={{ ...patient, birthDate: '2025-04-10' }} patientUuid="patient-1" />);

    expect(age).toHaveBeenLastCalledWith(new Date(2025, 3, 10), today);
  });

  it('offers to record data when the user has neonatal read and edit privileges', () => {
    mockUseSession.mockReturnValue(sessionWithEditPrivilege);

    render(<GrowthChartOverview patient={patient} patientUuid="patient-1" />);

    expect(mockUserHasAccess).toHaveBeenCalledWith(neonatalCareWritePrivileges, sessionWithEditPrivilege.user);
    expect(screen.getByRole('button', { name: /record/i })).toBeInTheDocument();
  });

  it('does not treat the neonatal edit privilege as standalone access', () => {
    mockUseSession.mockReturnValue(sessionWithOnlyEditPrivilege);

    render(<GrowthChartOverview patient={patient} patientUuid="patient-1" />);

    expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
  });

  it('hides the record action when the user lacks the neonatal edit privilege', () => {
    mockUseSession.mockReturnValue(sessionWithoutPrivileges);

    render(<GrowthChartOverview patient={patient} patientUuid="patient-1" />);

    expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
    expect(screen.getByText(/there are no/i)).toBeInTheDocument();
  });

  it('warns instead of plotting when the patient has no valid birth date', () => {
    mockUseSession.mockReturnValue(sessionWithEditPrivilege);
    const patientWithoutBirthDate = { ...patient, birthDate: undefined } as unknown as fhir.Patient;

    render(<GrowthChartOverview patient={patientWithoutBirthDate} patientUuid="patient-1" />);

    expect(screen.getByText(/no se puede graficar/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
  });

  it('warns instead of plotting when the patient gender is not male or female', () => {
    mockUseSession.mockReturnValue(sessionWithEditPrivilege);
    const patientWithOtherGender = { ...patient, gender: 'other' } as unknown as fhir.Patient;

    render(<GrowthChartOverview patient={patientWithOtherGender} patientUuid="patient-1" />);

    expect(screen.getByText(/no se puede graficar/i)).toBeInTheDocument();
  });
});
