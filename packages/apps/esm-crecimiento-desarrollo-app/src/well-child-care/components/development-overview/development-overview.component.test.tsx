import { useConfig, usePatient, userHasAccess } from '@openmrs/esm-framework';
import { fireEvent, render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import { configSchema } from '../../../config-schema';
import { useCREDFormLauncher } from '../../../hooks/useCREDFormLauncher';
import { useDevelopmentScreenings } from '../../../hooks/useDevelopmentScreenings';
import DevelopmentOverview from './development-overview.component';

const launchForm = vi.fn();
vi.mock('../../../hooks/useCREDFormLauncher', () => ({ useCREDFormLauncher: vi.fn() }));
vi.mock('../../../hooks/useDevelopmentScreenings', () => ({ useDevelopmentScreenings: vi.fn() }));
vi.mock('react-i18next', async () => {
  const { default: catalog } = await import('../../../../translations/es.json');
  return { useTranslation: () => ({ t: (key: string) => (catalog as Record<string, string>)[key] ?? key }) };
});

function renderAt(months: number) {
  vi.mocked(usePatient).mockReturnValue({
    patient: { birthDate: dayjs().subtract(months, 'month').subtract(1, 'day').format('YYYY-MM-DD') },
  } as ReturnType<typeof usePatient>);
  return render(<DevelopmentOverview patientUuid="synthetic-child" />);
}

function dueTests() {
  return Array.from(document.querySelectorAll('dt'))
    .filter(({ textContent }) => textContent?.includes('Corresponde a esta edad'))
    .map(({ textContent }) => textContent?.replace('Corresponde a esta edad', ''));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConfig).mockReturnValue({
    formsList: configSchema.formsList._default,
    CREDFormsByAgeGroup: configSchema.CREDFormsByAgeGroup._default,
  });
  vi.mocked(userHasAccess).mockReturnValue(true);
  vi.mocked(useCREDFormLauncher).mockReturnValue({ launchForm, isLoading: false } as unknown as ReturnType<
    typeof useCREDFormLauncher
  >);
  vi.mocked(useDevelopmentScreenings).mockReturnValue({ results: {}, isLoading: false, error: undefined });
});

// Periodicity table of NTS 238 §6.6.8.c, and §6.6.9 for autism.
it.each([
  [1, ['Tamizaje del desarrollo (EDI)']],
  [2, ['Vigilancia del desarrollo (Huanca Test)']],
  [6, ['Tamizaje del desarrollo (EDI)']],
  [9, ['Tamizaje del desarrollo (EDI)']],
  [12, ['Vigilancia del desarrollo (Huanca Test)']],
  [18, ['Tamizaje del desarrollo (EDI)']],
  [24, ['Vigilancia del desarrollo (Huanca Test)', 'Tamizaje de autismo (M-CHAT-R/F)']],
  [30, ['Tamizaje del desarrollo (EDI)']],
  [48, ['Habilidades y conductas esperadas']],
  [60, ['Tamizaje del desarrollo (EDI)']],
  [84, ['Habilidades y conductas esperadas']],
])('marks the test the norm sets at %i months', (months, expected) => {
  renderAt(months);
  expect(dueTests()).toEqual(expected);
});

it('still offers EDI out of its age for risk or late enrollment', () => {
  renderAt(7);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar EDI' }));
  expect(useCREDFormLauncher).toHaveBeenCalledWith('ediDevelopmentForm');
  expect(launchForm).toHaveBeenCalledOnce();
});

it('keeps an old result without offering a test that no longer applies', () => {
  vi.mocked(useDevelopmentScreenings).mockReturnValue({
    results: { huanca: { display: 'Retraso', date: '01/07/2024', needsAttention: true } },
    isLoading: false,
    error: undefined,
  });
  renderAt(48);
  expect(screen.getByText('Retraso')).toBeVisible();
  expect(screen.getByText('01/07/2024')).toBeVisible();
  expect(screen.getByLabelText('Requiere atención')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Registrar Huanca' })).not.toBeInTheDocument();
});

it('shows results without actions to a reader', () => {
  vi.mocked(userHasAccess).mockReturnValue(false);
  renderAt(6);
  expect(screen.getByText('Tamizaje del desarrollo (EDI)')).toBeVisible();
  expect(screen.getAllByText('Sin datos')).toHaveLength(2);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('is absent before the first test applies', () => {
  const { container } = renderAt(0);
  expect(container).toBeEmptyDOMElement();
});
