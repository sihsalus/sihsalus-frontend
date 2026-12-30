import {
  ExtensionSlot,
  formatDate,
  navigate,
  UserHasAccess,
  useConnectivity,
  usePatient,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  MotherChildRelationships,
  useLaunchWorkspaceRequiringVisit,
  usePatientEnrollment,
} from '@openmrs/esm-patient-common-lib';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  growthDevelopmentEditPrivilege,
  growthDevelopmentPrivilege,
  immunizationPrivilege,
  neonatalCarePrivilege,
} from '../constants';
import useEncountersCRED from '../hooks/useEncountersCRED';
import routes from '../routes.json';
import ChildMedicalHistory from '../ui/conditions-filter/conditions-overview.component';
import GrowthChartOverview from '../ui/growth-chart/growth-chart-overview.component';
import IntegratedCredDashboard from './integrated-cred-dashboard.component';
import IntegratedCredLink from './integrated-cred-link.component';

vi.mock('@openmrs/esm-patient-common-lib', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-patient-common-lib')>()),
  useLaunchWorkspaceRequiringVisit: vi.fn(),
  MotherChildRelationships: vi.fn((props) =>
    props.canView ? <div>Child relationship reader {props.patientUuid}</div> : null,
  ),
}));
vi.mock('../../../../libs/esm-patient-common-lib/src/clinical-view-group/clinical-view-group.resource', () => ({
  usePatientEnrollment: vi.fn(),
}));
vi.mock('../hooks/useEncountersCRED', () => ({ default: vi.fn() }));
vi.mock('../ui/conditions-filter/conditions-overview.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Antecedentes: {patientUuid}</div>),
}));
vi.mock('../ui/growth-chart/growth-chart-overview.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Curvas: {patientUuid}</div>),
}));
vi.mock('./components/cred-controls-timeline/cred-matrix.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Controles: {patientUuid}</div>),
}));
vi.mock('./components/neonatal-register/detalles-nacimiento/birth-date.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Nacimiento: {patientUuid}</div>),
}));
vi.mock('./components/neonatal-register/detalles-embarazo/pregnancy-table.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Embarazo y parto: {patientUuid}</div>),
}));
vi.mock('./components/anemia-screening/anemia-screening.component', () => ({
  default: vi.fn(() => <div>Anemia</div>),
}));
vi.mock('./components/supplementation/supplementation-tracker.component', () => ({
  default: vi.fn(() => <div>Suplementación</div>),
}));
vi.mock('./components/screening/screening-indicators.component', () => ({
  default: vi.fn(() => <div>Tamizajes</div>),
}));
vi.mock('./components/cred-controls-timeline/cred-checkups.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Próximo control: {patientUuid}</div>),
}));
vi.mock('./components/child-nutrition/nutritional-assessment/nutritional-assessment.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Estado nutricional: {patientUuid}</div>),
}));
vi.mock('./components/development-overview/development-overview.component', () => ({
  default: vi.fn(({ patientUuid }) => <div>Evaluación del desarrollo: {patientUuid}</div>),
}));
vi.mock('./components/test-peruano/tped-reference-widget.component', () => ({
  default: vi.fn(() => <div>Matriz histórica</div>),
}));
vi.mock('react-i18next', async () => {
  const { default: catalog } = await import('../../translations/es.json');
  return {
    useTranslation: () => ({
      t: (key: string, fallback?: string | Record<string, unknown>, options?: Record<string, unknown>) => {
        let value = (catalog as Record<string, string>)[key] ?? (typeof fallback === 'string' ? fallback : key);
        for (const [name, replacement] of Object.entries(typeof fallback === 'object' ? fallback : (options ?? {}))) {
          value = value.replace(`{{${name}}}`, String(replacement));
        }
        return value;
      },
    }),
  };
});

