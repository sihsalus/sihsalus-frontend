import { OverflowMenuItem, Tag } from '@carbon/react';
import { Checkmark, Document, Edit } from '@carbon/react/icons';
import {
  age,
  ConfigurableLink,
  formatDate,
  getCoreTranslation,
  launchWorkspace2,
  parseDate,
  showModal,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { getOrderPriority, splitOrderPriority } from '@openmrs/esm-patient-common-lib';
import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImagingConfig } from '../config-schema';
import { RowButton, RowMenu } from '../imaging/components/imaging-row-actions.component';
import { ImagingTable, type ImagingTableColumn } from '../imaging/components/imaging-table.component';
import tableStyles from '../imaging/components/imaging-table.scss';
import SearchableList from '../imaging/components/searchable-list.component';
import {
  clinicalChartPrivilege,
  imagingPrivilege,
  imagingReportModal,
  imagingReportWorkspace,
  rejectExamModal,
} from '../imaging/constants';
import { useImagingLabels } from '../imaging/utils/use-imaging-labels';
import { type ExamStage, getDueDate, type ImagingOrder } from './imaging-orders.resource';
import styles from './imaging-service.scss';
import { getExamName, getPatientName, useMoveExam } from './use-move-exam';

const genders = { M: 'male', F: 'female', O: 'other', U: 'unknown' } as const;

export const getRequester = ({ orderer }: ImagingOrder) => orderer?.person?.display ?? orderer?.display;

const getOrderText = (order: ImagingOrder) =>
  [
    getExamName(order),
    order.orderNumber,
    order.orderReasonNonCoded,
    getRequester(order),
    order.encounter.location?.display,
    ...(order.patient.identifiers ?? []).map(({ identifier }) => identifier),
  ].join(' ');

export function openImagingReport(order: ImagingOrder) {
  const closeModal = showModal(imagingReportModal, { closeModal: () => closeModal(), order, size: 'lg' });
}

interface ExamOrdersTableProps {
  label: string;
  orders: Array<ImagingOrder>;
  stage: ExamStage;
}

