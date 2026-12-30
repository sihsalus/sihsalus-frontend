import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  type Session,
  useConfig,
  useSession,
} from '@openmrs/esm-framework';
import { vi } from 'vitest';
import { configSchema, type ImagingConfig } from '../src/config-schema';
import type { ImagingOrder } from '../src/service/imaging-orders.resource';
import { mockPatientUuid } from './imaging';

export const mockConfig = getDefaultsFromConfigSchema<ImagingConfig>(configSchema);

export const mockOrder: ImagingOrder = {
  uuid: 'synthetic-order',
  orderNumber: 'ORD-7',
  dateActivated: '2026-12-20T15:00:00.000+0000',
  scheduledDate: null,
  urgency: 'ROUTINE',
  instructions: null,
  orderReasonNonCoded: 'Suspected fracture',
  fulfillerStatus: null,
  fulfillerComment: null,
  concept: { uuid: 'synthetic-exam', display: 'Knee X-ray' },
  orderer: { uuid: 'synthetic-clinician', person: { display: 'Synthetic clinician' } },
  encounter: { uuid: 'synthetic-encounter', location: { uuid: 'synthetic-service', display: 'Emergency service' } },
  patient: {
    uuid: mockPatientUuid,
    display: '1001 - Synthetic Patient',
    identifiers: [
      {
        identifier: '1001',
        identifierType: { uuid: mockConfig.medicalRecordIdentifierTypeUuid, display: 'HC' },
      },
    ],
    person: { display: 'Synthetic Patient', birthdate: '1990-01-01', gender: 'F' },
  },
};

export const mockOrderUrl = `/ws/rest/v1/order/${mockOrder.uuid}/fulfillerdetails/`;

/** One part of a saved report, as the server returns it. */
export const mockReportPart = (concept: string, value: string, changes: Record<string, unknown> = {}) => ({
  uuid: `saved-${value}`,
  value,
  voided: false,
  concept: { uuid: concept },
  creator: { person: { uuid: 'synthetic-radiologist', display: 'Synthetic radiologist' } },
  dateCreated: '2026-12-21T09:00:00.000-0500',
  ...changes,
});

/** The group of observations that ties the parts of a report to its order. */
export const mockReportGroup = (groupMembers: Array<unknown>, changes: Record<string, unknown> = {}) => ({
  uuid: 'saved-report',
  voided: false,
  order: { uuid: mockOrder.uuid },
  groupMembers,
  ...changes,
});

export const mockReport = (findings: string, diagnosis: string) =>
  mockReportGroup([
    mockReportPart(mockConfig.diagnosisConceptUuid, diagnosis),
    mockReportPart(mockConfig.findingsConceptUuid, findings),
  ]);

/** A server that remembers the state of the exams. It answers through `openmrsFetch`. */
export function mockImagingServer(...orders: Array<ImagingOrder>) {
  const server = {
    /** Observations of the encounter of the orders. */
    observations: [] as Array<unknown>,
    orders: orders.map((order) => ({ ...order, dateStopped: null as string | null })),
    /** Requests that fail, whatever they do. */
    unavailable: null as RegExp | null,
    /** Address and content of everything that was sent. */
    writes: [] as Array<[string, Record<string, unknown>]>,
  };

  const answer = async (url: string, init?: { method?: string; body?: unknown }) => {
    if (server.unavailable?.test(url)) {
      throw new Error('private server detail');
    }
    const order = server.orders.find(({ uuid }) => url.includes(`/order/${uuid}`));

    if (init?.method === 'POST') {
      const body = init.body as Record<string, unknown>;
      server.writes.push([url, body]);
      if (order && typeof body.fulfillerStatus === 'string') {
        order.fulfillerStatus = body.fulfillerStatus;
      }
      return { ok: true, data: {} };
    }
    if (order) {
      return { ok: true, data: order, headers: new Headers({ Date: 'Wed, 23 Dec 2026 15:30:00 GMT' }) };
    }
    if (url.includes('/order?')) {
      const status = new URLSearchParams(url.split('?')[1]).get('fulfillerStatus');
      return {
        ok: true,
        data: { results: server.orders.filter(({ fulfillerStatus }) => (fulfillerStatus ?? 'RECEIVED') === status) },
      };
    }
    if (url.includes('/encounter/')) {
      return { ok: true, data: { patient: { uuid: mockPatientUuid }, obs: server.observations } };
    }
    if (url.includes('/provider?q=Synthetic%20radiologist')) {
      return {
        ok: true,
        data: {
          results: [
            {
              uuid: 'synthetic-provider',
              person: { uuid: 'synthetic-radiologist', display: 'Synthetic radiologist' },
              attributes: [
                {
                  value: 'CMP 12345',
                  attributeType: { uuid: mockConfig.professionalRegistrationProviderAttributeTypeUuid },
                },
              ],
            },
          ],
        },
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  vi.mocked(useConfig<ImagingConfig>).mockReturnValue(mockConfig);
  vi.mocked(openmrsFetch)
    .mockReset()
    .mockImplementation(async (url, init) => (await answer(url, init)) as FetchResponse);
  return server;
}

/** Signs in somebody who only has these privileges. */
export function signIn(...privileges: Array<string>) {
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    sessionId: 'synthetic-session',
    sessionLocation: { uuid: 'synthetic-hospital', display: 'Test Hospital' },
    user: { uuid: 'synthetic-user', privileges: privileges.map((display) => ({ display })) },
  } as unknown as Session);
}
