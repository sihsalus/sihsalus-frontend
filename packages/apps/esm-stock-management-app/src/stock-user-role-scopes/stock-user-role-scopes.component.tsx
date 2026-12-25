import { Tag } from '@carbon/react';
import { formatDate, launchWorkspace, parseDate, useDebounce, useSession } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stockManagementRoleScopesEditPrivilege } from '../constants';
import { ResourceRepresentation } from '../core/api/api';
import { type UserRoleScope } from '../core/api/types/identity/UserRoleScope';
import { ListPage, RowButton, RowNote } from '../core/components/list-page/list-page.component';
import { useServerList } from '../core/components/list-page/list-page.resource';
import { translateStockLocation, translateStockOperationType } from '../core/utils/translationUtils';
import AddStockUserRoleScopeActionButton from './add-stock-user-role-scope-button.component';
import StockUserScopeDeleteActionMenu from './delete-stock-user-scope/delete-stock-user-scope.component';
import { type UserRoleScopeFilter } from './stock-user-role-scopes.resource';

const getUserName = ({ userFamilyName, userGivenName, userName }: UserRoleScope) =>
  [userFamilyName, userGivenName].filter(Boolean).join(' ') || userName;

const formatDay = (date?: Date | null) =>
  date ? formatDate(parseDate(String(date)), { noToday: true, time: false }) : '';

const StockUserRoleScopes: React.FC = () => {
  const { t } = useTranslation();
  const { user: currentUser } = useSession();
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const scopes = useServerList<UserRoleScope, UserRoleScopeFilter>('userrolescope', {
    q,
    v: ResourceRepresentation.Default,
  });
  // The server does not let people change what they may do themselves.
  const isOwn = ({ userUuid }: UserRoleScope) => userUuid === currentUser?.uuid;

  const editScope = (scope: UserRoleScope) =>
    launchWorkspace<{ model?: UserRoleScope }>('stock-user-role-scopes-form-workspace', {
      model: scope,
      workspaceTitle: t('editUserRoleScope', 'Edit user role scope'),
    });

  return (
    <ListPage
      {...scopes}
      actions={
        <RequirePrivilege hideUnauthorized privilege={stockManagementRoleScopesEditPrivilege}>
          <AddStockUserRoleScopeActionButton />
        </RequirePrivilege>
      }
      columns={[
        {
          header: t('user', 'User'),
          key: 'user',
          text: 'long',
          render: (scope) => {
            const name = getUserName(scope);
            return isOwn(scope) ? (
              <>
                {name}
                <RowNote>{scope.role}</RowNote>
                <RowNote>{t('ownScope', 'Only somebody else can change your own scope.')}</RowNote>
              </>
            ) : (
              <>
                <RequirePrivilege fallback={name} privilege={stockManagementRoleScopesEditPrivilege}>
                  <RowButton onClick={() => editScope(scope)}>{name}</RowButton>
                </RequirePrivilege>
                <RowNote>{scope.role}</RowNote>
              </>
            );
          },
        },
        {
          header: t('stockPlaces', 'Places'),
          key: 'places',
          text: 'long',
          render: ({ locations }) =>
            locations?.map(({ enableDescendants, locationName, locationUuid }) => {
              const place = translateStockLocation(t, locationName);
              return (
                <p key={locationUuid}>
                  {enableDescendants
                    ? t('placeAndInside', '{{place}} and the places inside it', {
                        interpolation: { escapeValue: false },
                        place,
                      })
                    : place}
                </p>
              );
            }),
        },
        {
          header: t('operations', 'Operations'),
          key: 'operations',
          text: 'long',
          render: ({ operationTypes }) =>
            operationTypes
              ?.map(({ operationTypeName }) => translateStockOperationType(t, operationTypeName))
              .join(', '),
        },
        {
          header: t('validity', 'Validity'),
          key: 'validity',
          render: ({ activeFrom, activeTo, enabled, permanent }) =>
            enabled ? (
              permanent ? (
                t('permanent', 'Permanent')
              ) : (
                [formatDay(activeFrom), formatDay(activeTo)].join(' – ')
              )
            ) : (
              <Tag size="md" type="red">
                {t('disabled', 'Disabled')}
              </Tag>
            ),
        },
      ]}
      description={t(
        'userRoleScopesHelp',
        'Each person only sees the quantities and registers the operations of the places given here.',
      )}
      emptyText={t('noStockUserRoleScopesToDisplay', 'No stock user role scopes to display')}
      isFiltered={Boolean(q)}
      onClear={() => setSearch('')}
      renderActions={(scope) =>
        isOwn(scope) ? null : (
          <RequirePrivilege hideUnauthorized privilege={stockManagementRoleScopesEditPrivilege}>
            <StockUserScopeDeleteActionMenu name={getUserName(scope)} uuid={scope.uuid} />
          </RequirePrivilege>
        )
      }
      search={{ label: t('searchByUser', 'Search by the name of the person'), onChange: setSearch, value: search }}
      title={t('userRoleScopes', 'User role scopes')}
    />
  );
};

export default StockUserRoleScopes;
