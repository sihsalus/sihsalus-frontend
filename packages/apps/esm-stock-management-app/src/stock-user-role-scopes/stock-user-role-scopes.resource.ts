import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import { type ResourceFilterCriteria } from '../core/api/api';
import { type UserRoleScope } from '../core/api/types/identity/UserRoleScope';

export type UserRoleScopeFilter = ResourceFilterCriteria;

export const getUserName = ({ userFamilyName, userGivenName, userName }: UserRoleScope) =>
  [userFamilyName, userGivenName].filter(Boolean).join(' ') || (userName ?? '');

// getUserRoleScope
export function useUserRoleScope(id: string) {
  const apiUrl = `${restBaseUrl}/stockmanagement/userrolescope/${id}`;
  const { data, error, isLoading } = useSWR<{ data: UserRoleScope }, Error>(apiUrl, openmrsFetch);
  return {
    items: data.data ? data.data : {},
    isLoading,
    error,
  };
}

// deleteUserRoleScopes
export function deleteUserRoleScopes(ids: string[]) {
  let otherIds = ids.reduce((p, c, i) => {
    if (i === 0) return p;
    p += (p.length > 0 ? ',' : '') + encodeURIComponent(c);
    return p;
  }, '');
  if (otherIds.length > 0) {
    otherIds = '?ids=' + otherIds;
  }
  const apiUrl = `${restBaseUrl}/stockmanagement/userrolescope/${ids[0]}${otherIds}`;
  const abortController = new AbortController();

  return openmrsFetch(apiUrl, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
  });
}

export interface UserRoleScopePayload {
  activeFrom: string | null;
  activeTo: string | null;
  enabled: boolean;
  locations: Array<{ enableDescendants: boolean; locationUuid: string }>;
  operationTypes: Array<{ operationTypeUuid: string }>;
  permanent: boolean;
  /** The name of the role. */
  role: string;
  /** Only for a new scope: the server does not let it change hands. */
  userUuid?: string;
}

/** Changes the scope with that uuid, or registers a new one. Its places and operations replace the ones it had. */
export const saveUserRoleScope = (scope: UserRoleScopePayload, uuid?: string) =>
  openmrsFetch(`${restBaseUrl}/stockmanagement/userrolescope${uuid ? `/${uuid}` : ''}`, {
    body: scope,
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });

interface RoleWithPrivileges {
  allInheritedRoles?: Array<{ privileges?: Array<{ name: string }> }>;
  name: string;
  privileges?: Array<{ name: string }>;
}

/**
 * The names of the roles that let a person do something with the stock, either by themselves or through the ones they
 * inherit. A scope with any other role has no effect.
 */
export function useStockRoles(userUuid?: string) {
  const privileges = 'privileges:(name)';
  const { data, error, isLoading } = useSWR<FetchResponse<{ roles?: Array<RoleWithPrivileges> }>, Error>(
    userUuid
      ? `${restBaseUrl}/user/${userUuid}?v=custom:(uuid,roles:(name,${privileges},allInheritedRoles:(${privileges})))`
      : null,
    openmrsFetch,
  );
  const roles = useMemo(
    () =>
      (data?.data?.roles ?? [])
        .filter((role) =>
          [role, ...(role.allInheritedRoles ?? [])].some((source) =>
            source.privileges?.some(({ name }) => name.includes('stockmanagement.')),
          ),
        )
        .map(({ name }) => name),
    [data],
  );

  return { error, isLoading, roles };
}
