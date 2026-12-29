import { Button } from '@carbon/react';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import { ListPage, RowButton, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useBedTypes, useRefreshBeds, useWards } from '../beds.resource';
import { type BedTypeFormProps } from './bed-type-form.workspace';

const openBedTypeForm = (props: BedTypeFormProps) => launchWorkspace2('bed-type-form-workspace', props);

const BedTypeAdministrationTable: React.FC = () => {
  const { t } = useTranslation();
  const { data: types, error: typesFailure, isLoading } = useBedTypes();
  const { data: wards, error: wardsFailure } = useWards();
  const refresh = useRefreshBeds();
  const pages = useLocalPages(types, '');
  const beds = wards?.flatMap((ward) => ward.beds);

  return (
    <ListPage
      {...pages}
      actions={
        <Button onClick={() => openBedTypeForm({})} size="md">
          {t('addBedType', 'Add bed type')}
        </Button>
      }
      columns={[
        {
          header: t('type', 'Type'),
          key: 'type',
          render: ({ description, name, uuid }) => (
            <>
              <RowButton onClick={() => openBedTypeForm({ typeUuid: uuid })}>{name}</RowButton>
              {description ? <RowNote>{description}</RowNote> : null}
            </>
          ),
        },
        {
          header: t('beds', 'Beds'),
          key: 'beds',
          render: ({ uuid }) => beds?.filter(({ type }) => type?.uuid === uuid).length,
        },
        { header: t('shortName', 'Short name'), key: 'shortName', render: ({ displayName }) => displayName },
      ]}
      description={t('bedTypesDescription', 'What a bed is: a standard bed, a crib, a stretcher.')}
      emptyText={t('noBedTypes', 'No bed types have been added yet.')}
      error={typesFailure ?? wardsFailure}
      isLoading={isLoading}
      onRefresh={refresh}
      title={t('bedTypes', 'Bed types')}
    />
  );
};

export default BedTypeAdministrationTable;
