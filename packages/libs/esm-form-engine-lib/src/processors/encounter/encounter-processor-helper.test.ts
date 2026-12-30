import { findPatientsByIdentifier } from '../../api';
import { UnknownEncounterRoleUuid } from '../../constants';
import type { FormContextProps } from '../../provider/form-provider';
import type { OpenmrsEncounter, PatientIdentifier } from '../../types';
import type { FormField } from '../../types/schema';

import { getMutableSessionProps, hasDuplicatePatientIdentifiers, prepareEncounter } from './encounter-processor-helper';

vi.mock('../../api', () => ({
  findPatientsByIdentifier: vi.fn(),
}));

const mockFindPatientsByIdentifier = vi.mocked(findPatientsByIdentifier);

const createSubmissionField = (type: FormField['type'], newValue: unknown): FormField =>
  ({
    type,
    meta: {
      submission: {
        newValue,
      },
    },
  }) as FormField;

const createFormContext = (overrides: Partial<FormContextProps> = {}): FormContextProps =>
  ({
    patient: { id: 'patient-uuid' },
    formJson: {
      uuid: 'form-uuid',
      encounterType: 'encounter-type-uuid',
    },
    formFields: [],
    deletedFields: [],
    visit: { uuid: 'visit-uuid' },
    sessionDate: new Date('2024-02-03T10:30:00.000Z'),
    location: { uuid: 'location-uuid' },
    currentProvider: { uuid: 'provider-uuid' },
    customDependencies: {
      defaultEncounterRole: { uuid: 'encounter-role-uuid' },
    },
    ...overrides,
  }) as FormContextProps;

describe('hasDuplicatePatientIdentifiers', () => {
  const patient = { id: 'current-patient-uuid' } as fhir.Patient;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns true when the submission contains the same identifier twice', async () => {
    const identifiers: PatientIdentifier[] = [
      { identifier: 'ABC123', identifierType: 'type-1' },
      { identifier: 'ABC123', identifierType: 'type-1' },
    ];

    await expect(hasDuplicatePatientIdentifiers(patient, identifiers)).resolves.toBe(true);
    expect(mockFindPatientsByIdentifier).not.toHaveBeenCalled();
  });

  it('returns true when another patient already has the same identifier and type', async () => {
    mockFindPatientsByIdentifier.mockResolvedValue([
      {
        uuid: 'other-patient-uuid',
        identifiers: [{ identifier: 'ABC123', identifierType: { uuid: 'type-1' } }],
      },
    ]);

    await expect(
      hasDuplicatePatientIdentifiers(patient, [{ identifier: 'ABC123', identifierType: 'type-1' }]),
    ).resolves.toBe(true);
  });

  it('returns false when the only matching identifier belongs to the current patient', async () => {
    mockFindPatientsByIdentifier.mockResolvedValue([
      {
        uuid: 'current-patient-uuid',
        identifiers: [{ identifier: 'ABC123', identifierType: { uuid: 'type-1' } }],
      },
    ]);

    await expect(
      hasDuplicatePatientIdentifiers(patient, [{ identifier: 'ABC123', identifierType: 'type-1' }]),
    ).resolves.toBe(false);
  });

  it('propagates the error when the duplicate lookup fails', async () => {
    // A failed lookup must NOT be reported as "no duplicate": that would let a
    // transient network error silently skip a blocking identity validation.
    mockFindPatientsByIdentifier.mockRejectedValue(new Error('lookup failed'));

    await expect(
      hasDuplicatePatientIdentifiers(patient, [{ identifier: 'ABC123', identifierType: 'type-1' }]),
    ).rejects.toThrow('lookup failed');
  });
});

