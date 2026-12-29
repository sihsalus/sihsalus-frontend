import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { assertFreshPatientIsAlive, DECEASED_PATIENT_OPERATION_BLOCKED } from '@openmrs/esm-patient-common-lib';

import { type QueueEntry } from '../types';
import {
  batchEndQueueEntries,
  endQueueEntry,
  isQueueEntryCommentOnlyChange,
  isQueueEntryTransitionUnchanged,
  QUEUE_ENTRY_TRANSITION_CONFLICT,
  QueueEntryTransitionConflictError,
  transitionQueueEntry,
  undoTransition,
  updateActiveQueueEntry,
} from './queue-entry-actions.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockAssertFreshPatientIsAlive = vi.mocked(assertFreshPatientIsAlive);

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  assertFreshPatientIsAlive: vi.fn(),
}));

beforeEach(() => {
  mockAssertFreshPatientIsAlive.mockResolvedValue({ dead: false, deathDate: null, isDeceased: false });
});

const sourceEntry = {
  uuid: 'source-entry',
  endedAt: null,
  startedAt: '2026-07-14T13:00:00.000Z',
  patient: { uuid: 'patient-uuid' },
  visit: { uuid: 'visit-uuid' },
  queue: { uuid: 'source-queue' },
  status: { uuid: 'waiting-status' },
  priority: { uuid: 'normal-priority' },
  priorityComment: null,
} as unknown as QueueEntry;

const transitionedEntry = {
  ...sourceEntry,
  uuid: 'new-entry',
  startedAt: '2026-07-14T13:15:00.000Z',
  queueComingFrom: { uuid: 'source-queue' },
  queue: { uuid: 'target-queue' },
  status: { uuid: 'in-service-status' },
  priority: { uuid: 'urgent-priority' },
  priorityComment: 'Requires assistance',
} as unknown as QueueEntry;

const sourceEntryWithoutVisit = {
  ...sourceEntry,
  visit: null,
  patient: { uuid: 'patient-uuid' },
} as QueueEntry;

const transitionedEntryWithoutVisit = {
  ...transitionedEntry,
  visit: null,
  patient: sourceEntryWithoutVisit.patient,
} as QueueEntry;

const transitionParams = {
  queueEntryToTransition: sourceEntry.uuid,
  newQueue: transitionedEntry.queue.uuid,
  newStatus: transitionedEntry.status.uuid,
  newPriority: transitionedEntry.priority.uuid,
  newPriorityComment: transitionedEntry.priorityComment,
};

function response<T>(data: T, options: { date?: string; status?: number } = {}) {
  return {
    data,
    headers: new Headers(options.date ? { Date: options.date } : {}),
    status: options.status ?? 200,
  } as FetchResponse<T>;
}

describe('isQueueEntryTransitionUnchanged', () => {
  const currentSelection = {
    selectedQueue: sourceEntry.queue.uuid,
    selectedStatus: sourceEntry.status.uuid,
    selectedPriority: sourceEntry.priority.uuid,
    priorityComment: '',
  };

  it('enables a transition for a priority-only change', () => {
    expect(
      isQueueEntryTransitionUnchanged(sourceEntry, {
        ...currentSelection,
        selectedPriority: 'urgent-priority',
      }),
    ).toBe(false);
  });

  it('enables a transition for a comment-only change', () => {
    expect(
      isQueueEntryTransitionUnchanged(sourceEntry, {
        ...currentSelection,
        priorityComment: 'Requires assistance',
      }),
    ).toBe(false);
  });

  it('keeps submit disabled when no lifecycle field changed', () => {
    expect(isQueueEntryTransitionUnchanged(sourceEntry, currentSelection)).toBe(true);
  });
});

