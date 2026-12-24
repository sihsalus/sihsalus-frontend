import { openmrsFetch, restBaseUrl, toOmrsIsoString, useConfig } from '@openmrs/esm-framework';
import { useState } from 'react';
import useSWR from 'swr';
import type { ImagingConfig } from '../config-schema';
import { ExamConflictError, fetchExamStatus, type ImagingOrder, setExamStatus } from './imaging-orders.resource';

export type ReportField = 'findings' | 'diagnosis';
export type ReportTexts = Record<ReportField, string>;

export interface ImagingReport {
  /** The saved observation of each part. A correction replaces it with another one. */
  observations: Partial<Record<ReportField, { uuid: string; value: string }>>;
  /** Person who wrote the last part. */
  author?: { uuid: string; display?: string };
  /** Server date of the last part. The clocks of the hospital laptops are not reliable. */
  writtenOn?: string;
}

interface ReportObservation {
  uuid: string;
  value?: unknown;
  voided?: boolean;
  concept?: { uuid: string };
  order?: { uuid: string } | null;
  creator?: { person?: { uuid: string; display?: string } | null };
  dateCreated?: string;
  groupMembers?: Array<ReportObservation> | null;
}

/** The report is safe, but the order still waits for it. Saving again only finishes the order. */
export class ReportCompletionError extends Error {
  constructor() {
    super('The imaging report was saved, but its order was not completed.');
    this.name = 'ReportCompletionError';
  }
}

type ReportConcepts = Pick<ImagingConfig, 'findingsConceptUuid' | 'diagnosisConceptUuid'>;

const getConcepts = (config: ReportConcepts): Array<[ReportField, string]> => [
  ['findings', config.findingsConceptUuid],
  ['diagnosis', config.diagnosisConceptUuid],
];

/** The report is a group of observations tied to the order, in its encounter, like the panels of the laboratory. */
export async function fetchImagingReport(order: ImagingOrder, concepts: ReportConcepts): Promise<ImagingReport> {
  const { data } = await openmrsFetch<{ patient?: { uuid: string }; obs?: Array<ReportObservation> }>(
    `${restBaseUrl}/encounter/${order.encounter.uuid}?v=custom:(uuid,patient:(uuid),obs:(uuid,voided,order:(uuid),` +
      'groupMembers:(uuid,value,voided,concept:(uuid),dateCreated,creator:(uuid,person:(uuid,display)))))',
    { cache: 'no-store' },
  );
  if (data?.patient?.uuid !== order.patient.uuid) {
    throw new Error('The report does not belong to the patient of the order.');
  }

  const parts = (data.obs ?? [])
    .filter((observation) => !observation.voided && observation.order?.uuid === order.uuid)
    .flatMap(({ groupMembers }) => groupMembers ?? [])
    .filter(({ voided }) => !voided);

  const report: ImagingReport = { observations: {} };
  for (const [field, conceptUuid] of getConcepts(concepts)) {
    const part = parts.find(({ concept }) => concept?.uuid === conceptUuid);
    if (!part) continue;
    report.observations[field] = { uuid: part.uuid, value: String(part.value ?? '') };
    const { creator, dateCreated } = part;
    if (dateCreated && (!report.writtenOn || new Date(dateCreated) >= new Date(report.writtenOn))) {
      report.writtenOn = dateCreated;
      report.author = creator?.person ?? undefined;
    }
  }
  return report;
}

/** Reads the report again every time it is opened, and only then, so that it never changes under the user. */
export function useImagingReport(order: ImagingOrder) {
  const { findingsConceptUuid, diagnosisConceptUuid } = useConfig<ImagingConfig>();
  const [openedOn] = useState(() => Date.now());

  return useSWR<ImagingReport, Error>(
    ['imaging-report', order.uuid, openedOn],
    () => fetchImagingReport(order, { findingsConceptUuid, diagnosisConceptUuid }),
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false },
  );
}

const postJson = (url: string, body: Record<string, unknown>, signal?: AbortSignal) =>
  openmrsFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body });

/**
 * Writes or corrects a report and completes its order. The server keeps the previous text of a
 * correction. `opened` is the report that the user was looking at. After a failure it can be called
 * again with the same texts: it only does what is missing.
 */
export async function saveImagingReport(
  order: ImagingOrder,
  texts: ReportTexts,
  opened: ImagingReport,
  concepts: ReportConcepts,
  signal?: AbortSignal,
) {
  const [exam, saved] = await Promise.all([fetchExamStatus(order.uuid, signal), fetchImagingReport(order, concepts)]);
  const fields = getConcepts(concepts);
  const isWrittenByOthers = fields.some(([field]) => {
    const [before, now] = [opened.observations[field], saved.observations[field]];
    return now?.uuid !== before?.uuid && now?.value !== texts[field];
  });
  if (exam.isStopped || exam.status === 'DECLINED' || isWrittenByOthers) {
    throw new ExamConflictError();
  }

  for (const [field] of fields) {
    const part = saved.observations[field];
    if (part && part.value !== texts[field]) {
      await postJson(`${restBaseUrl}/obs/${part.uuid}`, { value: texts[field] }, signal);
    }
  }

  const missingParts = fields.filter(([field]) => !saved.observations[field]);
  if (missingParts.length) {
    const observation = {
      person: order.patient.uuid,
      encounter: order.encounter.uuid,
      order: order.uuid,
      obsDatetime: toOmrsIsoString(exam.readOn),
    };
    // One request for the whole report. Do not post it through the encounter: that endpoint replaces
    // the other observations of the encounter.
    await postJson(
      `${restBaseUrl}/obs`,
      {
        ...observation,
        concept: order.concept.uuid,
        groupMembers: missingParts.map(([field, concept]) => ({ ...observation, concept, value: texts[field] })),
      },
      signal,
    );
  }

  if (exam.status !== 'COMPLETED') {
    try {
      await setExamStatus(order.uuid, 'COMPLETED', undefined, signal);
    } catch {
      throw new ReportCompletionError();
    }
  }
}
