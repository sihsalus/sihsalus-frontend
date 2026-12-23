import { Tag } from '@carbon/react';
import { Link, Unlink } from '@carbon/react/icons';
import { EmptyState } from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DicomStudy, type StudiesWithScores } from '../../types';
import { compareStudyDates, formatDicomDate, formatDicomPersonName } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { RowButton, ViewImagesLink } from './imaging-row-actions.component';
import { DetailList, ImagingTable } from './imaging-table.component';
import styles from './imaging-table.scss';
import SearchableStudies from './searchable-studies.component';
import SeriesDetailsTable from './series-details-table.component';

export interface AssignStudiesTableProps {
  data?: StudiesWithScores | null;
  patientUuid: string;
  isPending?: boolean;

  assignStudyFunction: (study: DicomStudy, isAssign: boolean) => Promise<boolean>;
}

const AssignStudiesTable: React.FC<AssignStudiesTableProps> = ({
  data,
  patientUuid,
  isPending = false,
  assignStudyFunction,
}) => {
  const { t } = useTranslation();
  const { canWrite } = useImagingAccess();
  const { studyName, studyNameWithDate } = useImagingLabels();
  const [assignedStudies, setAssignedStudies] = useState<Record<number, boolean>>({});
  const [pendingStudies, setPendingStudies] = useState<Set<number>>(new Set());
  const pending = useRef(new Set<number>());
  const context = useRef(patientUuid);
  context.current = patientUuid;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Patient changes must reset pending writes and confirmed links.
  useEffect(() => {
    pending.current = new Set();
    setPendingStudies(new Set());
    setAssignedStudies({});
    return () => {
      pending.current = new Set();
    };
  }, [patientUuid]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: A new server response replaces locally confirmed links.
  useEffect(() => setAssignedStudies({}), [data]);

  const bestMatches = useMemo(
    () =>
      [...(data?.studies ?? [])].sort(
        (a, b) => (getScore(data, b) ?? -1) - (getScore(data, a) ?? -1) || compareStudyDates(a, b),
      ),
    [data],
  );

  const isLinked = (study: DicomStudy) => assignedStudies[study.id] ?? study.mrsPatientUuid === patientUuid;
  const isLinkedToAnotherPatient = (study: DicomStudy) =>
    !!study.mrsPatientUuid && study.mrsPatientUuid !== patientUuid;
  const getStudyLabel = (study: DicomStudy) =>
    [formatDicomPersonName(study.patientName), studyNameWithDate(study)].filter(Boolean).join(', ');

  const handleAssignChange = async (study: DicomStudy, isAssign: boolean) => {
    if (!canWrite || pending.current.has(study.id) || isLinkedToAnotherPatient(study)) return;
    const requests = pending.current;
    requests.add(study.id);
    setPendingStudies(new Set(requests));
    try {
      const succeeded = await assignStudyFunction(study, isAssign);
      if (succeeded && context.current === patientUuid && pending.current === requests) {
        setAssignedStudies((previous) => ({ ...previous, [study.id]: isAssign }));
      }
    } catch {
      // The caller reports the error; preserve the last confirmed link.
    } finally {
      requests.delete(study.id);
      if (context.current === patientUuid && pending.current === requests) {
        setPendingStudies(new Set(requests));
      }
    }
  };

  if (!bestMatches.length) {
    return <EmptyState displayText={t('Studies', 'Studies')} headerTitle={t('Studies', 'Studies')} />;
  }

  return (
    <SearchableStudies studies={bestMatches}>
      {(matchingStudies) => (
        <ImagingTable
          columns={[
            {
              key: 'patientName',
              header: t('patientName', 'Name in the study'),
              render: (study) => (
                <span className={styles.nameWithTag}>
                  {formatDicomPersonName(study.patientName) || '—'}
                  {isLinkedToAnotherPatient(study) ? (
                    <span className={styles.secondaryText}>
                      {t(
                        'assignedAnotherPatient',
                        'Linked to another patient. If it is a mistake, unlink it first in that chart.',
                      )}
                    </span>
                  ) : (
                    isLinked(study) && (
                      <Tag size="sm" type="green">
                        {t('linked', 'Linked')}
                      </Tag>
                    )
                  )}
                </span>
              ),
            },
            { key: 'study', header: t('study', 'Study'), render: studyName },
            {
              key: 'studyDate',
              header: t('studyDate', 'Date'),
              noWrap: true,
              render: (study) => formatDicomDate(study.studyDate),
            },
            {
              key: 'score',
              header: t('Score', 'Match'),
              collapsible: true,
              render: (study) => {
                const score = getScore(data, study);
                return Number.isFinite(score) && `${score}%`;
              },
            },
          ]}
          getId={(study) => study.id}
          getName={getStudyLabel}
          items={matchingStudies}
          label={t('Studies', 'Studies')}
          renderActions={(study) => (
            <>
              <ViewImagesLink
                name={getStudyLabel(study)}
                orthancConfiguration={study.orthancConfiguration}
                studyInstanceUID={study.studyInstanceUID}
              />
              {!isLinkedToAnotherPatient(study) && (
                <RowButton
                  disabled={!canWrite || isPending || pendingStudies.has(study.id)}
                  name={getStudyLabel(study)}
                  onClick={() => void handleAssignChange(study, !isLinked(study))}
                  renderIcon={isLinked(study) ? Unlink : Link}
                >
                  {isLinked(study) ? t('unlink', 'Unlink') : t('link', 'Link')}
                </RowButton>
              )}
            </>
          )}
          renderDetails={(study) => (
            <>
              <SeriesDetailsTable
                orthancConfig={study.orthancConfiguration}
                patientUuid={patientUuid}
                studyId={study.id}
                studyInstanceUID={study.studyInstanceUID}
              />
              <DetailList items={[{ label: t('studyInstanceUID', 'Study UID'), value: study.studyInstanceUID }]} />
            </>
          )}
        />
      )}
    </SearchableStudies>
  );
};

function getScore(data: StudiesWithScores | null | undefined, { studyInstanceUID }: DicomStudy): number | undefined {
  return data?.scores instanceof Map ? data.scores.get(studyInstanceUID) : data?.scores?.[studyInstanceUID];
}

export default AssignStudiesTable;