describe('isQueueEntryCommentOnlyChange', () => {
  it('identifies a comment update without a queue transition', () => {
    expect(
      isQueueEntryCommentOnlyChange(sourceEntry, {
        selectedQueue: sourceEntry.queue.uuid,
        selectedStatus: sourceEntry.status.uuid,
        selectedPriority: sourceEntry.priority.uuid,
        priorityComment: 'Requires assistance',
      }),
    ).toBe(true);
  });

  it('does not classify a status change as a comment-only update', () => {
    expect(
      isQueueEntryCommentOnlyChange(sourceEntry, {
        selectedQueue: sourceEntry.queue.uuid,
        selectedStatus: 'in-service-status',
        selectedPriority: sourceEntry.priority.uuid,
        priorityComment: 'Requires assistance',
      }),
    ).toBe(false);
  });
});

describe('transitionQueueEntry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const expectedSource = {
    appointmentUuid: 'appointment-uuid',
    appointmentAttributeTypeUuid: 'link-type-uuid',
    priorityUuid: sourceEntry.priority.uuid,
    patientUuid: 'patient-uuid',
    visitUuid: 'visit-uuid',
    queueUuid: 'source-queue',
  };

  const link = {
    attributeType: { uuid: expectedSource.appointmentAttributeTypeUuid },
    value: expectedSource.appointmentUuid,
  };
  const triageEntry = {
    ...sourceEntry,
    visit: { ...sourceEntry.visit, attributes: [link], stopDatetime: null },
  } as unknown as QueueEntry;

  it.each(['patient', 'visit', 'queue', 'priority'])(
    'stops if the fresh %s no longer matches the source of triage',
    async (key) => {
      mockOpenmrsFetch.mockResolvedValueOnce(response({ ...triageEntry, [key]: { uuid: 'changed' } }));
      await expect(transitionQueueEntry({ ...transitionParams, expectedSource })).rejects.toThrow();
      expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { attributes: [] },
    { attributes: undefined },
    { attributes: [{ ...link, voided: true }] },
    { attributes: [{ ...link, value: 'another-appointment' }] },
    { attributes: [{ ...link, attributeType: { uuid: 'another-attribute' } }] },
    { stopDatetime: '2026-07-14T13:10:00.000Z' },
  ])('stops when the linked active visit cannot be verified %j', async (changes) => {
    const entry = { ...triageEntry, visit: { ...triageEntry.visit, ...changes } } as unknown as QueueEntry;
    mockOpenmrsFetch.mockResolvedValueOnce(response(entry));
    await expect(transitionQueueEntry({ ...transitionParams, expectedSource })).rejects.toThrow();
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the original appointment link when another appointment shares its visit', async () => {
    const visit = { ...triageEntry.visit, attributes: [{ ...link, value: 'another-appointment' }, link] };
    const entry = { ...triageEntry, visit } as unknown as QueueEntry;
    mockOpenmrsFetch.mockResolvedValueOnce(response(entry)).mockResolvedValueOnce(response(transitionedEntry));
    await transitionQueueEntry({ ...transitionParams, newPriority: entry.priority.uuid, expectedSource });
    expect(mockOpenmrsFetch.mock.calls[1][1]?.method).toBe('POST');
  });

  it('checks the current visit link but keeps local preconditions out of the transition payload', async () => {
    const params = { ...transitionParams, newPriority: triageEntry.priority.uuid };
    mockOpenmrsFetch.mockResolvedValueOnce(response(triageEntry)).mockResolvedValueOnce(response(transitionedEntry));
    await transitionQueueEntry({ ...params, expectedSource });
    expect(decodeURIComponent(String(mockOpenmrsFetch.mock.calls[0][0]))).toContain('stopDatetime,attributes:');
    expect(mockOpenmrsFetch.mock.calls[0][1]?.cache).toBe('no-store');
    expect(mockOpenmrsFetch.mock.calls[1][1]?.body).toEqual(params);
  });

  it('reconciles a transition from the server when an old cache still shows the source active', async () => {
    const ended = { ...sourceEntry, endedAt: transitionedEntry.startedAt };
    mockOpenmrsFetch.mockImplementation(async (url, init) => {
      if (init?.method === 'POST') throw new Error('Unexpected repeated transition');
      const fresh = init?.cache === 'no-store';
      return response(
        String(url).includes('/queue-entry?')
          ? { results: fresh ? [transitionedEntry] : [] }
          : fresh
            ? ended
            : sourceEntry,
      );
    });

    await expect(transitionQueueEntry(transitionParams)).resolves.toMatchObject({ data: transitionedEntry });
    expect(mockOpenmrsFetch.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('blocks closing a source already moved by another operator even if its successor is absent from cache', async () => {
    const ended = { ...sourceEntry, endedAt: transitionedEntry.startedAt };
    mockOpenmrsFetch.mockImplementation(async (url, init) => {
      if (String(url).includes(`/queue-entry/${sourceEntry.uuid}?`)) return response(ended);
      const fresh = init?.cache === 'no-store';
      return response({ results: fresh ? [transitionedEntry] : [] });
    });

    await expect(endQueueEntry(sourceEntry.uuid)).rejects.toBeInstanceOf(QueueEntryTransitionConflictError);
    expect(mockOpenmrsFetch.mock.calls.every(([, init]) => init?.method !== 'POST')).toBe(true);
  });

  it('fresh-reads the entry and lets Queue 3 assign the authoritative transition time', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response(sourceEntry)).mockResolvedValueOnce(response(transitionedEntry));

    await transitionQueueEntry(transitionParams);

    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain(`${restBaseUrl}/queue-entry/${sourceEntry.uuid}?v=`);
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(2, `${restBaseUrl}/queue-entry/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: undefined,
      body: transitionParams,
    });
    expect(mockOpenmrsFetch.mock.calls[1][1]?.body).not.toHaveProperty('transitionDate');
  });

  it('does not transition a queue entry after the patient dies', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response(sourceEntry));
    mockAssertFreshPatientIsAlive.mockRejectedValue(
      Object.assign(new Error('deceased patient'), { code: DECEASED_PATIENT_OPERATION_BLOCKED }),
    );

    await expect(transitionQueueEntry(transitionParams)).rejects.toMatchObject({
      code: DECEASED_PATIENT_OPERATION_BLOCKED,
    });
    expect(mockOpenmrsFetch.mock.calls.some(([url]) => url === `${restBaseUrl}/queue-entry/transition`)).toBe(false);
  });

  it('reconciles a retry when the requested successor already exists', async () => {
    const endedSource = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    const result = await transitionQueueEntry(transitionParams);

    expect(result.data.uuid).toBe(transitionedEntry.uuid);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(mockOpenmrsFetch.mock.calls.some(([url]) => url === `${restBaseUrl}/queue-entry/transition`)).toBe(false);
  });

  it('reconciles an administrative entry without a visit by patient and source queue', async () => {
    const endedSource = {
      ...sourceEntryWithoutVisit,
      endedAt: transitionedEntryWithoutVisit.startedAt,
    } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: [transitionedEntryWithoutVisit] }));

    const result = await transitionQueueEntry(transitionParams);

    expect(result.data.uuid).toBe(transitionedEntryWithoutVisit.uuid);
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('patient=patient-uuid');
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('queueComingFrom=source-queue');
    expect(mockOpenmrsFetch.mock.calls[1][0]).not.toContain('visit=');
  });

  it('does not reconcile a visit-backed successor as the transition of a visitless entry', async () => {
    const endedSource = {
      ...sourceEntryWithoutVisit,
      endedAt: transitionedEntryWithoutVisit.startedAt,
    } as QueueEntry;
    const laterClinicalVisitEntry = {
      ...transitionedEntryWithoutVisit,
      uuid: 'entry-from-later-clinical-visit',
      visit: { uuid: 'later-visit' },
    } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: [laterClinicalVisitEntry] }));

    await expect(transitionQueueEntry(transitionParams)).rejects.toThrow(/already ended/i);
  });

  it('reconciles a retry when the requested successor is on a later page', async () => {
    const endedSource = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    const firstPage = Array.from(
      { length: 100 },
      (_, index) =>
        ({
          ...transitionedEntry,
          uuid: `non-matching-entry-${index}`,
          status: { uuid: 'another-status' },
        }) as QueueEntry,
    );
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: firstPage }))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    const result = await transitionQueueEntry(transitionParams);

    expect(result.data.uuid).toBe(transitionedEntry.uuid);
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('startIndex=0');
    expect(mockOpenmrsFetch.mock.calls[2][0]).toContain('startIndex=100');
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
  });

  it('stops reconciliation when the backend repeats a full page', async () => {
    const endedSource = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    const repeatedPage = Array.from(
      { length: 100 },
      (_, index) =>
        ({
          ...transitionedEntry,
          uuid: `non-matching-entry-${index}`,
          status: { uuid: 'another-status' },
        }) as QueueEntry,
    );
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: repeatedPage }))
      .mockResolvedValueOnce(response({ results: repeatedPage }));

    await expect(transitionQueueEntry(transitionParams)).rejects.toThrow(/already ended/i);

    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('startIndex=0');
    expect(mockOpenmrsFetch.mock.calls[2][0]).toContain('startIndex=100');
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
  });

  it('reconciles after a successful transition whose response was lost', async () => {
    const endedSource = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockRejectedValueOnce(new Error('Network connection closed'))
      .mockResolvedValueOnce(response(endedSource))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    const result = await transitionQueueEntry(transitionParams);

    expect(result.data.uuid).toBe(transitionedEntry.uuid);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(4);
  });
});

describe('endQueueEntry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fresh-reads at confirmation and uses the HTTP server date', async () => {
    const serverDate = 'Tue, 14 Jul 2026 13:20:00 GMT';
    const endedEntry = { ...sourceEntry, endedAt: '2026-07-14T13:20:00.000Z' } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry, { date: serverDate }))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [] }));

    await endQueueEntry(sourceEntry.uuid);

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(2, `${restBaseUrl}/queue-entry/${sourceEntry.uuid}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: undefined,
      body: { endedAt: '2026-07-14T13:20:00.000Z' },
    });
  });

  it('is idempotent and preserves an existing historical end time', async () => {
    const endedEntry = { ...sourceEntry, endedAt: '2026-07-14T13:07:31.000Z' } as QueueEntry;
    mockOpenmrsFetch.mockResolvedValueOnce(response(endedEntry)).mockResolvedValueOnce(response({ results: [] }));

    const result = await endQueueEntry(sourceEntry.uuid);

    expect(result.data.endedAt).toBe('2026-07-14T13:07:31.000Z');
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('queueComingFrom=source-queue');
  });

  it('reconciles a close whose successful response was lost', async () => {
    const endedEntry = { ...sourceEntry, endedAt: '2026-07-14T13:20:00.000Z' } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry, { date: 'Tue, 14 Jul 2026 13:20:00 GMT' }))
      .mockRejectedValueOnce(new Error('Network connection closed'))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [] }));

    const result = await endQueueEntry(sourceEntry.uuid);

    expect(result.data.endedAt).toBe(endedEntry.endedAt);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(4);
  });

  it('rejects a successful close response when another user transitioned the entry first', async () => {
    const endedEntry = { ...sourceEntry, endedAt: '2026-07-14T13:20:00.000Z' } as QueueEntry;
    const concurrentSuccessor = {
      ...transitionedEntry,
      startedAt: '2026-07-14T13:15:00.000Z',
    } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry, { date: 'Tue, 14 Jul 2026 13:20:00 GMT' }))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [concurrentSuccessor] }));

    const error = await endQueueEntry(sourceEntry.uuid).catch((reason) => reason);

    expect(error).toBeInstanceOf(QueueEntryTransitionConflictError);
    expect(error.code).toBe(QUEUE_ENTRY_TRANSITION_CONFLICT);
  });

  it('preserves a transition conflict when the close response is lost', async () => {
    const endedEntry = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockRejectedValueOnce(new Error('Network connection closed'))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    await expect(endQueueEntry(sourceEntry.uuid)).rejects.toBeInstanceOf(QueueEntryTransitionConflictError);
  });

  it('does not treat an already-ended transition source as an idempotent close', async () => {
    const endedEntry = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    await expect(endQueueEntry(sourceEntry.uuid)).rejects.toBeInstanceOf(QueueEntryTransitionConflictError);
    expect(
      mockOpenmrsFetch.mock.calls.some(
        ([url], index) => index > 0 && url === `${restBaseUrl}/queue-entry/${sourceEntry.uuid}`,
      ),
    ).toBe(false);
  });

  it('detects a concurrent transition when closing an entry without a visit', async () => {
    const endedEntry = {
      ...sourceEntryWithoutVisit,
      endedAt: transitionedEntryWithoutVisit.startedAt,
    } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [transitionedEntryWithoutVisit] }));

    await expect(endQueueEntry(sourceEntryWithoutVisit.uuid)).rejects.toBeInstanceOf(QueueEntryTransitionConflictError);
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('patient=patient-uuid');
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('queueComingFrom=source-queue');
  });
});

