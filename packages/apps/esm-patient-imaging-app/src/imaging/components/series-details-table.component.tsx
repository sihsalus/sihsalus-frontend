import { InlineLoading, OverflowMenuItem } from '@carbon/react';
import { showModal } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStudySeries } from '../../api';
import { type OrthancConfiguration } from '../../types';
import { seriesDeleteConfirmationDialog } from '../constants';
import { compareDicomNumbers, formatDicomDate } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import { useImagingLabels } from '../utils/use-imaging-labels';
import ImagingReadError from './imaging-read-error.component';
import { RowMenu, ViewImagesLink } from './imaging-row-actions.component';
import { ImagingTable } from './imaging-table.component';
import styles from './imaging-table.scss';
import InstancesDetailsTable from './instances-details-table.component';

export interface SeriesDetailsTableProps {
  studyId: number;
  studyInstanceUID: string;
  patientUuid: string;
  orthancConfig: OrthancConfiguration;
  /** Off by default: while linking studies, the rows may belong to other patients. */
  canDelete?: boolean;
}

const SeriesDetailsTable: React.FC<SeriesDetailsTableProps> = ({
  studyId,
  studyInstanceUID,
  patientUuid,
  orthancConfig,
  canDelete = false,
}) => {
  const { t } = useTranslation();
  const { canWrite } = useImagingAccess();
  const { modality, seriesName } = useImagingLabels();
  const { data, error, isLoading } = useStudySeries(studyId);
  const seriesList = useMemo(
    () => [...(data ?? [])].sort((a, b) => compareDicomNumbers(a.seriesNumber, b.seriesNumber)),
    [data],
  );

  const launchDeleteSeriesDialog = (orthancSeriesUID: string) => {
    const dispose = showModal(seriesDeleteConfirmationDialog, {
      closeDeleteModal: () => dispose(),
      orthancSeriesUID,
      studyId,
      patientUuid,
    });
  };

  if (error) return <ImagingReadError error={error} headerTitle={t('series', 'Series')} />;
  if (isLoading) return <InlineLoading description={t('loadingSeries', 'Loading series...')} />;
  if (!seriesList.length) {
    return <p className={styles.noMatches}>{t('NoSeriesAvailable', 'This study has no series.')}</p>;
  }

  return (
    <ImagingTable
      columns={[
        { key: 'series', header: t('series', 'Series'), render: seriesName },
        {
          key: 'modality',
          header: t('modality', 'Type of exam'),
          render: (series) => modality(series.modality),
        },
        {
          key: 'seriesDate',
          header: t('seriesDate', 'Date'),
          collapsible: true,
          noWrap: true,
          render: (series) => formatDicomDate(series.seriesDate),
        },
      ]}
      getId={(series) => series.seriesInstanceUID}
      getName={seriesName}
      items={seriesList}
      label={t('series', 'Series')}
      renderActions={(series) => (
        <>
          <ViewImagesLink
            name={seriesName(series)}
            orthancConfiguration={orthancConfig}
            seriesInstanceUID={series.seriesInstanceUID}
            studyInstanceUID={studyInstanceUID}
          />
          <RowMenu name={seriesName(series)}>
            {canDelete && canWrite && (
              <OverflowMenuItem
                className={styles.menuItem}
                isDelete
                itemText={t('removeSeries', 'Remove series')}
                onClick={() => launchDeleteSeriesDialog(series.orthancSeriesUID)}
              />
            )}
          </RowMenu>
        </>
      )}
      renderDetails={(series) => (
        <InstancesDetailsTable
          seriesInstanceUID={series.seriesInstanceUID}
          seriesModality={series.modality}
          studyId={studyId}
        />
      )}
    />
  );
};

export default SeriesDetailsTable;
