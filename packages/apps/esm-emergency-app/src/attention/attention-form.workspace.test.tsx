import {
  getUserFacingErrorMessage,
  navigate,
  showSnackbar,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  DECEASED_PATIENT_OPERATION_BLOCKED,
  type DiagnosisConcept,
  fetchDiagnosisConceptsByName,
} from '@openmrs/esm-patient-common-lib';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { mockSessionDataResponse, renderWithSwr } from 'test-utils';
import { mockConfig, mockQueueEntry } from '../../test-utils/queue-entry';
import type { Config } from '../config-schema';
import { WORKSPACES } from '../constants';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import {
  recordExit,
  saveAttentionNote,
  UnconfirmedNoteError,
  useAttentionNotes,
  VisitEndedError,
} from './attention.resource';
import AttentionFormWorkspace from './attention-form.workspace';
import type { AttentionNote, NewNoteEncounter, NoteDiagnosis, NoteText } from './attention-note';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('./attention.resource', async () => ({
  ...(await vi.importActual('./attention.resource')),
  recordExit: vi.fn(),
  saveAttentionNote: vi.fn(),
  useAttentionNotes: vi.fn(),
}));
vi.mock('../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../resources/emergency.resource')),
  useMutateEmergencyQueueEntries: () => ({ mutateEmergencyQueueEntries: refresh }),
}));
vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  fetchDiagnosisConceptsByName: vi.fn(),
}));

const mockSaveAttentionNote = vi.mocked(saveAttentionNote);
const mockRecordExit = vi.mocked(recordExit);
const { concepts, exitConditions } = mockConfig.attentionEncounter;

const patient = mockQueueEntry('ANA QUISPE', { priorityComment: 'Dolor de pecho', stage: 'inAttention' });
const pneumonia: NoteDiagnosis = { conceptUuid: 'pneumonia', code: 'J189', name: 'Neumonía', type: 'presumptive' };
const firstNote: AttentionNote = {
  uuid: 'first note',
  authors: ['Rosa Quispe'],
  datetime: '2026-12-23T14:00:00.000+0000',
  diagnoses: [pneumonia],
  texts: { treatment: 'Oxígeno por cánula' },
};

const closeWorkspace = vi.fn();
const launchChildWorkspace = vi.fn();
const readNotes = vi.fn();

function mockNotes(notes?: Array<AttentionNote>) {
  vi.mocked(useAttentionNotes).mockReturnValue({
    data: notes,
    error: notes ? undefined : new Error('synthetic failure'),
    mutate: readNotes,
  } as unknown as ReturnType<typeof useAttentionNotes>);
}

function mockPrivileges({ canCodeDiagnoses = true } = {}) {
  vi.mocked(userHasAccess).mockImplementation((privilege) => canCodeDiagnoses || privilege !== 'Edit Diagnoses');
}

function getForm(queueEntry: EmergencyQueueEntry) {
  const props = { closeWorkspace, launchChildWorkspace, workspaceProps: { queueEntry } };
  return <AttentionFormWorkspace {...(props as unknown as ComponentProps<typeof AttentionFormWorkspace>)} />;
}
const renderForm = (queueEntry = patient) => renderWithSwr(getForm(queueEntry));

const getField = (name: string) => screen.getByRole('textbox', { name });
const write = (name: string, value: string) => fireEvent.change(getField(name), { target: { value } });
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const leave = () => fireEvent.click(screen.getByRole('radio', { name: 'Sale de emergencia' }));

async function chooseDiagnosis(search: string, name: string) {
  write('Buscar diagnóstico', search);
  fireEvent.click(await screen.findByRole('button', { name }));
}

const catalog: Array<DiagnosisConcept> = [
  { uuid: 'pneumonia', display: 'NEUMONÍA', names: [{ display: 'J189', conceptNameType: 'SHORT' }] },
  { uuid: 'bronchitis', display: 'BRONQUITIS AGUDA', names: [{ display: 'J209', conceptNameType: 'SHORT' }] },
];

