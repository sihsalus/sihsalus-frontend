import type { BedStatus, DispositionType, InpatientAdmission, InpatientRequest, ObsPayload } from '../src/types';

interface Stay {
  at: string;
  ward: string;
}

interface Request {
  at: string;
  by?: string;
  /** What was asked for, among the dispositions of the hospital. */
  disposition: string;
  from: string;
  note?: string;
  ward?: string;
}

interface NoteVersion {
  at: string;
  author: string;
  text: string;
}

interface Note extends NoteVersion {
  /** Notes of the ward can be changed from it; those of a consultation cannot. */
  type?: string;
  uuid: string;
  /** What it said before, from the last text to the first. */
  versions?: Array<NoteVersion>;
}

export interface Person {
  bed?: number;
  birthdate: string;
  gender: 'F' | 'M';
  identifier: string;
  name: string;
  notes?: Array<Note>;
  pendingOrders?: number;
  request?: Request;
  /** The wards where they have been since they were admitted, from the first one to where they are now. */
  stays?: Array<Stay>;
  uuid: string;
  /** Nobody can be admitted without it. */
  visit?: { place: string; start: string; uuid: string };
}

interface Bed {
  id: number;
  number: string;
  status?: BedStatus;
  ward: string;
}

export interface Hospital {
  beds: Array<Bed>;
  dispositions: Array<{ concept: string; name: string; type: DispositionType; uuid: string }>;
  families: Array<{ child: string; mother: string }>;
  /** Without the concepts that say where a patient goes, EMRAPI can list neither the requests nor who is admitted. */
  hasDispositionConcepts: boolean;
  people: Array<Person>;
  /** What every ward is a part of. */
  service: { display: string; uuid: string } | null;
  wards: Array<{ display: string; uuid: string }>;
}

type Body = { [key: string]: any };

const millisecondsOfAYear = 365.25 * 24 * 3_600_000;

export const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

export const concepts = {
  admissionWard: 'admission-ward-concept',
  decision: 'decision-concept',
  denied: 'denied-concept',
  disposition: 'disposition-concept',
  dispositionSet: 'disposition-set-concept',
  note: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  transferWard: 'transfer-ward-concept',
};

export const encounterTypes = {
  admission: 'admission-type',
  bedAssignment: 'bed-assignment-type',
  cancelledRequest: 'cancelled-request-type',
  exit: 'exit-type',
  note: 'note-type',
  request: 'request-type',
  transfer: 'transfer-type',
};

