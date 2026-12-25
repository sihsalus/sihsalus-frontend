import { useConfig } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../config-schema';
import { stockManagementSourcesEditPrivilege } from '../constants';
import { ResourceRepresentation } from '../core/api/api';
import { type StockSource } from '../core/api/types/stockOperation/StockSource';
import { ListFilter } from '../core/components/list-page/list-filter.component';
import { ListPage, RowButton } from '../core/components/list-page/list-page.component';
import { matchesSearch, useLocalPages } from '../core/components/list-page/list-page.resource';
import { openStockForm } from '../core/utils/open-form';
import { useConcept } from '../stock-lookups/stock-lookups.resource';
import AddStockSourceActionButton from './add-stock-source-button.component';
import { useStockSources } from './stock-sources.resource';
import StockSourcesDeleteActionMenu from './stock-sources-delete/stock-sources-delete.component';

const StockSources: React.FC = () => {
  const { t } = useTranslation();
  const { stockSourceTypeUUID } = useConfig<ConfigObject>();
  const [search, setSearch] = useState('');
  const [typeUuid, setTypeUuid] = useState('');
  const { items: sourceTypes } = useConcept(stockSourceTypeUUID);
  const getType = ({ sourceType }: StockSource) =>
    sourceTypes.answers?.find(({ uuid }) => uuid === sourceType?.uuid)?.display ?? sourceType?.display;
  // The server answers with every source at once.
  const { error, isLoading, items, mutate } = useStockSources({ totalCount: true, v: ResourceRepresentation.Default });
  const pages = useLocalPages<StockSource>(
    items.results?.filter(
      (source) =>
        (!typeUuid || source.sourceType?.uuid === typeUuid) &&
        matchesSearch([source.name, source.acronym, getType(source)], search),
    ),
    JSON.stringify([search, typeUuid]),
  );

  const editSource = (source: StockSource) =>
    openStockForm('stock-sources-form-workspace', {
      model: source,
      workspaceTitle: t('editStockSource', 'Edit stock source'),
    });

  return (
    <ListPage
      {...pages}
      actions={
        <RequirePrivilege hideUnauthorized privilege={stockManagementSourcesEditPrivilege}>
          <AddStockSourceActionButton />
        </RequirePrivilege>
      }
      columns={[
        {
          header: t('name', 'Name'),
          key: 'name',
          text: 'long',
          render: (source) => (
            <RequirePrivilege fallback={source.name} privilege={stockManagementSourcesEditPrivilege}>
              <RowButton onClick={() => editSource(source)}>{source.name}</RowButton>
            </RequirePrivilege>
          ),
        },
        { header: t('acronym', 'Acronym'), key: 'acronym', render: ({ acronym }) => acronym },
        { header: t('sourceType', 'Source type'), key: 'sourceType', render: getType },
      ]}
      emptyText={t('noSourcesToDisplay', 'No stock sources to display')}
      error={error}
      filters={
        sourceTypes.answers?.length ? (
          <ListFilter
            label={t('sourceType', 'Source type')}
            onChange={setTypeUuid}
            options={sourceTypes.answers.map(({ display, uuid }) => ({ label: display, value: uuid }))}
            value={typeUuid}
          />
        ) : null
      }
      isFiltered={Boolean(search.trim() || typeUuid)}
      isLoading={isLoading}
      onClear={() => {
        setSearch('');
        setTypeUuid('');
      }}
      onRefresh={() => mutate()}
      renderActions={({ name, uuid }) => (
        <RequirePrivilege hideUnauthorized privilege={stockManagementSourcesEditPrivilege}>
          <StockSourcesDeleteActionMenu name={name} uuid={uuid} />
        </RequirePrivilege>
      )}
      search={{ label: t('searchSources', 'Search sources'), onChange: setSearch, value: search }}
      title={t('sources', 'Sources')}
    />
  );
};

export default StockSources;
