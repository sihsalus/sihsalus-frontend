import { render, screen, within } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import en from '../../../../translations/en.json';
import es from '../../../../translations/es.json';
import { type ControlStatus, type CREDControlWithStatus, useCREDSchedule } from '../../../hooks/useCREDSchedule';
import { generateCREDSchedule } from '../../../utils/cred-schedule-rules';
import CredControlsMatrix from './cred-matrix.component';

vi.mock('react-i18next', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('react-i18next');
});
vi.mock('../../../hooks/useCREDSchedule', () => ({ useCREDSchedule: vi.fn() }));

const statuses: Partial<Record<number, ControlStatus>> = { 1: 'completed', 2: 'overdue', 3: 'overdue', 4: 'pending' };

function schedule(overrides: Partial<ReturnType<typeof useCREDSchedule>> = {}): ReturnType<typeof useCREDSchedule> {
  const controls: CREDControlWithStatus[] = generateCREDSchedule('2026-06-10').map((control) => ({
    ...control,
    status: statuses[control.controlNumber] ?? 'future',
    ...(control.controlNumber === 1 && { encounterDate: new Date(2026, 5, 13) }),
  }));

  return {
    controls,
    nextDueControl: null,
    overdueControls: controls.filter(({ status }) => status === 'overdue'),
    completedCount: 1,
    totalCount: controls.length,
    isLoading: false,
    error: null,
    ...overrides,
  };
}

async function renderCalendar(language: 'es' | 'en' = 'es') {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    fallbackLng: false,
    defaultNS: 'another-module',
    resources: { en: { '@sihsalus/esm-cred-app': en }, es: { '@sihsalus/esm-cred-app': es } },
    interpolation: { escapeValue: false },
  });
  render(
    <I18nextProvider i18n={i18n}>
      <CredControlsMatrix patientUuid="synthetic-child" />
    </I18nextProvider>,
  );
}

it('groups the 27 controls by the stages of NTS 238', async () => {
  vi.mocked(useCREDSchedule).mockReturnValue(schedule());
  await renderCalendar();
  expect(screen.getAllByRole('heading', { level: 5 }).map(({ textContent }) => textContent)).toEqual([
    'Recién nacido',
    '29 días a 11 meses',
    '1 año',
    '2 a 4 años',
    '5 a 11 años',
  ]);
  expect(screen.getAllByRole('list').map((list) => within(list).getAllByRole('listitem').length)).toEqual([
    3, 7, 4, 6, 7,
  ]);
});

it('shows the attention date of a completed control and a word for every status', async () => {
  vi.mocked(useCREDSchedule).mockReturnValue(schedule());
  await renderCalendar();
  const [first, second, , fourth, fifth] = screen.getAllByRole('listitem');
  expect(first).toHaveTextContent('Antes de 7 días');
  expect(first).toHaveTextContent('13/06/2026');
  expect(first).toHaveTextContent('Realizado');
  expect(second).toHaveTextContent('No realizado');
  expect(fourth).toHaveTextContent('Pendiente');
  expect(fifth).toHaveTextContent('Futuro');
  expect(screen.getByText('1 de 27 realizados')).toBeVisible();
  expect(screen.getByText('2 no realizados')).toBeVisible();
});

it.each([
  ['1 no realizado', 1],
  [undefined, 0],
])('counts missed controls: %s', async (text, missed) => {
  vi.mocked(useCREDSchedule).mockReturnValue(schedule({ overdueControls: schedule().controls.slice(1, 1 + missed) }));
  await renderCalendar();
  const progress = screen.getByText('1 de 27 realizados').parentElement;
  expect(progress?.textContent).toBe(`1 de 27 realizados${text ?? ''}`);
});

it.each(['es', 'en'] as const)('hides the calendar while it loads or fails (%s)', async (language) => {
  const messages = language === 'es' ? es : en;
  vi.mocked(useCREDSchedule).mockReturnValue(schedule({ controls: [], overdueControls: [], isLoading: true }));
  await renderCalendar(language);
  expect(screen.getByRole('progressbar', { name: messages.loadingData })).toBeVisible();
  expect(screen.queryByRole('list')).not.toBeInTheDocument();
  vi.mocked(useCREDSchedule).mockReturnValue(
    schedule({ controls: [], overdueControls: [], error: new Error('Synthetic load failure') }),
  );
  await renderCalendar(language);
  expect(screen.getByRole('heading', { name: messages.credControlsCalendar })).toBeVisible();
  expect(screen.queryByText('Synthetic load failure')).not.toBeInTheDocument();
});
