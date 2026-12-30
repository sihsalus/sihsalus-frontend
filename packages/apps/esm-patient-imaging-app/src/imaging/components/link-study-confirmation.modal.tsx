import {
  Button,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { updateStudyLinkStatus, useStudiesByPatient } from '../../api';
import { parseStudyComparison } from '../utils/study-comparison';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { useImagingOperation } from '../utils/use-imaging-operation';
import styles from './modal.scss';

/** The status the server keeps for a study linked by a person. */
const confirmedByUser = 0;

interface LinkStudyModalProps {
  closeLinkingStudyModal: () => void;
  comparisonResult: string;
  studyId: number;
  patientUuid: string;
}

/** Shows what differs between a received study and its request, so a person can accept the link. */
const LinkingStudyModal: React.FC<LinkStudyModalProps> = ({
  closeLinkingStudyModal,
  comparisonResult,
  studyId,
  patientUuid,
}) => {
  const { t } = useTranslation();
  const { comparisonField, comparisonValue } = useImagingLabels();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(`${patientUuid}:${studyId}`);
  const { mutate } = useStudiesByPatient(patientUuid);
  const comparison = useMemo(() => parseStudyComparison(comparisonResult), [comparisonResult]);

  const handleConfirmLinkingStudy = useCallback(async () => {
    if (!comparison) return;
    const controller = start();
    if (!controller) return;
    try {
      await updateStudyLinkStatus(confirmedByUser, studyId, controller);
      if (!isCurrent(controller)) return;
      void Promise.resolve()
        .then(() => mutate())
        .catch(() => {
          /* The patient study list exposes refresh errors. */
        });
      closeLinkingStudyModal();
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('linkStudyConfirm', 'Study confirmed'),
      });
    } catch {
      if (!isCurrent(controller)) return;
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('errorStudyLinking', 'The study could not be confirmed'),
        subtitle: t(
          'imagingOperationFailed',
          'The operation could not be completed. Refresh and check the result before trying again.',
        ),
      });
    } finally {
      finish(controller);
    }
  }, [closeLinkingStudyModal, studyId, mutate, t, start, isCurrent, finish, comparison]);

  return (
    <div>
      <ModalHeader closeModal={closeLinkingStudyModal} title={t('compareWithRequest', 'Compare with the request')} />
      <ModalBody>
        <p className={styles.explanation}>
          {t(
            'comparisonDifferences',
            'The study differs from the request in these data. Check that it is the same patient and exam.',
          )}
        </p>
        {comparison?.differences.length ? (
          <TableContainer>
            <Table
              aria-label={t('compareWithRequest', 'Compare with the request')}
              className={styles.comparison}
              size="lg"
            >
              <TableHead>
                <TableRow>
                  <TableHeader>{t('dataName', 'Data')}</TableHeader>
                  <TableHeader>{t('fromOpenmrs', 'In the request')}</TableHeader>
                  <TableHeader>{t('fromPacs', 'In the study')}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {comparison.differences.map(({ tag, fromOpenmrs, fromPacs }) => (
                  <TableRow key={tag}>
                    <TableCell>{comparisonField(tag)}</TableCell>
                    <TableCell>{comparisonValue(tag, fromOpenmrs) || '—'}</TableCell>
                    <TableCell>{comparisonValue(tag, fromPacs) || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <p>{t('noComparisonData', 'No comparison data available')}</p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeLinkingStudyModal} data-testid="footer-close-button">
          {t('close', 'Close')}
        </Button>
        <Button onClick={handleConfirmLinkingStudy} disabled={isPending || !canWrite || !comparison}>
          {t('confirm', 'It is correct')}
        </Button>
      </ModalFooter>
    </div>
  );
};

export default LinkingStudyModal;