const patient = {
  id: 'synthetic-child',
  gender: 'female',
  birthDate: '2025-04-01',
} as fhir.Patient;
const launchControl = vi.fn();
it('reads the child’s linked mother with chart and neonatal view permission without relationship editing', () => {
  setPrivileges(['app:hoja.clinica', growthDevelopmentPrivilege, neonatalCarePrivilege]);
  render(<IntegratedCredDashboard />);
  expect(MotherChildRelationships).toHaveBeenCalledWith(
    expect.objectContaining({
      patientUuid: patient.id,
      patientRole: 'child',
      canView: true,
      translationNamespace: '@sihsalus/esm-cred-app',
    }),
    expect.anything(),
  );
  expect(screen.getByText(`Child relationship reader ${patient.id}`)).toBeInTheDocument();
});

it('removes the linked mother reader when neonatal view or global chart access is missing', () => {
  setPrivileges(['app:hoja.clinica', growthDevelopmentPrivilege, neonatalCarePrivilege]);
  const { rerender } = render(<IntegratedCredDashboard />);
  expect(screen.getByText(`Child relationship reader ${patient.id}`)).toBeInTheDocument();
  setPrivileges(['app:hoja.clinica', growthDevelopmentPrivilege]);
  rerender(<IntegratedCredDashboard />);
  expect(screen.queryByText(/Child relationship reader/)).not.toBeInTheDocument();
  setPrivileges([growthDevelopmentPrivilege, neonatalCarePrivilege]);
  rerender(<IntegratedCredDashboard />);
  expect(screen.queryByText(/Child relationship reader/)).not.toBeInTheDocument();
});

function setPrivileges(privileges: string[], authenticated = true) {
  vi.mocked(useSession).mockReturnValue({
    authenticated,
    user: {
      uuid: 'synthetic-clinician',
      privileges: privileges.map((display) => ({ display })),
    },
  } as ReturnType<typeof useSession>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConnectivity).mockReturnValue(true);
  setPrivileges([growthDevelopmentPrivilege, neonatalCarePrivilege, immunizationPrivilege]);
  vi.mocked(usePatient).mockReturnValue({
    patient,
    patientUuid: patient.id,
  } as ReturnType<typeof usePatient>);
  vi.mocked(userHasAccess).mockImplementation((privilege, user) =>
    (Array.isArray(privilege) ? privilege : [privilege]).every((required) =>
      user?.privileges?.some(({ display }) => display === required),
    ),
  );
  vi.mocked(UserHasAccess).mockImplementation(({ privilege, children, fallback }) => (
    <>{userHasAccess(privilege, useSession()?.user) ? children : fallback}</>
  ));
  vi.mocked(ExtensionSlot).mockImplementation(({ name, state }) => (
    <div data-testid={name}>{String(state?.patientUuid ?? '')}</div>
  ));
  vi.mocked(usePatientEnrollment).mockReturnValue({
    activePatientEnrollment: [{ program: { name: 'Control de Niño Sano' } }],
    isLoading: false,
    error: null,
  } as ReturnType<typeof usePatientEnrollment>);
  vi.mocked(useLaunchWorkspaceRequiringVisit).mockReturnValue(launchControl);
  vi.mocked(useEncountersCRED).mockReturnValue({
    encounters: [],
    isLoading: false,
    error: null,
    controlNumberError: null,
    mutate: vi.fn(),
  } as ReturnType<typeof useEncountersCRED>);
});

it('opens on what to do next and reads the other panels only after selection', async () => {
  render(<IntegratedCredDashboard />);
  expect(screen.getAllByRole('tab')).toHaveLength(6);
  expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute('aria-selected', 'true');
  for (const card of ['Próximo control', 'Estado nutricional', 'Evaluación del desarrollo']) {
    expect(screen.getByText(`${card}: synthetic-child`)).toBeVisible();
  }
  expect(screen.getByText('Anemia')).toBeVisible();
  expect(GrowthChartOverview).not.toHaveBeenCalled();
  expect(ChildMedicalHistory).not.toHaveBeenCalled();
  expect(ExtensionSlot).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: 'Crecimiento y nutrición' }));
  expect(screen.getByRole('tab', { name: 'Crecimiento y nutrición' })).toHaveAttribute('aria-selected', 'true');
  expect(await screen.findByText('Curvas: synthetic-child')).toBeVisible();
  expect(ChildMedicalHistory).not.toHaveBeenCalled();
  expect(screen.queryByText('Últimas atenciones')).not.toBeInTheDocument();
});