async function writeFirstNote() {
  write('Tiempo de enfermedad', '3 días');
  write('Signos y síntomas principales', 'Tos y fiebre');
  write('Antecedentes', 'Niega');
  write('Examen físico', 'Crepitantes en la base derecha');
  write('Tratamiento', 'Amoxicilina');
  await chooseDiagnosis('neumo', 'J189 - Neumonía');
}

const getSavedNote = () => mockSaveAttentionNote.mock.lastCall?.[0] as NewNoteEncounter;
const getSavedText = (name: NoteText) =>
  getSavedNote().obs.find(({ concept }) => concept === concepts[`${name}Uuid` as const])?.value;
const getSavedCondition = () => getSavedNote().obs.find(({ concept }) => concept === exitConditions.conceptUuid)?.value;

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
  vi.mocked(useSession).mockReturnValue(mockSessionDataResponse.data);
  vi.mocked(fetchDiagnosisConceptsByName).mockResolvedValue(catalog);
  mockPrivileges();
  mockNotes([]);
  mockSaveAttentionNote.mockReset();
  mockRecordExit.mockReset();
});

describe('the first note', () => {
  it('asks for what the standard requires', async () => {
    renderForm();
    expect(screen.getByRole('heading', { name: 'Atención de emergencia' })).toBeInTheDocument();
    expect(getField('Motivo de consulta')).toHaveValue('Dolor de pecho');
    press('Guardar nota');

    expect(await screen.findByText('Escriba el tiempo de enfermedad.')).toBeInTheDocument();
    for (const notice of [
      'Escriba los signos y síntomas.',
      'Escriba los antecedentes.',
      'Escriba el examen físico.',
      'Elija al menos un diagnóstico.',
      'Escriba el tratamiento.',
    ]) {
      expect(screen.getByText(notice)).toBeInTheDocument();
    }
    expect(getField('Relato cronológico (opcional)')).not.toBeInvalid();
    expect(mockSaveAttentionNote).not.toHaveBeenCalled();
  });

  it('is saved under the name of the professional, and the patient stays in the service', async () => {
    renderForm();
    await writeFirstNote();
    press('Guardar nota');

    await waitFor(() =>
      expect(closeWorkspace).toHaveBeenCalledWith({ closeWindow: true, discardUnsavedChanges: true }),
    );
    expect(getSavedNote()).toMatchObject({
      patient: patient.patient.uuid,
      visit: patient.visit.uuid,
      diagnoses: [{ certainty: 'PROVISIONAL', diagnosis: { coded: 'pneumonia' }, rank: 1 }],
      encounterProviders: [{ provider: mockSessionDataResponse.data.currentProvider.uuid }],
    });
    expect(getSavedText('visitReason')).toBe('Dolor de pecho');
    expect(getSavedText('history')).toBe('Niega');
    expect(getSavedText('destination')).toBeUndefined();
    expect(mockRecordExit).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Nota guardada' }));
  });

  it('says under whose name it will be saved', () => {
    const { user, ...session } = mockSessionDataResponse.data;
    // The server ends some names with a blank.
    const person = { ...user.person, display: 'ROSA CANAYO ' };
    vi.mocked(useSession).mockReturnValue({ ...session, user: { ...user, person } });
    renderForm();
    expect(screen.getByText('Se guardará a nombre de ROSA CANAYO.')).toBeInTheDocument();
  });

  it('has the diagnosis in words for whoever cannot code it', async () => {
    mockPrivileges({ canCodeDiagnoses: false });
    renderForm();
    expect(screen.queryByRole('textbox', { name: 'Buscar diagnóstico' })).not.toBeInTheDocument();
    press('Guardar nota');
    expect(await screen.findByText('Escriba el diagnóstico.')).toBeInTheDocument();
  });
});

