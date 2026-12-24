import { mockConfig } from '../../test-utils/queue-entry';
import {
  formatDiagnosis,
  type NoteContent,
  type NoteDiagnosis,
  type NoteEncounter,
  toAttentionNote,
  toNoteDiagnosis,
  toNoteEncounter,
} from './attention-note';

const { concepts, diagnosisTypes, encounterRoleUuid, encounterTypeUuid, exitConditions } =
  mockConfig.attentionEncounter;

const pneumonia: NoteDiagnosis = {
  conceptUuid: 'pneumonia',
  code: 'J189',
  name: 'Neumonía, no especificada',
  type: 'definitive',
};
const diabetes: NoteDiagnosis = {
  conceptUuid: 'diabetes',
  code: 'E119',
  name: 'Diabetes mellitus tipo 2',
  type: 'repeated',
};

const context = { patientUuid: 'patient', providerUuid: 'provider', visitUuid: 'visit' };
const toEncounter = (content: NoteContent) => toNoteEncounter('note', content, context, mockConfig);

describe('toNoteEncounter', () => {
  it('records who wrote the note, in the emergency service and without a date of its own', () => {
    expect(toEncounter({ diagnoses: [], texts: { subjective: 'Refiere menos dolor' } })).toEqual({
      uuid: 'note',
      patient: 'patient',
      visit: 'visit',
      location: mockConfig.emergencyLocationUuid,
      encounterType: encounterTypeUuid,
      encounterProviders: [{ encounterRole: encounterRoleUuid, provider: 'provider' }],
      obs: [{ concept: concepts.subjectiveUuid, value: 'Refiere menos dolor' }],
    });
  });

  it('writes each text in its concept, without the empty ones', () => {
    const { obs } = toEncounter({
      condition: 'improved',
      diagnoses: [],
      texts: { destination: 'Alta médica', history: '   ', visitReason: ' Fiebre ', workPlan: '' },
    });
    expect(obs).toEqual([
      { concept: concepts.visitReasonUuid, value: 'Fiebre' },
      { concept: concepts.destinationUuid, value: 'Alta médica' },
      { concept: exitConditions.conceptUuid, value: exitConditions.improvedUuid },
    ]);
  });

  it('records the diagnoses, the main one first, with the type that the chart shows', () => {
    const { diagnoses, obs } = toEncounter({ diagnoses: [pneumonia, diabetes], texts: {} });

    expect(diagnoses).toEqual([
      {
        patient: 'patient',
        condition: null,
        diagnosis: { coded: 'pneumonia' },
        certainty: 'CONFIRMED',
        rank: 1,
      },
      {
        patient: 'patient',
        condition: null,
        diagnosis: { coded: 'diabetes' },
        certainty: 'PROVISIONAL',
        rank: 2,
      },
    ]);
    expect(obs).toEqual([
      expect.objectContaining({
        concept: diagnosisTypes.conceptUuid,
        formFieldPath: 'tipo-dx-pneumonia',
        value: diagnosisTypes.definitiveUuid,
      }),
      expect.objectContaining({
        concept: diagnosisTypes.conceptUuid,
        formFieldPath: 'tipo-dx-diabetes',
        value: diagnosisTypes.repeatedUuid,
      }),
    ]);
  });
});

describe('toAttentionNote', () => {
  /** What the server gives back after saving a note. */
  function readBack(content: NoteContent): NoteEncounter {
    const { obs, uuid } = toEncounter(content);
    return {
      uuid,
      encounterDatetime: '2026-12-23T20:10:00.000+0000',
      encounterProviders: [
        { voided: true, provider: { person: { display: 'Somebody else' } } },
        { voided: false, provider: { person: { display: 'Rosa Quispe' } } },
      ],
      obs: obs.map(({ concept, value, ...field }) => ({
        ...field,
        concept: { uuid: concept },
        value: Object.values<string>({ ...diagnosisTypes, ...exitConditions }).includes(value)
          ? { uuid: value }
          : value,
      })),
      // In the order in which the server stores them, which is not the one of their rank.
      diagnoses: content.diagnoses
        .map(({ code, conceptUuid, name }, index) => ({
          diagnosis: {
            coded: { uuid: conceptUuid, display: name, names: [{ display: code, conceptNameType: 'SHORT' }] },
          },
          rank: index + 1,
          voided: false,
        }))
        .reverse(),
    };
  }

  it('reads what was written', () => {
    const content: NoteContent = {
      condition: 'improved',
      diagnoses: [pneumonia, diabetes],
      texts: { destination: 'Alta médica', treatment: 'Amoxicilina' },
    };
    expect(toAttentionNote(readBack(content), mockConfig)).toEqual({
      uuid: 'note',
      authors: ['Rosa Quispe'],
      datetime: '2026-12-23T20:10:00.000+0000',
      ...content,
    });
  });

  it('ignores what was deleted, and does not need the privilege to read diagnoses', () => {
    const { diagnoses, obs, ...encounter } = readBack({ diagnoses: [pneumonia], texts: { treatment: 'Amoxicilina' } });
    const deleted = { ...encounter, obs: obs.map((observation) => ({ ...observation, voided: true })) };

    expect(toAttentionNote(deleted, mockConfig)).toMatchObject({ condition: undefined, diagnoses: [], texts: {} });
    expect(
      toAttentionNote(
        { ...deleted, diagnoses: diagnoses.map((diagnosis) => ({ ...diagnosis, voided: true })) },
        mockConfig,
      ).diagnoses,
    ).toEqual([]);
  });
});

it('names a diagnosis with its code and in lower case', () => {
  const diagnosis = toNoteDiagnosis({
    uuid: 'pneumonia',
    display: 'NEUMONÍA, NO ESPECIFICADA',
    names: [{ display: 'J189', conceptNameType: 'SHORT' }],
  });
  expect(diagnosis).toEqual({ ...pneumonia, type: 'presumptive' });
  expect(formatDiagnosis(diagnosis)).toBe('J189 - Neumonía, no especificada');
  expect(formatDiagnosis({ name: 'Neumonía' })).toBe('Neumonía');
});