it('gives a growth-and-development reader every CRED section except immunization', () => {
  setPrivileges([growthDevelopmentPrivilege]);
  render(<IntegratedCredDashboard />);
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'Resumen',
    'Antecedentes',
    'Control y examen',
    'Crecimiento y nutrición',
    'Desarrollo',
  ]);
  expect(screen.queryByRole('tab', { name: 'Vacunación' })).not.toBeInTheDocument();
  expect(useEncountersCRED).toHaveBeenCalledWith(patient.id);
  expect(screen.queryByRole('button', { name: 'Abrir formularios del control' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Crecimiento y nutrición' }));
  expect(screen.getByTestId('child-nutrition-assessment-slot')).toHaveTextContent(patient.id ?? '');
  expect(screen.getByTestId('child-nutrition-followup-slot')).toHaveTextContent(patient.id ?? '');
  expect(GrowthChartOverview).toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: 'Antecedentes' }));
  expect(screen.getByText('Nacimiento: synthetic-child')).toBeVisible();
  expect(screen.getByText('Embarazo y parto: synthetic-child')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Ver atención neonatal' })).not.toBeInTheDocument();
});

it('adds the neonatal navigation action when the independent neonatal read permission is present', () => {
  setPrivileges([growthDevelopmentPrivilege, neonatalCarePrivilege]);
  render(<IntegratedCredDashboard />);
  fireEvent.click(screen.getByRole('tab', { name: 'Antecedentes' }));
  expect(screen.getByText('Nacimiento: synthetic-child')).toBeVisible();
  expect(ChildMedicalHistory).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Ver atención neonatal' }));
  expect(navigate).toHaveBeenCalledWith({
    to: '/openmrs/spa/patient/synthetic-child/chart/neonatal-care-dashboard',
  });
});

it.each([
  ['without growth-and-development read permission', [neonatalCarePrivilege], true],
  ['without authentication', [growthDevelopmentPrivilege], false],
])('does not mount enrollment or clinical readers %s', (_name, privileges, authenticated) => {
  setPrivileges(privileges, authenticated);
  render(<IntegratedCredDashboard />);
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(usePatientEnrollment).not.toHaveBeenCalled();
  expect(useEncountersCRED).not.toHaveBeenCalled();
});

it('waits for enrollment and blocks direct access when the program is absent', () => {
  vi.mocked(usePatientEnrollment).mockReturnValue({
    activePatientEnrollment: [],
    isLoading: true,
    error: null,
  } as ReturnType<typeof usePatientEnrollment>);
  const { rerender } = render(<IntegratedCredDashboard />);
  expect(screen.getByText('Comprobando inscripción al programa de crecimiento y desarrollo…')).toBeVisible();
  expect(useEncountersCRED).not.toHaveBeenCalled();
  vi.mocked(usePatientEnrollment).mockReturnValue({
    activePatientEnrollment: [],
    isLoading: false,
    error: null,
  } as ReturnType<typeof usePatientEnrollment>);
  rerender(<IntegratedCredDashboard />);
  expect(screen.getByText('El programa de crecimiento y desarrollo no está activo')).toBeVisible();
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(useEncountersCRED).not.toHaveBeenCalled();
});

it('blocks readers on enrollment failure without showing the technical error', () => {
  vi.mocked(usePatientEnrollment).mockReturnValue({
    activePatientEnrollment: [],
    isLoading: false,
    error: new Error('private-server-trace'),
  } as ReturnType<typeof usePatientEnrollment>);
  render(<IntegratedCredDashboard />);
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(screen.queryByText(/private-server-trace/)).not.toBeInTheDocument();
  expect(useEncountersCRED).not.toHaveBeenCalled();
});