describe('the diagnoses', () => {
  const getChosen = () => within(screen.getByRole('list', { name: 'Diagnósticos elegidos' })).getAllByRole('listitem');

  it('are chosen from the catalog, with their type and the main one first', async () => {
    renderForm();
    await writeFirstNote();
    await chooseDiagnosis('bronq', 'J209 - Bronquitis aguda');
    choose('Tipo de diagnóstico: Bronquitis aguda', 'definitive');
    press('Hacer principal: Bronquitis aguda');
    expect(getChosen()[0]).toHaveTextContent('J209 - Bronquitis aguda');
    press('Guardar nota');

    await waitFor(() => expect(mockSaveAttentionNote).toHaveBeenCalledOnce());
    expect(getSavedNote().diagnoses).toEqual([
      expect.objectContaining({ certainty: 'CONFIRMED', diagnosis: { coded: 'bronchitis' }, rank: 1 }),
      expect.objectContaining({ certainty: 'PROVISIONAL', diagnosis: { coded: 'pneumonia' }, rank: 2 }),
    ]);
  });

  it('are not offered twice, and can be removed', async () => {
    renderForm();
    await chooseDiagnosis('neumo', 'J189 - Neumonía');
    write('Buscar diagnóstico', 'neumo');
    expect(await screen.findByRole('button', { name: 'J209 - Bronquitis aguda' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'J189 - Neumonía' })).not.toBeInTheDocument();

    press('Quitar: Neumonía');
    expect(screen.queryByRole('list', { name: 'Diagnósticos elegidos' })).not.toBeInTheDocument();
  });

  it.each([
    ['there are none', () => Promise.resolve([]), /No se encontró/],
    ['the search fails', () => Promise.reject(new Error('synthetic failure')), 'No se pudo buscar. Intente otra vez.'],
  ])('say it when %s', async (_case, search, message) => {
    vi.mocked(fetchDiagnosisConceptsByName).mockImplementation(search);
    renderForm();
    write('Buscar diagnóstico', 'neumo');
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});

describe('an evolution note', () => {
  beforeEach(() => mockNotes([firstNote]));

  it('shows what was written before and asks for something new', async () => {
    renderForm();
    expect(screen.getByRole('heading', { name: 'Nota de evolución' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rosa Quispe/ })).toBeInTheDocument();
    expect(screen.getByText('Oxígeno por cánula')).toBeInTheDocument();
    expect(screen.getByText('J189 - Neumonía (Presuntivo)')).toBeInTheDocument();

    press('Guardar nota');
    expect(await screen.findByText('Escriba al menos un dato de la evolución.')).toBeInTheDocument();
    expect(mockSaveAttentionNote).not.toHaveBeenCalled();
  });

  it('does not write the same diagnoses again', async () => {
    renderForm();
    write('Apreciación objetiva', 'Menos crepitantes');
    press('Guardar nota');

    await waitFor(() => expect(mockSaveAttentionNote).toHaveBeenCalledOnce());
    expect(getSavedNote().diagnoses).toBeUndefined();
    expect(getSavedNote().obs).toEqual([{ concept: concepts.objectiveUuid, value: 'Menos crepitantes' }]);
  });

  it('is enough to record that a diagnosis is now definitive', async () => {
    renderForm();
    choose('Tipo de diagnóstico: Neumonía', 'definitive');
    press('Guardar nota');

    await waitFor(() => expect(mockSaveAttentionNote).toHaveBeenCalledOnce());
    expect(getSavedNote().diagnoses).toEqual([expect.objectContaining({ certainty: 'CONFIRMED' })]);
  });

  it('can be written even if the previous ones cannot be read', async () => {
    mockNotes(undefined);
    const attended = {
      ...patient,
      visit: {
        ...patient.visit,
        encounters: [
          { uuid: 'note', encounterType: { uuid: mockConfig.attentionEncounter.encounterTypeUuid }, voided: false },
        ],
      },
    };
    renderForm(attended);
    expect(screen.getByRole('heading', { name: 'Nota de evolución' })).toBeInTheDocument();
    expect(screen.getByText('No se pudieron leer las notas anteriores.')).toBeInTheDocument();
    press('Reintentar');
    expect(readNotes).toHaveBeenCalledOnce();

    write('Apreciación subjetiva', 'Refiere menos dolor');
    press('Guardar nota');
    await waitFor(() => expect(getSavedText('subjective')).toBe('Refiere menos dolor'));
  });
});

describe('the exit', () => {
  beforeEach(() => mockNotes([firstNote]));

  const saveExit = async () => {
    press('Guardar y dar salida');
    await waitFor(() => expect(mockRecordExit).toHaveBeenCalledOnce());
  };

  it('asks where the patient goes and, at discharge, how they are and what they have to do', async () => {
    renderForm();
    leave();
    press('Guardar y dar salida');
    expect(await screen.findByText('Elija el destino.')).toBeInTheDocument();

    choose('Destino', 'discharge');
    press('Guardar y dar salida');
    expect(await screen.findByText('Elija la condición.')).toBeInTheDocument();
    expect(screen.getByText('Escriba las indicaciones de alta.')).toBeInTheDocument();
    expect(mockSaveAttentionNote).not.toHaveBeenCalled();

    choose('Condición al salir', 'improved');
    write('Indicaciones de alta', 'Control en 48 horas');
    await saveExit();
    expect(getSavedText('destination')).toBe('Alta médica');
    expect(getSavedText('dischargeInstructions')).toBe('Control en 48 horas');
    expect(getSavedCondition()).toBe(exitConditions.improvedUuid);
    expect(mockRecordExit).toHaveBeenCalledWith(patient.visit, mockConfig);
    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ subtitle: 'ANA QUISPE · Alta médica', title: 'Salida registrada' }),
      ),
    );
  });

  it.each([
    ['hospitalization', 'Hospitalización', undefined, 'El ingreso se registra en Hospitalización.'],
    ['surgery', 'Centro quirúrgico', undefined, undefined],
    ['voluntaryDischarge', 'Retiro voluntario', exitConditions.atOwnRequestUuid, /firma la hoja de retiro voluntario/],
    ['escape', 'Fuga', exitConditions.escapedUuid, undefined],
    ['death', 'Fallecimiento', exitConditions.deceasedUuid, /registre el fallecimiento en la historia clínica/],
  ])('records %s with its condition', async (destination, text, condition, hint) => {
    renderForm();
    leave();
    choose('Destino', destination);
    if (hint) expect(screen.getByText(hint)).toBeInTheDocument();
    await saveExit();
    expect(getSavedText('destination')).toBe(text);
    expect(getSavedCondition()).toBe(condition);
  });

  it('to another facility needs its name and the referral form', async () => {
    renderForm();
    leave();
    choose('Destino', 'referral');
    expect(screen.getByRole('link', { name: 'Abrir la hoja de referencia' })).toHaveAttribute(
      'href',
      `/openmrs/spa/patient/${patient.patient.uuid}/chart/consulta-externa?tab=referral`,
    );
    press('Guardar y dar salida');
    expect(await screen.findByText('Escriba el establecimiento.')).toBeInTheDocument();

    write('Establecimiento de destino', 'Hospital Regional');
    await saveExit();
    expect(getSavedText('referralFacility')).toBe('Hospital Regional');
    expect(getSavedCondition()).toBe(exitConditions.referredUuid);
  });

  it('by death leads to the chart, where the death is recorded', async () => {
    renderForm();
    leave();
    choose('Destino', 'death');
    await saveExit();
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledOnce());
    vi.mocked(showSnackbar).mock.lastCall[0].onActionButtonClick();
    expect(navigate).toHaveBeenCalledWith({
      to: `/openmrs/spa/patient/${patient.patient.uuid}/chart/Patient%20Summary`,
    });
  });
});