describe('getMutableSessionProps', () => {
  it('preserves the selected role when no default role dependencies were initialized', () => {
    const context = createFormContext({
      customDependencies: undefined,
      formFields: [createSubmissionField('encounterRole', 'selected-nursing-role')],
    });

    expect(getMutableSessionProps(context)).toMatchObject({
      encounterRole: 'selected-nursing-role',
      encounterProvider: 'provider-uuid',
      encounterLocation: 'location-uuid',
    });
  });

  it('records the role as unknown when the form does not ask for it and the catalog has no default one', () => {
    expect(getMutableSessionProps(createFormContext({ customDependencies: undefined })).encounterRole).toBe(
      UnknownEncounterRoleUuid,
    );
    expect(getMutableSessionProps(createFormContext({ customDependencies: {} })).encounterRole).toBe(
      UnknownEncounterRoleUuid,
    );
  });

  it('does not default active visits to the client clock when no encounter datetime was submitted', () => {
    const context = createFormContext({
      visit: { uuid: 'active-visit-uuid' } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toBeUndefined();
  });

  it('uses the server-originated visit stop date for stopped visits when no encounter datetime was submitted', () => {
    const visitStopDatetime = '2024-02-03T12:00:00.000Z';
    const context = createFormContext({
      sessionDate: new Date('2024-02-03T10:30:00.000Z'),
      visit: { uuid: 'stopped-visit-uuid', stopDatetime: visitStopDatetime } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toEqual(new Date(visitStopDatetime));
  });

  it('omits an auto-populated current datetime when its field is merely touched', () => {
    const sessionDate = new Date('2024-02-03T10:30:45.000Z');
    const roundedFieldValue = new Date('2024-02-03T10:30:00.000Z');
    const context = createFormContext({
      sessionDate,
      formFields: [createSubmissionField('encounterDatetime', roundedFieldValue)],
      visit: { uuid: 'active-visit-uuid' } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toBeUndefined();
  });

  it('uses an explicitly submitted encounter datetime before visit defaults', () => {
    const submittedEncounterDate = new Date('2024-02-03T09:00:00.000Z');
    const context = createFormContext({
      formFields: [createSubmissionField('encounterDatetime', submittedEncounterDate)],
      formJson: {
        uuid: 'form-uuid',
        encounterType: 'encounter-type-uuid',
        defaultEncounterDatetime: new Date('2024-02-03T08:00:00.000Z'),
      } as never,
      visit: { uuid: 'stopped-visit-uuid', stopDatetime: '2024-02-03T12:00:00.000Z' } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toBe(submittedEncounterDate);
  });

  it('uses a prefilled encounter datetime when the schema has no encounter datetime field', () => {
    const defaultEncounterDatetime = new Date('2024-02-03T09:00:00.000Z');
    const context = createFormContext({
      formJson: {
        uuid: 'form-uuid',
        encounterType: 'encounter-type-uuid',
        defaultEncounterDatetime,
      } as never,
      visit: { uuid: 'active-visit-uuid' } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toBe(defaultEncounterDatetime);
  });

  it('preserves the existing encounter datetime before a prefilled default while editing', () => {
    const existingEncounterDatetime = '2024-02-03T07:00:00.000Z';
    const context = createFormContext({
      domainObjectValue: { encounterDatetime: existingEncounterDatetime } as never,
      formJson: {
        uuid: 'form-uuid',
        encounterType: 'encounter-type-uuid',
        defaultEncounterDatetime: new Date('2024-02-03T09:00:00.000Z'),
      } as never,
    });

    expect(getMutableSessionProps(context).encounterDate).toEqual(new Date(existingEncounterDatetime));
  });
});

describe('prepareEncounter', () => {
  it('omits encounterDatetime when no safe date is available', async () => {
    const encounter = await prepareEncounter(
      createFormContext(),
      undefined,
      'encounter-role-uuid',
      'provider-uuid',
      'location-uuid',
    );

    expect(encounter.encounterDatetime).toBeUndefined();
  });

  it('includes encounterDatetime when a safe date is provided', async () => {
    const encounterDate = new Date('2024-02-03T10:30:00.000Z');
    const encounter = await prepareEncounter(
      createFormContext(),
      encounterDate,
      'encounter-role-uuid',
      'provider-uuid',
      'location-uuid',
    );

    expect(encounter.encounterDatetime).toBe(encounterDate);
  });

  it('preserves an existing encounter datetime when no new date is submitted', async () => {
    const existingEncounter = {
      uuid: 'encounter-uuid',
      encounterDatetime: new Date('2024-02-02T10:30:00.000Z'),
      encounterProviders: [],
    } as OpenmrsEncounter;

    const encounter = await prepareEncounter(
      createFormContext({ domainObjectValue: existingEncounter as never }),
      undefined,
      'encounter-role-uuid',
      'provider-uuid',
      'location-uuid',
    );

    expect(encounter.encounterDatetime).toBe(existingEncounter.encounterDatetime);
  });
});