describe('updateActiveQueueEntry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fresh-reads before editing priority metadata in place', async () => {
    const updatedEntry = { ...sourceEntry, priorityComment: 'Requeued' } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockResolvedValueOnce(response(updatedEntry))
      .mockResolvedValueOnce(response(updatedEntry));

    await updateActiveQueueEntry(sourceEntry.uuid, { priorityComment: 'Requeued' });

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(2, `${restBaseUrl}/queue-entry/${sourceEntry.uuid}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: undefined,
      body: { priorityComment: 'Requeued' },
    });
  });

  it('does not update active queue metadata after the patient dies', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response(sourceEntry));
    mockAssertFreshPatientIsAlive.mockRejectedValue(
      Object.assign(new Error('deceased patient'), { code: DECEASED_PATIENT_OPERATION_BLOCKED }),
    );

    await expect(updateActiveQueueEntry(sourceEntry.uuid, { priorityComment: 'Requeued' })).rejects.toMatchObject({
      code: DECEASED_PATIENT_OPERATION_BLOCKED,
    });
    expect(
      mockOpenmrsFetch.mock.calls.some(
        ([url, init]) => url === `${restBaseUrl}/queue-entry/${sourceEntry.uuid}` && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('does not alter historical metadata after another user ended the entry', async () => {
    const endedEntry = { ...sourceEntry, endedAt: '2026-07-14T13:20:00.000Z' } as QueueEntry;
    mockOpenmrsFetch.mockResolvedValueOnce(response(endedEntry)).mockResolvedValueOnce(response({ results: [] }));

    await expect(updateActiveQueueEntry(sourceEntry.uuid, { priorityComment: 'Requeued' })).rejects.toThrow(
      /already ended/i,
    );
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
  });

  it('rejects an edit when the entry transitions before post-write verification', async () => {
    const endedEntry = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockResolvedValueOnce(response({ ...sourceEntry, priorityComment: 'Requeued' }))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    await expect(updateActiveQueueEntry(sourceEntry.uuid, { priorityComment: 'Requeued' })).rejects.toBeInstanceOf(
      QueueEntryTransitionConflictError,
    );
  });

  it('preserves a transition conflict when the edit response is lost', async () => {
    const endedEntry = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockRejectedValueOnce(new Error('Network connection closed'))
      .mockResolvedValueOnce(response(endedEntry))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    await expect(updateActiveQueueEntry(sourceEntry.uuid, { priorityComment: 'Requeued' })).rejects.toBeInstanceOf(
      QueueEntryTransitionConflictError,
    );
  });
});

describe('undoTransition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fresh-checks the patient immediately before undoing a transition', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response(transitionedEntry)).mockResolvedValueOnce(response({}));

    await undoTransition({ queueEntry: transitionedEntry.uuid });

    expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledWith('patient-uuid');
    expect(mockAssertFreshPatientIsAlive.mock.invocationCallOrder[0]).toBeLessThan(
      mockOpenmrsFetch.mock.invocationCallOrder[1],
    );
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(2, `${restBaseUrl}/queue-entry/transition`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      signal: undefined,
      body: { queueEntry: transitionedEntry.uuid },
    });
  });

  it('does not undo a transition after the patient dies', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response(transitionedEntry));
    mockAssertFreshPatientIsAlive.mockRejectedValue(
      Object.assign(new Error('deceased patient'), { code: DECEASED_PATIENT_OPERATION_BLOCKED }),
    );

    await expect(undoTransition({ queueEntry: transitionedEntry.uuid })).rejects.toMatchObject({
      code: DECEASED_PATIENT_OPERATION_BLOCKED,
    });

    expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
    expect(mockOpenmrsFetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('does not undo when the fresh queue entry has no verifiable patient', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response({ ...transitionedEntry, patient: undefined } as QueueEntry));

    await expect(undoTransition({ queueEntry: transitionedEntry.uuid })).rejects.toThrow(
      'The queue entry patient could not be verified.',
    );

    expect(mockAssertFreshPatientIsAlive).not.toHaveBeenCalled();
    expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
    expect(mockOpenmrsFetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });
});

describe('batchEndQueueEntries', () => {
  it('uses a fresh active set, continues after failures, and reports the partial result', async () => {
    const entryA = { ...sourceEntry, uuid: 'entry-a' } as QueueEntry;
    const entryB = { ...sourceEntry, uuid: 'entry-b', endedAt: '2026-07-14T13:10:00.000Z' } as QueueEntry;
    const entryC = { ...sourceEntry, uuid: 'entry-c' } as QueueEntry;

    mockOpenmrsFetch
      // Initial fresh active set.
      .mockResolvedValueOnce(response(entryA))
      .mockResolvedValueOnce(response(entryB))
      .mockResolvedValueOnce(response(entryC))
      // Confirm the already-ended entry was not transitioned.
      .mockResolvedValueOnce(response({ results: [] }))
      // Per-entry confirmation reads.
      .mockResolvedValueOnce(response(entryA, { date: 'Tue, 14 Jul 2026 13:20:00 GMT' }))
      .mockResolvedValueOnce(response(entryC, { date: 'Tue, 14 Jul 2026 13:20:00 GMT' }))
      // End writes.
      .mockResolvedValueOnce(response({ ...entryA, endedAt: '2026-07-14T13:20:00.000Z' }))
      .mockRejectedValueOnce(new Error('write failed'))
      // Post-write verification and failed-write reconciliation.
      .mockResolvedValueOnce(response({ ...entryA, endedAt: '2026-07-14T13:20:00.000Z' }))
      .mockResolvedValueOnce(response(entryC))
      .mockResolvedValueOnce(response({ results: [] }));

    const result = await batchEndQueueEntries([entryA, entryB, entryC]);

    expect(result).toEqual({ total: 3, cleared: 1, alreadyEnded: 1, failed: 1 });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(11);
  });

  it('counts a transition between the batch preflight and per-entry confirmation as failed', async () => {
    const transitionedSource = { ...sourceEntry, endedAt: transitionedEntry.startedAt } as QueueEntry;
    mockOpenmrsFetch
      .mockResolvedValueOnce(response(sourceEntry))
      .mockResolvedValueOnce(response(transitionedSource))
      .mockResolvedValueOnce(response({ results: [transitionedEntry] }));

    await expect(batchEndQueueEntries([sourceEntry])).resolves.toEqual({
      total: 1,
      cleared: 0,
      alreadyEnded: 0,
      failed: 1,
    });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
  });
});
