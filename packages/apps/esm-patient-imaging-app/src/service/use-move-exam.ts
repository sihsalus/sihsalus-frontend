import { showSnackbar } from '@openmrs/esm-framework';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { imagingServiceEditPrivilege } from '../imaging/constants';
import { useImagingAccess } from '../imaging/utils/use-imaging-access';
import {
  ExamConflictError,
  type ExamStatus,
  type ImagingOrder,
  moveExam,
  useRefreshImagingOrders,
} from './imaging-orders.resource';

interface MoveOptions {
  /** What the user reads when the exam moves. */
  title: string;
  /** Reason for a rejection. An empty one clears the previous reason. */
  comment?: string;
  undoTitle?: string;
}

export const getPatientName = ({ patient }: ImagingOrder) => patient.person?.display ?? patient.display ?? '';
export const getExamName = (order: ImagingOrder) => `${order.concept.display}, ${getPatientName(order)}`;

/** Moves exams between the lists of the service, one at a time, and says how it went. */
export function useMoveExam() {
  const { t } = useTranslation();
  const { canWrite } = useImagingAccess(imagingServiceEditPrivilege);
  const refreshOrders = useRefreshImagingOrders();
  const isBusy = useRef(false);
  const [isMoving, setIsMoving] = useState(false);

  const move = async (
    order: ImagingOrder,
    status: ExamStatus,
    { title, comment, undoTitle }: MoveOptions,
  ): Promise<boolean> => {
    if (!canWrite || isBusy.current) return false;
    isBusy.current = true;
    setIsMoving(true);
    try {
      await moveExam(order, status, comment);
      void refreshOrders(order.uuid);
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title,
        subtitle: getExamName(order),
        ...(undoTitle
          ? {
              actionButtonLabel: t('undo', 'Undo'),
              onActionButtonClick: () =>
                void move({ ...order, fulfillerStatus: status }, 'RECEIVED', { title: undoTitle }),
            }
          : {}),
      });
      return true;
    } catch (cause) {
      const isConflict = cause instanceof ExamConflictError;
      if (isConflict) void refreshOrders();
      showSnackbar({
        kind: 'error',
        title: isConflict
          ? t('examChanged', 'Somebody else already changed this exam')
          : t('examNotSaved', 'The change could not be saved'),
        subtitle: isConflict
          ? t('examChangedHelp', 'The list now shows its current state.')
          : t('tryAgain', 'Try again.'),
      });
      return false;
    } finally {
      isBusy.current = false;
      setIsMoving(false);
    }
  };

  return { canWrite, isMoving, move };
}
