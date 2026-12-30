import { getDefaultsFromConfigSchema, useConfig, useSession } from '@openmrs/esm-framework';
import { render } from '@testing-library/react';
import dayjs from 'dayjs';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { formattedVitals, mockConceptMetadata, mockConceptUnits, mockCurrentVisit, mockSession } from 'test-utils';
import en from '../../translations/en.json';
import es from '../../translations/es.json';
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

beforeEach(() => {
  const config = getDefaultsFromConfigSchema(configSchema) as ConfigObject;
  vi.mocked(useConfig).mockReturnValue({ ...config, vitals: { ...config.vitals, vitalsOverdueThresholdHours: 1 } });
  vi.mocked(useSession).mockReturnValue(mockSession.data as never);
});

describe('The age of the vital signs', () => {
  it.each([
    { language: 'es', unit: 'hours', amount: 5, message: 'Estos signos vitales tienen 5 horas de antigüedad' },
    { language: 'es', unit: 'days', amount: 1, message: 'Estos signos vitales tienen 1 día de antigüedad' },
    { language: 'es', unit: 'days', amount: 5, message: 'Estos signos vitales tienen 5 días de antigüedad' },
    { language: 'es', unit: 'days', amount: 8, message: 'Estos signos vitales tienen más de una semana de antigüedad' },
    { language: 'en', unit: 'days', amount: 5, message: 'These vitals are 5 days old' },
  ] as const)('is written whole in $language: $amount $unit', async ({ language, unit, amount, message }) => {
    vi.mocked(useVitalsAndBiometrics).mockReturnValue({
      data: [{ ...formattedVitals[0], date: dayjs().subtract(amount, unit).toISOString() }],
    } as ReturnType<typeof useVitalsAndBiometrics>);
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
      lng: language,
      resources: { en: { translation: en }, es: { translation: es } },
      interpolation: { escapeValue: false },
    });

    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <VitalsHeader patientUuid="synthetic-patient" />
      </I18nextProvider>,
    );

    expect(container).toHaveTextContent(message);
  });
});
