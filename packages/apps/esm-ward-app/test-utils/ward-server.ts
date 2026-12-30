import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  useAppContext,
  useConfig,
  useDefineAppContext,
  useFeatureFlag,
  useOpenmrsFetchAll,
  usePatient,
  useSession,
  useVisit,
  type Visit,
} from '@openmrs/esm-framework';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import { vi } from 'vitest';
import { dischargeWorkspaceSiderailExtensionConfigSchema } from '../src/action-menu-buttons/discharge-workspace-siderail-config-schema';
import { configSchema, type WardConfigObject } from '../src/config-schema';
import { wardEditPrivilege, wardPrivilege } from '../src/constant';
import { type Hospital, openHospital } from './hospital';

const sharedValues = new Map<string, unknown>();
const listeners = new Set<() => void>();
const tellEverybody = () => {
  for (const listener of listeners) {
    listener();
  }
};
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Like the real one, a new value takes the former one away first. */
function useShareValue(name: string, value: unknown) {
  useEffect(() => {
    sharedValues.set(name, value);
    tellEverybody();
    return () => {
      sharedValues.delete(name);
      tellEverybody();
    };
  }, [name, value]);
}

const useSharedValue = (name: string) => useSyncExternalStore(listen, () => sharedValues.get(name));

/** Every row of a list, in a new array each time. The real one also takes an answer without its list for one row. */
function useWholeAnswer(url: string | null) {
  const { data, ...rest } = useSWR<FetchResponse<{ results?: Array<unknown> }>, Error>(url, openmrsFetch);

  return { ...rest, data: data ? [...(data.data.results ?? [undefined])] : undefined, hasMore: false };
}

function useActiveVisit(patientUuid: string | null) {
  const { data, error, isValidating, mutate } = useSWR<FetchResponse<{ results: Array<Visit> }>, Error>(
    patientUuid ? `/ws/rest/v1/visit?patient=${patientUuid}&includeInactive=false` : null,
    openmrsFetch,
  );

  return {
    activeVisit: data?.data.results.find(({ stopDatetime }) => stopDatetime === null) ?? null,
    currentVisit: null,
    error,
    // It is also loading for as long as nobody says whose visit it is.
    isLoading: !data && !error,
    isValidating,
    mutate,
  };
}

const useFhirPatient = (patientUuid: string) =>
  useMemo(
    () => ({ error: null, isLoading: false, patient: { id: patientUuid, resourceType: 'Patient' }, patientUuid }),
    [patientUuid],
  );

interface Account {
  isProvider?: boolean;
  privileges?: Array<string>;
}

export function signIn({ isProvider = true, privileges = [wardPrivilege, wardEditPrivilege] }: Account = {}) {
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    currentProvider: isProvider ? { uuid: 'provider' } : null,
    sessionId: 'session',
    user: { uuid: 'user', privileges: privileges.map((display) => ({ display })) },
  } as unknown as ReturnType<typeof useSession>);
}

/** Puts a synthetic hospital behind the framework, on the page of one of its wards. */
export function startWardServer(changes: Partial<Hospital> = {}, config: Partial<WardConfigObject> = {}) {
  const server = openHospital(changes);
  sharedValues.clear();
  window.history.pushState({}, '', '/openmrs/spa/home/ward/medicine');

  vi.mocked(openmrsFetch).mockImplementation(
    async (url, { body, method } = {}) =>
      ({ data: server.answer(url, method, body as Record<string, unknown>) }) as FetchResponse,
  );
  vi.mocked(useOpenmrsFetchAll).mockImplementation(useWholeAnswer as unknown as typeof useOpenmrsFetchAll);
  vi.mocked(useVisit).mockImplementation(useActiveVisit as unknown as typeof useVisit);
  vi.mocked(usePatient).mockImplementation(useFhirPatient as unknown as typeof usePatient);
  vi.mocked(useDefineAppContext).mockImplementation(useShareValue as unknown as typeof useDefineAppContext);
  vi.mocked(useAppContext).mockImplementation(useSharedValue as unknown as typeof useAppContext);
  vi.mocked(useFeatureFlag).mockReturnValue(true);
  vi.mocked(useConfig<WardConfigObject>).mockReturnValue({
    ...getDefaultsFromConfigSchema<WardConfigObject>(configSchema),
    // The button of the discharge has a configuration of its own.
    ...getDefaultsFromConfigSchema(dischargeWorkspaceSiderailExtensionConfigSchema),
    ...config,
  });
  signIn();

  return server;
}