it('shows dates of recorded care without declaring clinical completion from its forms', () => {
  vi.mocked(useEncountersCRED).mockReturnValue({
    encounters: [
      {
        uuid: 'synthetic-exam',
        visit: { uuid: 'synthetic-visit' },
        encounterDatetime: '2026-10-01T15:10:00Z',
        controlNumber: 1,
      },
      {
        uuid: 'synthetic-nutrition',
        visit: { uuid: 'synthetic-visit' },
        encounterDatetime: '2026-10-01T15:15:00Z',
        controlNumber: 1,
      },
      {
        uuid: 'synthetic-next-encounter',
        visit: { uuid: 'synthetic-next-visit' },
        encounterDatetime: '2026-10-08T15:10:00Z',
        controlNumber: 2,
      },
    ],
    isLoading: false,
    error: null,
    controlNumberError: null,
    mutate: vi.fn(),
  } as ReturnType<typeof useEncountersCRED>);
  const { container } = render(<IntegratedCredDashboard />);
  expect(Array.from(container.querySelectorAll('dt'), ({ textContent }) => textContent)).toEqual([
    formatDate(new Date('2026-10-08T15:10:00Z'), { time: true }),
    formatDate(new Date('2026-10-01T15:10:00Z'), { time: true }),
  ]);
  expect(Array.from(container.querySelectorAll('dd'), ({ textContent }) => textContent)).toEqual([
    'Control 2',
    'Control 1',
  ]);
  expect(screen.queryByText(/complet[oa]|cumplimiento|%/i)).not.toBeInTheDocument();
});

it('says when recorded care has no control number, or when there is none', () => {
  const history = {
    encounters: [{ uuid: 'synthetic-exam', encounterDatetime: '2026-10-01T15:10:00Z' }],
    isLoading: false,
    error: null,
    controlNumberError: null,
    mutate: vi.fn(),
  } as ReturnType<typeof useEncountersCRED>;
  vi.mocked(useEncountersCRED).mockReturnValue(history);
  const { rerender } = render(<IntegratedCredDashboard />);
  expect(screen.getByText('Sin número de control')).toBeVisible();
  vi.mocked(useEncountersCRED).mockReturnValue({ ...history, encounters: [] });
  rerender(<IntegratedCredDashboard />);
  expect(screen.getByText('No hay atenciones de crecimiento y desarrollo registradas.')).toBeVisible();
});

it('keeps the replaced Peruvian test closed below the tests in force', () => {
  render(<IntegratedCredDashboard />);
  fireEvent.click(screen.getByRole('tab', { name: 'Desarrollo' }));
  expect(screen.getByText('Evaluación del desarrollo: synthetic-child')).toBeVisible();
  expect(screen.getByTestId('early-stimulation-followup-slot')).toHaveTextContent(patient.id ?? '');
  const historical = screen.getByRole('button', { name: 'Test Peruano (TPED): referencia histórica' });
  expect(historical).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(historical);
  expect(historical).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('Matriz histórica')).toBeInTheDocument();
});

it('returns to Overview and uses the new identity when switching patients', () => {
  const { rerender } = render(<IntegratedCredDashboard patient={patient} patientUuid={patient.id} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Antecedentes' }));
  expect(screen.getByText('Antecedentes: synthetic-child')).toBeVisible();
  const nextPatient = { ...patient, id: 'synthetic-next-child' };
  rerender(<IntegratedCredDashboard patient={nextPatient} patientUuid={nextPatient.id} />);
  expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.queryByText('Antecedentes: synthetic-child')).not.toBeInTheDocument();
  expect(usePatientEnrollment).toHaveBeenLastCalledWith(nextPatient.id);
  expect(useEncountersCRED).toHaveBeenLastCalledWith(nextPatient.id);
  fireEvent.click(screen.getByRole('tab', { name: 'Crecimiento y nutrición' }));
  expect(screen.getByText('Curvas: synthetic-next-child')).toBeVisible();
});