/** Five people of whom the ward of medicine has to know something, and one of whom it does not. */
const getSyntheticHospital = (): Hospital => ({
  beds: [
    { id: 1, number: 'M-01', ward: 'medicine' },
    { id: 2, number: 'M-02', ward: 'medicine' },
    { id: 3, number: 'M-03', status: 'CLEANING', ward: 'medicine' },
    { id: 10, number: 'M-10', ward: 'medicine' },
    { id: 21, number: 'S-01', ward: 'surgery' },
    { id: 22, number: 'S-02', ward: 'surgery' },
  ],
  dispositions: [
    { uuid: 'admit', concept: 'admit-concept', name: 'Admit', type: 'ADMIT' },
    { uuid: 'transfer', concept: 'transfer-concept', name: 'Transfer', type: 'TRANSFER' },
    { uuid: 'recovered', concept: 'recovered-concept', name: 'Recovered', type: 'DISCHARGE' },
    { uuid: 'referred', concept: 'referred-concept', name: 'Referred', type: 'DISCHARGE' },
  ],
  families: [],
  hasDispositionConcepts: true,
  people: [
    {
      uuid: 'juan',
      bed: 1,
      birthdate: '1980-05-10',
      gender: 'M',
      identifier: '10000001',
      name: 'Juan Vega',
      pendingOrders: 2,
      stays: [{ at: hoursAgo(50), ward: 'medicine' }],
      visit: { place: 'Outpatients', start: hoursAgo(60), uuid: 'visit-juan' },
    },
    {
      uuid: 'luis',
      birthdate: '1975-01-20',
      gender: 'M',
      identifier: '10000002',
      name: 'Luis Soto',
      request: { at: hoursAgo(1), disposition: 'transfer', from: 'Medicine', ward: 'surgery' },
      stays: [
        { at: hoursAgo(100), ward: 'surgery' },
        { at: hoursAgo(3), ward: 'medicine' },
      ],
      visit: { place: 'Emergency', start: hoursAgo(101), uuid: 'visit-luis' },
    },
    // Somebody gave them a bed of the ward without admitting them.
    {
      uuid: 'rosa',
      bed: 2,
      birthdate: '1990-03-15',
      gender: 'F',
      identifier: '10000003',
      name: 'Rosa Díaz',
      visit: { place: 'Outpatients', start: hoursAgo(5), uuid: 'visit-rosa' },
    },
    {
      uuid: 'elena',
      birthdate: '2001-09-30',
      gender: 'F',
      identifier: '10000004',
      name: 'Elena Ríos',
      request: {
        at: hoursAgo(2),
        by: 'Carmen Flores',
        disposition: 'admit',
        from: 'Emergency',
        note: 'Needs oxygen & fluids',
        ward: 'medicine',
      },
      visit: { place: 'Emergency', start: hoursAgo(6), uuid: 'visit-elena' },
    },
    {
      uuid: 'pedro',
      bed: 21,
      birthdate: '1968-12-01',
      gender: 'M',
      identifier: '10000005',
      name: 'Pedro Luna',
      request: { at: hoursAgo(4), disposition: 'transfer', from: 'Surgery', ward: 'medicine' },
      stays: [{ at: hoursAgo(70), ward: 'surgery' }],
      visit: { place: 'Emergency', start: hoursAgo(72), uuid: 'visit-pedro' },
    },
    { uuid: 'marta', birthdate: '1999-07-07', gender: 'F', identifier: '10000006', name: 'Marta Paz' },
  ],
  service: { uuid: 'hospitalization', display: 'Hospitalization' },
  wards: [
    { uuid: 'medicine', display: 'Medicine' },
    { uuid: 'surgery', display: 'Surgery' },
    { uuid: 'isolation', display: 'Isolation' },
  ],
});

/**
 * A hospital in memory that answers what the REST, bed management and EMRAPI modules do, also when they fail: EMRAPI
 * sends its own failures as a good answer, with the exception instead of the list.
 */
