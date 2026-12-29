import { Button } from '@carbon/react';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import { ListPage, RowButton, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useBedTags, useRefreshBeds, useWards } from '../beds.resource';
import { type BedTagFormProps } from './bed-tag-form.workspace';

const openBedTagForm = (props: BedTagFormProps) => launchWorkspace2('bed-tag-form-workspace', props);

const BedTagAdministrationTable: React.FC = () => {
  const { t } = useTranslation();
  const { data: tags, error: tagsFailure, isLoading } = useBedTags();
  const { data: wards, error: wardsFailure } = useWards();
  const refresh = useRefreshBeds();
  const pages = useLocalPages(tags, '');
  const beds = wards?.flatMap((ward) => ward.beds);

  return (
    <ListPage
      {...pages}
      actions={
        <Button onClick={() => openBedTagForm({})} size="md">
          {t('addBedTag', 'Add bed tag')}
        </Button>
      }
      columns={[
        {
          header: t('tag', 'Tag'),
          key: 'tag',
          render: ({ name, uuid }) => <RowButton onClick={() => openBedTagForm({ tagUuid: uuid })}>{name}</RowButton>,
        },
        {
          header: t('beds', 'Beds'),
          key: 'beds',
          render: (tag) => beds?.filter(({ tags: ofBed }) => ofBed.some(({ uuid }) => uuid === tag.uuid)).length,
        },
      ]}
      description={t('bedTagsDescription', 'What sets a bed apart: with oxygen, next to the window.')}
      emptyText={t('noBedTags', 'No bed tags have been added yet.')}
      error={tagsFailure ?? wardsFailure}
      isLoading={isLoading}
      onRefresh={refresh}
      title={t('bedTags', 'Bed tags')}
    />
  );
};

export default BedTagAdministrationTable;
