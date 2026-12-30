import { getDefaultsFromConfigSchema, useConfig, useSession } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { formattedVitals, mockConceptMetadata, mockConceptUnits, mockCurrentVisit, mockSession } from 'test-utils';
import en from '../../translations/en.json';
import es from '../../translations/es.json';
import fr from '../../translations/fr.json';
import pt from '../../translations/pt.json';
import ptBR from '../../translations/pt_BR.json';
import { useVitalsAndBiometrics } from '../common';
import { type ConfigObject, configSchema } from '../config-schema';
import VitalsHeader from './vitals-header.component';

// The shared stub draws the text of the component. These tests need the text of the translations.
vi.mock('react-i18next', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('react-i18next');
});
vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  useVisitOrOfflineVisit: vi.fn(() => ({ currentVisit: mockCurrentVisit })),
}));
vi.mock('../common', async () => ({
  ...(await vi.importActual('../common')),
  useVitalsConceptMetadata: vi.fn(() => ({
    data: mockConceptUnits,
    conceptMetadata: mockConceptMetadata,
    isLoading: false,
  })),
  useVitalsAndBiometrics: vi.fn(),
}));

const now = new Date('2026-12-30T15:00:00.000Z');
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
const catalogs = { en, es, fr, pt, pt_BR: ptBR };

function setOverdueThreshold(vitalsOverdueThresholdHours?: number) {
  const config = getDefaultsFromConfigSchema(configSchema) as ConfigObject;
  vi.mocked(useConfig).mockReturnValue(
    vitalsOverdueThresholdHours == null
      ? config
      : { ...config, vitals: { ...config.vitals, vitalsOverdueThresholdHours } },
  );
}

async function renderVitalsTaken(ago: number, language: keyof typeof catalogs) {
  vi.mocked(useVitalsAndBiometrics).mockReturnValue({
    data: [{ ...formattedVitals[0], date: new Date(now.getTime() - ago).toISOString() }],
  } as ReturnType<typeof useVitalsAndBiometrics>);
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    fallbackLng: false,
    resources: { [language]: { translation: catalogs[language] } },
    interpolation: { escapeValue: false },
  });

  return render(
    <I18nextProvider i18n={i18n}>
      <VitalsHeader patientUuid="synthetic-patient" />
    </I18nextProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ['Date'] });
  setOverdueThreshold(0.5);
  vi.mocked(useSession).mockReturnValue(mockSession.data as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('The age of the vital signs', () => {
  it.each([
    { taken: '45 minutes', ago: 45 * minute, age: 'menos de 1 hora de antigüedad' },
    { taken: '1 hour', ago: hour, age: '1 hora de antigüedad' },
    { taken: '11 hours', ago: 11 * hour, age: '11 horas de antigüedad' },
    { taken: '13 hours', ago: 13 * hour, age: '13 horas de antigüedad' },
    { taken: '23 hours 59 minutes', ago: 23 * hour + 59 * minute, age: '23 horas de antigüedad' },
    { taken: '24 hours', ago: 24 * hour, age: '1 día de antigüedad' },
    { taken: '36 hours', ago: 36 * hour, age: '1 día de antigüedad' },
    { taken: '47 hours', ago: 47 * hour, age: '1 día de antigüedad' },
    { taken: '5 days', ago: 5 * day, age: '5 días de antigüedad' },
    { taken: '6 days 12 hours', ago: 6 * day + 12 * hour, age: '6 días de antigüedad' },
    { taken: '8 days', ago: 8 * day, age: 'más de una semana de antigüedad' },
  ])('counts only the whole hours or days that have passed: $taken', async ({ ago, age }) => {
    const { container } = await renderVitalsTaken(ago, 'es');

    expect(container).toHaveTextContent(`Estos signos vitales tienen ${age}`);
  });

  it.each([
    { language: 'en', ago: 45 * minute, message: 'These vitals are less than 1 hour old' },
    { language: 'en', ago: hour, message: 'These vitals are 1 hour old' },
    { language: 'en', ago: 13 * hour, message: 'These vitals are 13 hours old' },
    { language: 'en', ago: day, message: 'These vitals are 1 day old' },
    { language: 'en', ago: 5 * day, message: 'These vitals are 5 days old' },
    { language: 'fr', ago: 45 * minute, message: 'Ces signes vitaux datent de moins de 1 heure' },
    { language: 'fr', ago: hour, message: 'Ces signes vitaux datent de 1 heure' },
    { language: 'fr', ago: 13 * hour, message: 'Ces signes vitaux datent de 13 heures' },
    { language: 'fr', ago: day, message: 'Ces signes vitaux datent de 1 jour' },
    { language: 'fr', ago: 5 * day, message: 'Ces signes vitaux datent de 5 jours' },
    { language: 'pt', ago: 45 * minute, message: 'Estes sinais vitais são de há menos de 1 hora' },
    { language: 'pt', ago: hour, message: 'Estes sinais vitais são de há 1 hora' },
    { language: 'pt', ago: 13 * hour, message: 'Estes sinais vitais são de há 13 horas' },
    { language: 'pt', ago: day, message: 'Estes sinais vitais são de há 1 dia' },
    { language: 'pt', ago: 5 * day, message: 'Estes sinais vitais são de há 5 dias' },
    { language: 'pt_BR', ago: 45 * minute, message: 'Estes sinais vitais foram aferidos há menos de 1 hora' },
    { language: 'pt_BR', ago: hour, message: 'Estes sinais vitais foram aferidos há 1 hora' },
    { language: 'pt_BR', ago: 13 * hour, message: 'Estes sinais vitais foram aferidos há 13 horas' },
    { language: 'pt_BR', ago: day, message: 'Estes sinais vitais foram aferidos há 1 dia' },
    { language: 'pt_BR', ago: 5 * day, message: 'Estes sinais vitais foram aferidos há 5 dias' },
  ] as const)('is written in $language with its singular and plural: $message', async ({ language, ago, message }) => {
    await renderVitalsTaken(ago, language);

    // The whole text of the tag, so that "1 dia" does not pass for "1 dias".
    expect(screen.getByText((_, element) => element?.className === 'overdueIndicator')).toHaveTextContent(
      new RegExp(`^${message}$`),
    );
  });

  it('appears in red from the configured 12 hours, not before', async () => {
    setOverdueThreshold();

    const { unmount } = await renderVitalsTaken(12 * hour - minute, 'es');
    expect(screen.queryByText(/Estos signos vitales tienen/)).not.toBeInTheDocument();
    unmount();

    await renderVitalsTaken(12 * hour, 'es');
    expect(screen.getByText(/Estos signos vitales tienen/).closest('.cds--tag')).toHaveClass('cds--tag--red');
  });
});
