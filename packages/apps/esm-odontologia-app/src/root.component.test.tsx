import { ExtensionSlot, getDefaultsFromConfigSchema, navigate, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';

import en from '../translations/en.json';
import es from '../translations/es.json';
import { configSchema, type OdontogramConfig } from './config-schema';
import { odontologiaChartPath } from './constants';
import { adultConfig } from './odontogram/config/adultConfig';
import { createEmptyOdontogramData } from './odontogram/types/odontogram';
import OdontologiaDashboard from './odontologia-dashboard/odontologia-dashboard.component';
import OdontologiaRoot from './root.component';
import routes from './routes.json';
import useOdontogramDataStore from './store/odontogramDataStore';

const i18n = createInstance();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t.bind(i18n) }) }));

const config = getDefaultsFromConfigSchema(configSchema) as OdontogramConfig;

beforeAll(async () => {
  await i18n.init({ resources: { en: { translation: en }, es: { translation: es } }, lng: 'es', fallbackLng: false });
});

it.each([
  {
    language: 'en',
    title: 'Dental care',
    notice: 'No patient selected',
    help: 'Search for a patient to open Dental care in their chart.',
  },
  {
    language: 'es',
    title: 'Atención odontológica',
    notice: 'Ningún paciente seleccionado',
    help: 'Busque a un paciente para abrir Atención odontológica en su hoja clínica.',
  },
])('asks for a patient instead of showing an odontogram of nobody in $language', async (labels) => {
  await i18n.changeLanguage(labels.language);
  // What an unsaved odontogram of the last patient leaves in memory.
  const draft = { ...createEmptyOdontogramData(adultConfig), observaciones: 'Synthetic draft of another patient' };
  useOdontogramDataStore.setState({ currentPatientUuid: 'another-patient', data: draft });

  render(<OdontologiaRoot />);

  expect(screen.getByRole('heading', { name: labels.title })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: labels.notice })).toBeInTheDocument();
  expect(screen.getByText(labels.help)).toBeInTheDocument();
  expect(screen.queryByText('18')).not.toBeInTheDocument();
  expect(screen.queryByDisplayValue('Synthetic draft of another patient')).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(openmrsFetch).not.toHaveBeenCalled();
  expect(useOdontogramDataStore.getState().data).toEqual(draft);
});

it('opens Dental care in the chart of the patient found with the shared search', () => {
  render(<OdontologiaRoot />);

  const search = vi.mocked(ExtensionSlot).mock.calls.find(([props]) => props.name === 'patient-search-bar-slot')?.[0];
  const selectPatient = search?.state?.selectPatientAction as (patientUuid: string) => void;
  selectPatient('synthetic-patient');

  expect(navigate).toHaveBeenCalledExactlyOnceWith({
    to: '/openmrs/spa/patient/synthetic-patient/chart/atencion-odontologica',
  });
  const link = routes.extensions.find(({ name }) => name === 'odontologia-dashboard-link');
  expect(link?.meta?.path).toBe(odontologiaChartPath);
});

it('still requests and shows the odontogram of a patient inside the chart', async () => {
  await i18n.changeLanguage('es');
  vi.mocked(useConfig).mockReturnValue(config);
  const { snapshot, recordType } = config.ampathFormPersistence.concepts;
  const data = { ...createEmptyOdontogramData(adultConfig), observaciones: 'Synthetic saved note' };
  const encounter = {
    uuid: 'initial',
    encounterDatetime: '2026-12-01T10:00:00.000-0500',
    obs: [
      { concept: { uuid: snapshot }, value: JSON.stringify(data) },
      { concept: { uuid: recordType }, value: 'base' },
    ],
  };
  vi.mocked(openmrsFetch).mockImplementation(((url: string) =>
    Promise.resolve({
      data: { results: url.includes(config.baseEncounterTypeUuid) ? [encounter] : [] },
    })) as unknown as typeof openmrsFetch);

  render(<OdontologiaDashboard patientUuid="synthetic-patient" />);

  expect(await screen.findByDisplayValue('Synthetic saved note')).toBeInTheDocument();
  expect(screen.getByText('18')).toBeInTheDocument();
  expect(screen.queryByText('Ningún paciente seleccionado')).not.toBeInTheDocument();
  expect(openmrsFetch).toHaveBeenCalledTimes(2);
  for (const [url] of vi.mocked(openmrsFetch).mock.calls) {
    expect(url).toContain('/encounter?patient=synthetic-patient&');
  }
});