export function openHospital(changes: Partial<Hospital> = {}) {
  const hospital: Hospital = structuredClone({ ...getSyntheticHospital(), ...changes });
  /** What cannot be read for now: 'admissions', 'beds', 'configuration', 'families', 'notes', 'requests' or 'wards'. */
  const broken = new Set<string>();
  /** The resources that do not accept any change for now. */
  const refused = new Set<string>();
  const sent: Array<{ body?: Body; request: string }> = [];
  let saved = 0;

  const findPerson = (uuid: string) => hospital.people.find((person) => person.uuid === uuid);
  const findWard = (uuid: string) => hospital.wards.find((ward) => ward.uuid === uuid);
  const getStay = ({ stays = [] }: Person) => stays[stays.length - 1];

  const readPatient = ({ birthdate, gender, identifier, name, uuid }: Person) => ({
    uuid,
    display: `${identifier} - ${name}`,
    identifiers: [{ uuid: `${uuid}-id`, identifier, identifierType: { uuid: 'national-id', name: 'DNI' } }],
    person: {
      uuid,
      age: Math.floor((Date.now() - Date.parse(birthdate)) / millisecondsOfAYear),
      birthdate,
      display: name,
      gender,
      preferredName: { display: name },
    },
  });

  const readVisit = ({ visit }: Person) =>
    visit
      ? { uuid: visit.uuid, location: { uuid: visit.place, display: visit.place }, startDatetime: visit.start }
      : null;

  const readRequest = (person: Person) => {
    const { at, by, disposition, from, note, ward } = person.request;
    const { concept, name, type } = hospital.dispositions.find(({ uuid }) => uuid === disposition);

    return {
      disposition: { uuid: concept, display: name },
      dispositionEncounter: {
        uuid: `${person.uuid}-request`,
        encounterDatetime: at,
        encounterProviders: by ? [{ provider: { display: `d.emergency - ${by}`, person: { display: by } } }] : [],
        location: { uuid: from, display: from },
      },
      dispositionLocation: findWard(ward) ?? null,
      dispositionObsGroup: {
        groupMembers: note ? [{ concept: { uuid: concepts.note }, value: note }] : [],
      },
      dispositionType: type,
      patient: readPatient(person),
      visit: readVisit(person),
    } as unknown as InpatientRequest;
  };

  const readAdmission = (person: Person) =>
    ({
      currentInpatientLocation: findWard(getStay(person).ward),
      currentInpatientRequest: person.request ? readRequest(person) : null,
      encounterAssigningToCurrentInpatientLocation: {
        encounterDatetime: getStay(person).at,
        location: findWard(getStay(person).ward),
      },
      firstAdmissionOrTransferEncounter: { encounterDatetime: person.stays[0].at },
      patient: readPatient(person),
      visit: readVisit(person),
    }) as unknown as InpatientAdmission;

  const readBeds = (ward: { display: string; uuid: string }) => ({
    bedLayouts: [
      ...hospital.beds
        .filter((bed) => bed.ward === ward.uuid)
        .map(({ id, number, status = 'AVAILABLE' }) => {
          const patients = hospital.people.filter(({ bed }) => bed === id).map(readPatient);

          return {
            bedId: id,
            bedNumber: number,
            bedUuid: `bed-${id}`,
            columnNumber: id,
            location: ward.display,
            patients,
            rowNumber: 1,
            status: patients.length ? 'OCCUPIED' : status,
          };
        }),
      // The position that a bed left.
      { bedId: null, bedNumber: null, bedUuid: null, columnNumber: 99, patients: [], rowNumber: 1, status: null },
    ],
    ward,
  });

  const readNote = (person: Person, { at, author, text, type = encounterTypes.note, uuid, versions = [] }: Note) => {
    // Whoever changes a note does not become its author.
    const first = versions[versions.length - 1] ?? { at, author };

    return {
      uuid,
      encounterDatetime: first.at,
      encounterProviders: [{ provider: { person: { display: first.author } } }],
      encounterType: { uuid: type },
      obs: [
        {
          uuid: `${uuid}-obs`,
          concept: { uuid: concepts.note },
          creator: { person: { display: author } },
          dateCreated: at,
          previousVersions: versions.map((version) => ({
            creator: { person: { display: version.author } },
            dateCreated: version.at,
            value: version.text,
          })),
          value: text,
        },
      ],
      patient: { uuid: person.uuid },
    };
  };

  const configuration = {
    admissionDecisionConcept: { uuid: concepts.decision },
    admissionEncounterType: { uuid: encounterTypes.admission },
    bedAssignmentEncounterType: { uuid: encounterTypes.bedAssignment },
    cancelADTRequestEncounterType: { uuid: encounterTypes.cancelledRequest },
    clinicianEncounterRole: { uuid: 'clinician-role' },
    denyAdmissionConcept: { uuid: concepts.denied },
    dispositionDescriptor: {
      admissionLocationConcept: { uuid: concepts.admissionWard },
      dispositionConcept: { uuid: concepts.disposition },
      dispositionSetConcept: { uuid: concepts.dispositionSet },
      internalTransferLocationConcept: { uuid: concepts.transferWard },
    },
    dispositions: hospital.dispositions.map(({ concept, name, type, uuid }) => ({
      uuid,
      conceptCode: concept,
      name,
      type,
    })),
    exitFromInpatientEncounterType: { uuid: encounterTypes.exit },
    inpatientNoteEncounterType: { uuid: encounterTypes.note },
    transferRequestEncounterType: { uuid: encounterTypes.request },
    transferWithinHospitalEncounterType: { uuid: encounterTypes.transfer },
  };
  const withoutConcepts = {
    admissionDecisionConcept: null,
    denyAdmissionConcept: null,
    dispositionDescriptor: null,
    dispositions: null,
  };

  const failureOfEmrapi = { cause: null, message: 'A concept with a mapping is missing', stackTrace: [] };
  /** Of each patient it also has to say what is requested for them, and it cannot without the concepts of a request. */
  const listOfEmrapi = (part: string, rows: Array<unknown>) =>
    broken.has(part) || (rows.length && !hospital.hasDispositionConcepts) ? failureOfEmrapi : { results: rows };

  const read = (path: string, params: URLSearchParams): unknown => {
    const [resource, uuid] = path.split('/');
    if (uuid && ['admissionLocation', 'location'].includes(resource) && !findWard(uuid)) {
      throw Object.assign(new Error('Synthetic failure'), { response: { status: 404 } });
    }
    const isAskedFor = (person: Person) =>
      params.getAll('patients').some((list) => list.split(',').includes(person.uuid));

    if (path === 'emrapi/configuration') {
      return { ...configuration, ...(hospital.hasDispositionConcepts ? {} : withoutConcepts) };
    }
    if (path === 'emrapi/inpatient/admission') {
      const ward = params.get('currentInpatientLocation');
      return listOfEmrapi(
        'admissions',
        hospital.people
          .filter((person) => person.visit && getStay(person))
          .filter((person) => (ward ? getStay(person).ward === ward : isAskedFor(person)))
          .map(readAdmission),
      );
    }
    if (path === 'emrapi/inpatient/request') {
      const ward = params.get('dispositionLocation');
      if (!hospital.hasDispositionConcepts) {
        return failureOfEmrapi;
      }
      return listOfEmrapi(
        'requests',
        hospital.people
          .filter((person) => person.visit && person.request)
          .filter((person) => (ward ? person.request.ward === ward : isAskedFor(person)))
          .map(readRequest)
          .filter(({ dispositionType }) => dispositionType !== 'DISCHARGE'),
      );
    }
    if (path === 'emrapi/maternal/mothersAndChildren') {
      const asked = [...params.getAll('mother'), ...params.getAll('child')];
      return listOfEmrapi(
        'families',
        hospital.families
          .filter(({ child, mother }) => asked.includes(params.has('mother') ? mother : child))
          .map(({ child, mother }) => ({
            child: readPatient(findPerson(child)),
            childAdmission: getStay(findPerson(child)) ? readAdmission(findPerson(child)) : null,
            mother: readPatient(findPerson(mother)),
            motherAdmission: getStay(findPerson(mother)) ? readAdmission(findPerson(mother)) : null,
          })),
      );
    }

    const person = findPerson(params.get('patient') ?? params.get('patientUuid') ?? uuid);
    return {
      admissionLocation: () =>
        uuid ? readBeds(findWard(uuid)) : { results: hospital.wards.map((ward) => readBeds(ward)) },
      beds: () => ({
        results: hospital.beds
          .filter(({ id }) => id === person.bed)
          .map(({ id, number, ward }) => ({ bedId: id, bedNumber: number, physicalLocation: findWard(ward) })),
      }),
      encounter: () => ({ results: (person.notes ?? []).map((note) => readNote(person, note)) }),
      location: () =>
        uuid
          ? {
              ...findWard(uuid),
              parentLocation: hospital.service,
              tags: [{ uuid: 'tag', display: 'Admission Location' }],
            }
          : { results: hospital.wards },
      obs: () => ({ results: [] }),
      order: () => ({
        results: Array.from({ length: person.pendingOrders ?? 0 }, (_, index) => ({ uuid: `order-${index}` })),
      }),
      patient: () => readPatient(person),
      visit: () => ({ results: person.visit ? [{ ...readVisit(person), stopDatetime: null }] : [] }),
    }[resource]();
  };

  const saveEncounter = ({ encounterType, location, obs = [], patient }: Body) => {
    const person = findPerson(patient);
    const getValue = (concept: string) =>
      (obs as Array<ObsPayload>)
        .flatMap(({ groupMembers, ...item }) => [item, ...(groupMembers ?? [])])
        .find((item) => item.concept === concept)?.value as string | undefined;
    const at = new Date().toISOString();
    saved += 1;

    if (encounterType === encounterTypes.admission || encounterType === encounterTypes.transfer) {
      person.stays = [...(person.stays ?? []), { at, ward: location }];
      delete person.request;
    } else if (encounterType === encounterTypes.exit) {
      delete person.stays;
      delete person.request;
    } else if (encounterType === encounterTypes.cancelledRequest) {
      delete person.request;
    } else if (encounterType === encounterTypes.request) {
      person.request = {
        at,
        disposition: hospital.dispositions.find(({ concept }) => concept === getValue(concepts.disposition))?.uuid,
        from: findWard(location).display,
        note: getValue(concepts.note),
        ward: getValue(concepts.admissionWard) ?? getValue(concepts.transferWard),
      };
    } else if (encounterType === encounterTypes.note) {
      person.notes = [
        { uuid: `saved-${saved}`, at, author: 'Test User', text: getValue(concepts.note) },
        ...(person.notes ?? []),
      ];
    }

    return { uuid: `saved-${saved}` };
  };

  const change = (method: string, resource: string, uuid: string | undefined, params: URLSearchParams, body: Body) => {
    if (resource === 'beds') {
      const isAssigned = method === 'POST';
      if (isAssigned && !body.encounterUuid) {
        throw new Error('A bed is assigned within an encounter');
      }
      if (isAssigned) {
        // Whatever kept it from being ready for a patient is forgotten.
        hospital.beds.find(({ id }) => id === Number(uuid)).status = 'AVAILABLE';
      }
      findPerson(body?.patientUuid ?? params.get('patientUuid')).bed = isAssigned ? Number(uuid) : undefined;
      return {};
    }
    if (resource === 'obs') {
      const note = hospital.people.flatMap(({ notes = [] }) => notes).find((item) => `${item.uuid}-obs` === uuid);
      const { at, author, text } = note;
      Object.assign(note, {
        at: new Date().toISOString(),
        author: 'Test User',
        text: body.value,
        versions: [{ at, author, text }, ...(note.versions ?? [])],
      });
      return {};
    }
    if (method === 'DELETE') {
      for (const person of hospital.people) {
        person.notes = person.notes?.filter((note) => note.uuid !== uuid);
      }
      return null;
    }
    return saveEncounter(body);
  };

  const answer = (address: string, method = 'GET', body?: Body) => {
    const [path, query] = address.replace(/^.*\/ws\/rest\/v1\//, '').split('?');
    const params = new URLSearchParams(query);
    const [resource, uuid] = path.split('/');

    if (method === 'GET') {
      const part = { admissionLocation: 'beds', encounter: 'notes', location: 'wards' }[resource];
      if (broken.has(part) || (path === 'emrapi/configuration' && broken.has('configuration'))) {
        throw new Error('Synthetic failure');
      }
      return structuredClone(read(path, params));
    }

    sent.push({ ...(body ? { body } : {}), request: `${method} ${path}` });
    if (refused.has(resource)) {
      throw new Error('Synthetic failure');
    }
    return change(method, resource, uuid, params, body);
  };

  return { answer, broken, findPerson, hospital, refused, sent };
}
