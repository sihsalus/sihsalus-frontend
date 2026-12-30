import { OverflowMenuItem, Tag } from '@carbon/react';
import { showModal } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type DicomStudy } from '../../types';
import { studyComparisonDialog, studyDeleteConfirmationDialog, studyUnlinkConfirmationDialog } from '../constants';
import {
  buildOhifViewerUrl,
  buildOrthancStudyUrl,
  compareStudyDates,
  formatDicomDate,
  formatDicomPersonName,
  openInNewWindow,
} from '../utils/help';
import { hasDifferentPatientData, needsComparisonReview } from '../utils/study-comparison';
import { useImagingAccess } from '../utils/use-imaging-access';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { RowMenu, ViewImagesLink } from './imaging-row-actions.component';
import { DetailList, ImagingTable } from './imaging-table.component';
import styles from './imaging-table.scss';
import SearchableStudies from './searchable-studies.component';
import SeriesDetailsTable from './series-details-table.component';

export interface StudyDetailsTableProps {
  studies: Array<DicomStudy>;
  patientUuid: string;
}

const StudiesDetailTable: React.FC<StudyDetailsTableProps> = ({ studies, patientUuid }) => {
  const { t } = useTranslation();
  const { canWrite, isOnline } = useImagingAccess();
  const { studyName, studyNameWithDate } = useImagingLabels();
  const newestStudies = useMemo(() => [...studies].sort((a, b) => compareStudyDates(a, b) || b.id - a.id), [studies]);

  const launchDeleteDialog = (studyId: number) => {
    const dispose = showModal(studyDeleteConfirmationDialog, {
      closeDeleteModal: () => dispose(),
      studyId,
      patientUuid,
    });
  };

  const launchUnlinkDialog = (studyId: number) => {
    const dispose = showModal(studyUnlinkConfirmationDialog, {
      closeUnlinkModal: () => dispose(),
      studyId,
      patientUuid,
    });
  };

  const launchComparisonDialog = ({ id, comparisonResult }: DicomStudy) => {
    const dispose = showModal(studyComparisonDialog, {
      closeLinkingStudyModal: () => dispose(),
      comparisonResult,
      studyId: id,
      patientUuid,
    });
  };

  return (
    <SearchableStudies studies={newestStudies}>
      {(matchingStudies) => (
        <ImagingTable
          columns={[
            {
              key: 'study',
              header: t('study', 'Study'),
              render: (study) => (
                <span className={styles.nameWithTag}>
                  {studyName(study)}
                  {hasDifferentPatientData(study) && (
                    <Tag size="sm" type="red">
                      {t('patientDataDiffer', 'Check the patient')}
                    </Tag>
                  )}
                </span>
              ),
            },
            {
              key: 'studyDate',
              header: t('studyDate', 'Date'),
              noWrap: true,
              render: (study) => formatDicomDate(study.studyDate),
            },
            {
              key: 'patientName',
              header: t('patientName', 'Name in the study'),
              render: (study) => formatDicomPersonName(study.patientName),
            },
          ]}
          getId={(study) => study.id}
          getName={studyNameWithDate}
          items={matchingStudies}
          label={t('Studies', 'Studies')}
          renderActions={(study) => {
            const name = studyNameWithDate(study);
            // Without the SIHSALUS viewer, the main action already opens Orthanc.
            const orthancUrl =
              buildOhifViewerUrl([], study.orthancConfiguration) &&
              buildOrthancStudyUrl(study.orthancConfiguration, study.studyInstanceUID);

            return (
              <>
                <ViewImagesLink
                  name={name}
                  orthancConfiguration={study.orthancConfiguration}
                  studyInstanceUID={study.studyInstanceUID}
                />
                <RowMenu name={name}>
                  {canWrite && needsComparisonReview(study) && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      itemText={t('compareWithRequest', 'Compare with the request')}
                      onClick={() => launchComparisonDialog(study)}
                    />
                  )}
                  {orthancUrl && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      disabled={!isOnline}
                      itemText={t('orthancExplorer2', 'Open in Orthanc')}
                      onClick={() => openInNewWindow(orthancUrl)}
                    />
                  )}
                  {canWrite && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      itemText={t('unlinkStudy', 'Unlink from this patient')}
                      onClick={() => launchUnlinkDialog(study.id)}
                    />
                  )}
                  {canWrite && (
                    <OverflowMenuItem
                      className={styles.menuItem}
                      hasDivider
                      isDelete
                      itemText={t('removeStudy', 'Delete study')}
                      onClick={() => launchDeleteDialog(study.id)}
                    />
                  )}
                </RowMenu>
              </>
            );
          }}
          renderDetails={(study) => (
            <>
              <SeriesDetailsTable
                canDelete
                orthancConfig={study.orthancConfiguration}
                patientUuid={patientUuid}
                studyId={study.id}
                studyInstanceUID={study.studyInstanceUID}
              />
              <DetailList
                items={[
                  { label: t('studyInstanceUID', 'Study UID'), value: study.studyInstanceUID },
                  { label: t('imagingServer', 'Imaging server'), value: study.orthancConfiguration.orthancBaseUrl },
                ]}
              />
            </>
          )}
        />
      )}
    </SearchableStudies>
  );
};

export default StudiesDetailTable;