it('unmounts the immunization section when its general chart permission is revoked', () => {
  const { rerender } = render(<IntegratedCredDashboard />);
  fireEvent.click(screen.getByRole('tab', { name: 'Vacunación' }));
  expect(screen.getByTestId('vaccination-schedule-slot')).toHaveTextContent(patient.id ?? '');
  setPrivileges([growthDevelopmentPrivilege]);
  rerender(<IntegratedCredDashboard />);
  expect(screen.queryByRole('tab', { name: 'Vacunación' })).not.toBeInTheDocument();
  expect(screen.queryByTestId('vaccination-schedule-slot')).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute('aria-selected', 'true');
});

it('uses the existing visit-guarded launcher and preserves the current patient in history navigation', () => {
  setPrivileges([growthDevelopmentPrivilege, growthDevelopmentEditPrivilege, 'app:hoja.clinica.visitas']);
  render(<IntegratedCredDashboard />);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir formularios del control' }));
  expect(useLaunchWorkspaceRequiringVisit).toHaveBeenCalledWith(patient.id, 'wellchild-control-form');
  expect(launchControl).toHaveBeenCalledWith({ patientUuid: patient.id });
  fireEvent.click(screen.getByRole('button', { name: 'Consultas anteriores' }));
  expect(navigate).toHaveBeenCalledWith({
    to: '/openmrs/spa/patient/synthetic-child/chart/Visits',
  });
});

it('opens the existing odontogram for the same patient with dental permission and connectivity', () => {
  setPrivileges([growthDevelopmentPrivilege, 'app:hoja.clinica.odontologia']);
  const { rerender } = render(<IntegratedCredDashboard />);
  fireEvent.click(screen.getByRole('tab', { name: 'Control y examen' }));
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Ver atención odontológica y odontograma',
    }),
  );
  expect(navigate).toHaveBeenCalledWith({
    to: '/openmrs/spa/patient/synthetic-child/chart/atencion-odontologica',
  });
  vi.mocked(useConnectivity).mockReturnValue(false);
  rerender(<IntegratedCredDashboard />);
  expect(
    screen.queryByRole('button', {
      name: 'Ver atención odontológica y odontograma',
    }),
  ).not.toBeInTheDocument();
  vi.mocked(useConnectivity).mockReturnValue(true);
  setPrivileges([growthDevelopmentPrivilege]);
  rerender(<IntegratedCredDashboard />);
  expect(
    screen.queryByRole('button', {
      name: 'Ver atención odontológica y odontograma',
    }),
  ).not.toBeInTheDocument();
});

it('does not render a previous patient under a different patient UUID', () => {
  render(<IntegratedCredDashboard patient={patient} patientUuid="synthetic-other-child" />);
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(usePatientEnrollment).not.toHaveBeenCalled();
});

it('keeps the same program and read-permission conditions on the new navigation link', () => {
  setPrivileges([growthDevelopmentPrivilege, immunizationPrivilege]);
  const { rerender } = render(<IntegratedCredLink basePath="/patient/synthetic-child/chart" />);
  expect(screen.getByRole('link', { name: 'Crecimiento y desarrollo' })).toHaveAttribute(
    'href',
    '/patient/synthetic-child/chart/cred-dashboard',
  );
  setPrivileges([]);
  rerender(<IntegratedCredLink basePath="/patient/synthetic-child/chart" />);
  expect(screen.queryByRole('link', { name: 'Crecimiento y desarrollo' })).not.toBeInTheDocument();
});

it.each([
  ['well-child-care-dashboard', growthDevelopmentPrivilege],
  ['neonatal-care-dashboard', neonatalCarePrivilege],
  ['child-immunization-schedule-dashboard', [growthDevelopmentPrivilege, immunizationPrivilege]],
  ['early-stimulation-dashboard', growthDevelopmentPrivilege],
  ['child-nutrition-dashboard', growthDevelopmentPrivilege],
])('uses the restructured route privilege for %s', (name, privilege) => {
  expect(routes.extensions.find((extension) => extension.name === name)?.privileges).toEqual(privilege);
  expect(routes.extensions.find((extension) => extension.name === `${name}-route`)?.privileges).toEqual(privilege);
});