describe('when something fails', () => {
  beforeEach(() => mockNotes([firstNote]));

  const writeEvolution = () => write('Apreciación subjetiva', 'Refiere menos dolor');

  it.each([
    ['the server rejects the note', new Error('private server detail'), /La nota no se guardó. Su texto sigue aquí/],
    ['the visit has ended', new VisitEndedError(), /Otra persona ya dio salida a este paciente/],
  ])('keeps the text and lets correct it when %s', async (_case, failure, notice) => {
    mockSaveAttentionNote.mockRejectedValueOnce(failure);
    renderForm();
    writeEvolution();
    press('Guardar nota');

    expect((await screen.findByText(notice)).closest('[role="alert"]')).toBeInTheDocument();
    expect(screen.queryByText(/private server detail/)).not.toBeInTheDocument();
    expect(getField('Apreciación subjetiva')).toHaveValue('Refiere menos dolor');
    expect(getField('Apreciación subjetiva')).not.toHaveAttribute('readonly');
    expect(closeWorkspace).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();

    const rejectedNote = getSavedNote();
    write('Apreciación subjetiva', 'Ya no refiere dolor');
    press('Guardar nota');
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledOnce());
    expect(getSavedText('subjective')).toBe('Ya no refiere dolor');
    expect(getSavedNote().uuid).not.toBe(rejectedNote.uuid);
  });

  it('says that the patient is recorded as deceased', async () => {
    mockSaveAttentionNote.mockRejectedValue(
      Object.assign(new Error('deceased'), { code: DECEASED_PATIENT_OPERATION_BLOCKED }),
    );
    renderForm();
    writeEvolution();
    press('Guardar nota');
    // The mock of the framework always gives the general message: this checks which ones the real one can choose.
    await waitFor(() => expect(getUserFacingErrorMessage).toHaveBeenCalledOnce());
    expect(vi.mocked(getUserFacingErrorMessage).mock.lastCall[2].codeMessages).toEqual({
      [DECEASED_PATIENT_OPERATION_BLOCKED]: expect.stringContaining('El paciente figura como fallecido'),
    });
  });

  it('tries the same note again when nobody knows whether it was saved', async () => {
    mockSaveAttentionNote.mockRejectedValueOnce(new UnconfirmedNoteError());
    renderForm();
    writeEvolution();
    press('Guardar nota');
    expect(await screen.findByText(/no se sabe si la nota se guardó/)).toBeInTheDocument();
    expect(getField('Apreciación subjetiva')).toHaveAttribute('readonly');

    const [note] = mockSaveAttentionNote.mock.lastCall;
    press('Reintentar');
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledOnce());
    expect(mockSaveAttentionNote).toHaveBeenLastCalledWith(note, true);
  });

  it('only records the exit again when the note is already saved', async () => {
    mockRecordExit.mockRejectedValueOnce(new Error('synthetic failure'));
    renderForm();
    leave();
    choose('Destino', 'surgery');
    press('Guardar y dar salida');
    expect(await screen.findByText(/La nota se guardó, pero el paciente sigue en la lista/)).toBeInTheDocument();

    press('Reintentar salida');
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledOnce());
    expect(mockSaveAttentionNote).toHaveBeenCalledOnce();
    expect(mockRecordExit).toHaveBeenCalledTimes(2);
  });

  it('waits for the previous notes before showing the form', () => {
    vi.mocked(useAttentionNotes).mockReturnValue({} as ReturnType<typeof useAttentionNotes>);
    const { rerender } = renderForm();
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    rerender(getForm({ ...patient, visit: undefined }));
    expect(screen.getByText('No se encontró una consulta activa para este paciente')).toBeInTheDocument();
  });

  it('does not let save a note without a professional', () => {
    vi.mocked(useSession).mockReturnValue({ ...mockSessionDataResponse.data, currentProvider: undefined });
    renderForm();
    expect(screen.getByText(/Su usuario no está vinculado a un profesional de salud/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeDisabled();
  });
});

it('opens the vital signs, with the Glasgow scale, on top of the note', () => {
  renderForm();
  press('Registrar signos vitales');
  expect(launchChildWorkspace).toHaveBeenCalledWith(WORKSPACES.ATTENTION_VITALS_FORM, {
    locationUuid: mockConfig.emergencyLocationUuid,
    patientUuid: patient.patient.uuid,
    showFields: ['glasgowComaScale'],
  });
});

it('never passes to another patient what was written for one', () => {
  const { rerender } = renderForm();
  write('Antecedentes', 'Alergia a la penicilina');
  rerender(getForm(mockQueueEntry('LUIS CANAYO', { priorityComment: 'Fiebre', stage: 'inAttention' })));

  expect(getField('Antecedentes')).toHaveValue('');
  expect(getField('Motivo de consulta')).toHaveValue('Fiebre');
});
