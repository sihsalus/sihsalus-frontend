import { Button } from '@carbon/react';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import {
  ListFilter,
  ListPage,
  matchesSearch,
  RowButton,
  RowNote,
  useLocalPages,
} from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { type Bed, useRefreshBeds, useWards } from '../beds.resource';
import { type BedFormProps } from './bed-form.workspace';
import { availableStatus, BedStatusTag, useBedStatuses } from './bed-status.component';

const openBedForm = (props: BedFormProps) => launchWorkspace2('bed-form-workspace', props);

/** What the beds have, without repeating it and in the order of its names. */
const toOptions = (items: Array<{ name: string; uuid: string }>) =>
  [...new Map(items.map(({ name, uuid }) => [uuid, { label: name, value: uuid }])).values()].sort((first, second) =>
    first.label.localeCompare(second.label),
  );

const BedAdministrationTable: React.FC = () => {
  const { t } = useTranslation();
  const statuses = useBedStatuses();
  const { data: wards = [], error, isLoading } = useWards();
  const refresh = useRefreshBeds();
  const [search, setSearch] = useState('');
  // The filters are in the address, so the summary can open the list with one of them.
  const [params, setParams] = useSearchParams();
  const beds = wards.flatMap((ward) => ward.beds);

  const filters = [
    {
      getValues: ({ ward }: Bed) => [ward.uuid],
      label: t('ward', 'Ward'),
      name: 'ward',
      options: wards.map(({ name, uuid }) => ({ label: name, value: uuid })),
    },
    {
      getValues: ({ status }: Bed) => [status],
      label: t('status', 'Status'),
      name: 'status',
      options: statuses,
    },
    {
      getValues: ({ type }: Bed) => [type?.uuid],
      label: t('type', 'Type'),
      name: 'type',
      options: toOptions(beds.flatMap(({ type }) => type ?? [])),
    },
    {
      getValues: ({ tags }: Bed) => tags.map(({ uuid }) => uuid),
      label: t('tag', 'Tag'),
      name: 'tag',
      options: toOptions(beds.flatMap(({ tags }) => tags)),
    },
  ].map((filter) => {
    const value = params.get(filter.name) ?? '';
    return { ...filter, value: filter.options.some((option) => option.value === value) ? value : '' };
  });
  const chosenWard = wards.find(({ uuid }) => uuid === filters[0].value);
  const bedsOfWard = chosenWard?.beds ?? beds;

  const chosenBeds = beds.filter(
    (bed) =>
      filters.every(({ getValues, value }) => !value || getValues(bed).includes(value)) &&
      matchesSearch(
        [bed.number, bed.ward.name, bed.place, bed.type?.name, ...bed.tags.map(({ name }) => name)].join(' '),
        search,
      ),
  );
  const pages = useLocalPages(chosenBeds, JSON.stringify([search, ...filters.map(({ value }) => value)]));

  const setFilter = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) {
          next.set(name, value);
        } else {
          next.delete(name);
        }
        return next;
      },
      { replace: true },
    );

  return (
    <ListPage
      {...pages}
      actions={
        <Button disabled={!wards.length} onClick={() => openBedForm({ wardUuid: chosenWard?.uuid })} size="md">
          {t('addBed', 'Add bed')}
        </Button>
      }
      columns={[
        {
          header: t('bed', 'Bed'),
          key: 'bed',
          render: ({ number, uuid }) => <RowButton onClick={() => openBedForm({ bedUuid: uuid })}>{number}</RowButton>,
          text: 'short',
        },
        { header: t('status', 'Status'), key: 'status', render: ({ status }) => <BedStatusTag status={status} /> },
        {
          header: t('ward', 'Ward'),
          key: 'ward',
          render: ({ place, ward }) => (
            <>
              <p>{ward.name}</p>
              {place === ward.name ? null : <RowNote>{place}</RowNote>}
            </>
          ),
        },
        {
          header: t('type', 'Type'),
          key: 'type',
          render: ({ tags, type }) => (
            <>
              <p>{type?.displayName}</p>
              {tags.length ? <RowNote>{tags.map(({ name }) => name).join(' · ')}</RowNote> : null}
            </>
          ),
        },
      ]}
      description={
        bedsOfWard.length
          ? t('bedsAvailable', '{{available}} of {{count}} beds available', {
              available: bedsOfWard.filter(({ status }) => status === availableStatus).length,
              count: bedsOfWard.length,
            })
          : undefined
      }
      emptyText={
        wards.length
          ? t('noBeds', 'No beds have been added yet.')
          : t('noWards', 'There are no wards for inpatients. Ask the system administrator to set them up.')
      }
      error={error}
      filters={filters
        .filter(({ options }) => options.length)
        .map(({ label, name, options, value }) => (
          <ListFilter
            key={name}
            label={label}
            onChange={(next) => setFilter(name, next)}
            options={options}
            value={value}
          />
        ))}
      // A ward that has no beds is not a search without results.
      isFiltered={bedsOfWard.length > 0}
      isLoading={isLoading}
      onClear={() => {
        setSearch('');
        setParams({}, { replace: true });
      }}
      onRefresh={refresh}
      search={{ label: t('searchBeds', 'Search beds'), onChange: setSearch, value: search }}
      title={t('beds', 'Beds')}
    />
  );
};

export default BedAdministrationTable;
