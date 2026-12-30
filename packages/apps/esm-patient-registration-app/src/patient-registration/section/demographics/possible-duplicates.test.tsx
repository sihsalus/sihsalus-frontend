import { getDefaultsFromConfigSchema, openmrsFetch, useConfig, useSession } from '@openmrs/esm-framework';
import { render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';

import { esmPatientRegistrationSchema, type RegistrationConfig } from '../../../config-schema';
import {
  admissionIdentificationStatusAttributeTypeUuid,
  admissionIdentificationStatusConceptUuids,
} from '../../identity/identity-documents';
import type { FormValues } from '../../patient-registration.types';
import { PatientRegistrationContext, type PatientRegistrationContextProps } from '../../patient-registration-context';
import { peruMedicalRecordPatientIdentifierTypeUuid } from '../../peru-registration-config';
import { PossibleDuplicates } from './possible-duplicates.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig<RegistrationConfig>);

const typedPatient = {
  givenName: 'Rosa',
  familyName: 'Quispe',
  familyName2: 'Mamani',
  birthdate: new Date(2019, 4, 14),
} as FormValues;

const registeredPatient = {
  uuid: 'registered-patient',
  identifiers: [
    { identifier: '1000123', identifierType: { uuid: peruMedicalRecordPatientIdentifierTypeUuid } },
    { identifier: '12345678', identifierType: { uuid: 'dni-type' } },
  ],
  person: {
    display: 'ROSA QUISPE MAMANI',
    birthdate: '2019-05-14',
    preferredName: { givenName: 'Rosa', familyName: 'Quispe', familyName2: 'Mamani' },
  },
};

function renderCheck(values: FormValues = typedPatient, context: Partial<PatientRegistrationContextProps> = {}) {
  return render(
    <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
      <PatientRegistrationContext.Provider
        value={{ inEditMode: false, isOffline: false, values, ...context } as PatientRegistrationContextProps}
      >
        <PossibleDuplicates />
      </PatientRegistrationContext.Provider>
    </SWRConfig>,
  );
}

describe('PossibleDuplicates', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(esmPatientRegistrationSchema));
    vi.mocked(useSession).mockReturnValue({ user: { privileges: [] } } as never);
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [registeredPatient] } } as never);
  });

  it('shows similar patients with what is needed to recognize them', async () => {
    renderCheck();

    const patient = await screen.findByRole('listitem');
    expect(screen.getByRole('status')).toHaveTextContent(/similar patients are already registered/i);
    expect(patient).toHaveTextContent('Rosa Quispe Mamani');
    expect(patient).toHaveTextContent('Record 1000123');
    expect(patient).not.toHaveTextContent('12345678');

    const link = within(patient).getByRole('link', { name: 'Open Rosa Quispe Mamani in a new tab' });
    expect(link).toHaveAttribute('href', expect.stringMatching(/\/search\?query=1000123$/));
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('opens the chart for those who have access to it', async () => {
    vi.mocked(useSession).mockReturnValue({ user: { privileges: [{ display: 'app:hoja.clinica' }] } } as never);
    renderCheck();

    expect(await screen.findByRole('link')).toHaveAttribute(
      'href',
      expect.stringContaining('/patient/registered-patient/chart'),
    );
  });

  it('says nothing when the matches are other people', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: { results: [{ ...registeredPatient, person: { ...registeredPatient.person, birthdate: '1980-01-31' } }] },
    } as never);
    renderCheck();

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalled());
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('tells when the check could not be done', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Service unavailable'));
    renderCheck();

    expect(await screen.findByText(/could not check whether there are similar patients/i)).toBeInTheDocument();
  });

  it.each<[string, FormValues, Partial<PatientRegistrationContextProps>]>([
    ['while editing a patient', typedPatient, { inEditMode: true }],
    ['offline', typedPatient, { isOffline: true }],
    ['when the record of a known person is reused', { ...typedPatient, personUuidToPromote: 'person-uuid' }, {}],
    [
      'for an unidentified patient',
      {
        ...typedPatient,
        attributes: {
          [admissionIdentificationStatusAttributeTypeUuid]: admissionIdentificationStatusConceptUuids.pending,
        },
      },
      {},
    ],
  ])('does not search %s', (_case, values, context) => {
    renderCheck(values, context);

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });
});
