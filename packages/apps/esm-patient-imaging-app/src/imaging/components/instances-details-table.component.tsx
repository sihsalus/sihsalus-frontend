import { InlineLoading } from '@carbon/react';
import { View } from '@carbon/react/icons';
import { showModal } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStudyInstances } from '../../api';
import { type Instance } from '../../types';
import { instancePreviewDialog } from '../constants';
import { compareDicomNumbers } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import ImagingReadError from './imaging-read-error.component';
import { RowButton } from './imaging-row-actions.component';
import { ImagingTable } from './imaging-table.component';
import styles from './imaging-table.scss';

/** Radiotherapy objects hold structures and doses, not pictures. */
const modalitiesWithoutPreview = ['RTSTRUCT', 'RTDOSE'];

export interface InstancesDetailsTableProps {
  studyId: number;
  seriesInstanceUID: string;
  seriesModality: string;
}

const InstancesDetailsTable: React.FC<InstancesDetailsTableProps> = ({
  studyId,
  seriesInstanceUID,
  seriesModality,
}) => {
  const { t } = useTranslation();
  const { isOnline } = useImagingAccess();
  const { data, error, isLoading } = useStudyInstances(studyId, seriesInstanceUID);
  const instances = useMemo(
    () => [...(data ?? [])].sort((a, b) => compareDicomNumbers(a.instanceNumber, b.instanceNumber)),
    [data],
  );

  const getImageName = (instance: Instance) =>
    t('imageWithNumber', 'Image {{number}}', { number: instance.instanceNumber || '—' });

  const launchPreview = (instance: Instance) => {
    const dispose = showModal(instancePreviewDialog, {
      closeInstancePreviewModal: () => dispose(),
      imageName: getImageName(instance),
      orthancInstanceUID: instance.orthancInstanceUID,
      studyId,
    });
  };

  if (error) return <ImagingReadError error={error} headerTitle={t('instances', 'Images')} />;
  if (isLoading) return <InlineLoading description={t('loadingInstances', 'Loading images...')} />;
  if (!instances.length) {
    return <p className={styles.noMatches}>{t('noImagesAvailable', 'This series has no images.')}</p>;
  }

  return (
    <ImagingTable
      columns={[
        {
          key: 'image',
          header: t('image', 'Image'),
          render: (instance) => (
            <>
              {getImageName(instance)}
              {Number(instance.numberOfFrames) > 1 && (
                <span className={styles.secondaryText}>
                  {`${t('numberOfFrames', 'Frames')}: ${instance.numberOfFrames}`}
                </span>
              )}
            </>
          ),
        },
      ]}
      getId={(instance) => instance.sopInstanceUID}
      getName={getImageName}
      items={instances}
      label={t('instances', 'Images')}
      renderActions={(instance) =>
        modalitiesWithoutPreview.includes(seriesModality) ? (
          <span className={styles.unavailable}>{t('previewUnavailable', 'Preview unavailable')}</span>
        ) : (
          <RowButton
            disabled={!isOnline}
            name={getImageName(instance)}
            onClick={() => launchPreview(instance)}
            renderIcon={View}
          >
            {t('previewImage', 'Preview')}
          </RowButton>
        )
      }
    />
  );
};

export default InstancesDetailsTable;