const ExamOrdersTable: React.FC<ExamOrdersTableProps> = ({ label, orders, stage }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { medicalRecordIdentifierTypeUuid } = useConfig<ImagingConfig>();
  const { orderPriority } = useImagingLabels();
  const { canWrite, isMoving, move } = useMoveExam();
  const canOpenChart = userHasAccess([clinicalChartPrivilege, imagingPrivilege], session?.user);

  const writeReport = (order: ImagingOrder) => launchWorkspace2(imagingReportWorkspace, { order });
  const rejectExam = (order: ImagingOrder) => {
    const closeModal = showModal(rejectExamModal, { closeModal: () => closeModal(), order });
  };
  const returnExam = (order: ImagingOrder) =>
    move(order, 'RECEIVED', { title: t('examReturned', 'The exam is to be performed again'), comment: '' });

  const describePatient = ({ patient: { identifiers, person } }: ImagingOrder) => {
    const gender = genders[person?.gender as keyof typeof genders];
    const medicalRecord = identifiers?.find(
      ({ identifierType, voided }) => !voided && identifierType?.uuid === medicalRecordIdentifierTypeUuid,
    );
    return [
      person?.birthdate && age(person.birthdate),
      gender && getCoreTranslation(gender),
      medicalRecord && `${medicalRecord.identifierType?.display} ${medicalRecord.identifier}`,
    ]
      .filter(Boolean)
      .join(', ');
  };

  const renderPriority = (order: ImagingOrder) => {
    const priority = getOrderPriority(order);
    if (priority === 'emergency' || priority === 'urgent') {
      return (
        <Tag size="sm" type="red">
          {orderPriority(order)}
        </Tag>
      );
    }
    return (
      <>
        {orderPriority(order)}
        {priority === 'scheduled' && <Secondary>{formatDate(getDueDate(order).toDate(), { time: false })}</Secondary>}
      </>
    );
  };

  const columns: Array<ImagingTableColumn<ImagingOrder>> = [
    {
      key: 'patient',
      header: t('patient', 'Patient'),
      render: (order) => (
        <>
          {canOpenChart ? (
            <ConfigurableLink to={`\${openmrsSpaBase}/patient/${order.patient.uuid}/chart/Imaging`}>
              {getPatientName(order)}
            </ConfigurableLink>
          ) : (
            getPatientName(order)
          )}
          <Secondary>{describePatient(order)}</Secondary>
        </>
      ),
    },
    {
      key: 'exam',
      header: t('exam', 'Exam'),
      render: (order) => (
        <>
          {order.concept.display}
          <Secondary label={t('presumptiveDiagnosis', 'Presumptive diagnosis')}>{order.orderReasonNonCoded}</Secondary>
          <Secondary label={t('instructions', 'Instructions')}>
            {splitOrderPriority(order.instructions).instructions}
          </Secondary>
          {order.fulfillerStatus === 'DECLINED' && (
            <Secondary label={t('rejectionReason', 'Reason for rejection')}>{order.fulfillerComment}</Secondary>
          )}
        </>
      ),
    },
    stage === 'finished'
      ? {
          key: 'status',
          header: t('status', 'Status'),
          render: ({ fulfillerStatus }) =>
            fulfillerStatus === 'COMPLETED' ? (
              <Tag size="sm" type="green">
                {t('examReported', 'Reported')}
              </Tag>
            ) : (
              <Tag size="sm" type="gray">
                {t('examRejectedStatus', 'Rejected')}
              </Tag>
            ),
        }
      : { key: 'priority', header: t('priority', 'Priority'), render: renderPriority },
    {
      key: 'requested',
      header: t('requested', 'Requested'),
      render: (order) => (
        <>
          <span className={tableStyles.noWrap}>{formatDate(parseDate(order.dateActivated))}</span>
          <Secondary>{[getRequester(order), order.encounter.location?.display].filter(Boolean).join(', ')}</Secondary>
        </>
      ),
    },
  ];

  const renderActions = (order: ImagingOrder) => {
    const name = getExamName(order);
    const menuItem = (itemText: string, onClick: () => void) => (
      <OverflowMenuItem className={tableStyles.menuItem} disabled={isMoving} itemText={itemText} onClick={onClick} />
    );

    if (stage === 'finished') {
      const isReported = order.fulfillerStatus === 'COMPLETED';
      return (
        <>
          {isReported && (
            <RowButton name={name} onClick={() => openImagingReport(order)} renderIcon={Document}>
              {t('viewReport', 'View report')}
            </RowButton>
          )}
          {canWrite && (
            <RowMenu name={name}>
              {isReported
                ? menuItem(t('correctReport', 'Correct report'), () => writeReport(order))
                : menuItem(t('returnExam', 'Return to be performed'), () => void returnExam(order))}
            </RowMenu>
          )}
        </>
      );
    }

    if (!canWrite) return null;

    return stage === 'toPerform' ? (
      <>
        <RowButton
          disabled={isMoving}
          name={name}
          onClick={() =>
            void move(order, 'IN_PROGRESS', {
              title: t('examMarkedPerformed', 'Exam performed. It now waits for its report.'),
              undoTitle: t('examReturned', 'The exam is to be performed again'),
            })
          }
          renderIcon={Checkmark}
        >
          {t('markExamPerformed', 'Mark as performed')}
        </RowButton>
        <RowMenu name={name}>
          {menuItem(t('writeReport', 'Write report'), () => writeReport(order))}
          {menuItem(t('rejectExam', 'Reject exam'), () => rejectExam(order))}
        </RowMenu>
      </>
    ) : (
      <>
        <RowButton name={name} onClick={() => writeReport(order)} renderIcon={Edit}>
          {t('writeReport', 'Write report')}
        </RowButton>
        <RowMenu name={name}>
          {menuItem(t('returnExam', 'Return to be performed'), () => void returnExam(order))}
          {menuItem(t('rejectExam', 'Reject exam'), () => rejectExam(order))}
        </RowMenu>
      </>
    );
  };

  return (
    <SearchableList
      getText={getOrderText}
      items={orders}
      label={t('searchExams', 'Search by patient, document, exam or service')}
      noMatchesText={t('noMatchingExams', 'No exam matches the search.')}
    >
      {(matchingOrders) => (
        <ImagingTable
          columns={columns}
          getId={({ uuid }) => uuid}
          getName={getExamName}
          items={matchingOrders}
          label={label}
          renderActions={renderActions}
        />
      )}
    </SearchableList>
  );
};

/** Smaller line below the main data of a cell; nothing without a value. */
function Secondary({ children, label }: { children?: ReactNode; label?: string }) {
  if (!children) return null;
  return (
    <span className={tableStyles.secondaryText}>
      {label && `${label}: `}
      {label ? <span className={styles.value}>{children}</span> : children}
    </span>
  );
}

export default ExamOrdersTable;
