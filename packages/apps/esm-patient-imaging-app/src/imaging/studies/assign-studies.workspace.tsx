import { Button, ButtonSet, DataTableSkeleton, Form, Row } from '@carbon/react';
import { ExtensionSlot, showSnackbar, useLayoutType } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { assignStudy, useStudiesByConfig, useStudiesByPatient } from '../../api';
import { type DicomStudy, type OrthancConfiguration } from '../../types';
import AssignStudiesTable from '../components/assign-studies-table.component';
import ImagingReadError from '../components/imaging-read-error.component';
import styles from '../imaging-form.scss';
import { useImagingOperation } from '../utils/use-imaging-operation';

interface AssignStudiesWorkspaceProps extends DefaultPatientWorkspaceProps {
  configuration: OrthancConfiguration;
}

const AssignStudiesWorkspace: React.FC<AssignStudiesWorkspaceProps> = ({
  patientUuid,
  configuration,
  closeWorkspace,
}) => {
  const { t } = useTranslation();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(`${patientUuid}:${configuration.id}`);
  const isTablet = useLayoutType() === 'tablet';
  const patientState = useMemo(() => ({ patientUuid }), [patientUuid]);
  const { mutate } = useStudiesByPatient(patientUuid);

  const {
    data: studiesData,
    error: assignStudyError,
    isLoading: isLoadingStudies,
    mutate: refreshCandidates,
  } = useStudiesByConfig(configuration, patientUuid);

  async function assignStudyFunction(study: DicomStudy, isAssign: boolean): Promise<boolean> {
    if (
      study.orthancConfiguration?.id !== configuration.id ||
      (study.mrsPatientUuid && study.mrsPatientUuid !== patientUuid)
    )
      return false;
    const abortController = start();
    if (!abortController) return false;
    try {
      await assignStudy(study.id, patientUuid, isAssign, abortController);
      if (!isCurrent(abortController)) return false;
      const refreshed = await refreshCandidates();
      if (!isCurrent(abortController)) return false;
      const current = refreshed?.data?.studies?.find((candidate) => candidate.id === study.id);
      if (!current || (isAssign ? current.mrsPatientUuid !== patientUuid : !!current.mrsPatientUuid)) {
        throw new Error('The current study assignment could not be confirmed.');
      }
      void Promise.resolve()
        .then(() => mutate())
        .catch(() => {
          /* The patient study list exposes refresh errors. */
        });
      showSnackbar({
        kind: 'success',
        title: isAssign
          ? t('studyAssigned', 'Study linked to this patient')
          : t('studyUnlinked', 'Study unlinked from this patient'),
      });
      return true;
    } catch {
      if (!isCurrent(abortController)) return false;
      showSnackbar({
        title: isAssign
          ? t('errorAssignStudy', 'The study could not be linked')
          : t('errorUnlinkingStudy', 'The study could not be unlinked'),
        kind: 'error',
        subtitle: t(
          'imagingOperationFailed',
          'The operation could not be completed. Refresh and check the result before trying again.',
        ),
        isLowContrast: false,
      });
      return false;
    } finally {
      finish(abortController);
    }
  }

  return (
    <Form className={styles.form} id="assignStudies">
      {isTablet ? (
        <Row className={styles.header}>
          <ExtensionSlot name="patient-details-header-slot" state={patientState} />
        </Row>
      ) : null}
      <div className={styles.container}>
        {isLoadingStudies ? (
          <DataTableSkeleton role="progressbar" showHeader={false} showToolbar={false} zebra />
        ) : assignStudyError ? (
          <ImagingReadError error={assignStudyError} headerTitle={t('Studies', 'Studies')} />
        ) : (
          <AssignStudiesTable
            key={`${patientUuid}:${configuration.id}`}
            isPending={isPending || !canWrite}
            data={studiesData}
            patientUuid={patientUuid}
            assignStudyFunction={assignStudyFunction}
          />
        )}
      </div>
      <ButtonSet className={styles.buttonSet}>
        <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace()}>
          {t('close', 'Close')}
        </Button>
      </ButtonSet>
    </Form>
  );
};

export default AssignStudiesWorkspace;
