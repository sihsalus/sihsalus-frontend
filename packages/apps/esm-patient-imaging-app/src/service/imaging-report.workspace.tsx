import { Button, ButtonSet, Form, InlineLoading, InlineNotification, Link, TextArea } from '@carbon/react';
import { Launch } from '@carbon/react/icons';
import {
  showSnackbar,
  useConfig,
  userHasAccess,
  useSession,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { splitOrderPriority } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { ImagingConfig } from '../config-schema';
import { DetailList } from '../imaging/components/imaging-table.component';
import { clinicalChartPrivilege, imagingPrivilege, imagingServiceEditPrivilege } from '../imaging/constants';
import formStyles from '../imaging/imaging-form.scss';
import { useImagingAccess } from '../imaging/utils/use-imaging-access';
import { useImagingOperation } from '../imaging/utils/use-imaging-operation';
import { getRequester, openImagingReport } from './exam-orders-table.component';
import { ExamConflictError, type ImagingOrder, useRefreshImagingOrders } from './imaging-orders.resource';
import {
  type ImagingReport,
  ReportCompletionError,
  type ReportTexts,
  saveImagingReport,
  useImagingReport,
} from './imaging-report.resource';
import styles from './imaging-service.scss';
import ReportReadError from './report-read-error.component';
import { getExamName, getPatientName } from './use-move-exam';

type ImagingReportWorkspaceProps = Workspace2DefinitionProps<{ order: ImagingOrder }>;

const ImagingReportWorkspace: React.FC<ImagingReportWorkspaceProps> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { order } = workspaceProps;
  const { data: report, isLoading, mutate } = useImagingReport(order);

  if (report) {
    return (
      <ReportForm
        close={(options) => closeWorkspace({ closeWindow: true, ...options })}
        key={order.uuid}
        order={order}
        report={report}
      />
    );
  }

  return (
    <Workspace2 title={t('writeReport', 'Write report')}>
      <div className={formStyles.container}>
        {isLoading ? (
          <InlineLoading description={t('loadingReport', 'Loading report...')} />
        ) : (
          <ReportReadError onRetry={() => void mutate()} />
        )}
      </div>
    </Workspace2>
  );
};

interface ReportFormProps {
  close: (options?: { discardUnsavedChanges: boolean }) => Promise<boolean>;
  order: ImagingOrder;
  report: ImagingReport;
}

const ReportForm: React.FC<ReportFormProps> = ({ close, order, report }) => {
  const { t } = useTranslation();
  const session = useSession();
  const config = useConfig<ImagingConfig>();
  const { isOnline } = useImagingAccess(imagingServiceEditPrivilege);
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(
    order.uuid,
    imagingServiceEditPrivilege,
  );
  const refreshOrders = useRefreshImagingOrders();
  const [notice, setNotice] = useState<string | null>(null);
  const isCorrection = Boolean(report.observations.findings || report.observations.diagnosis);
  const canOpenChart = userHasAccess([clinicalChartPrivilege, imagingPrivilege], session?.user);

  const {
    control,
    handleSubmit,
    formState: { isDirty },
  } = useForm<ReportTexts>({
    defaultValues: {
      findings: report.observations.findings?.value ?? '',
      diagnosis: report.observations.diagnosis?.value ?? '',
    },
  });

  const save = async (texts: ReportTexts) => {
    const controller = start();
    if (!controller) return;
    setNotice(null);
    try {
      const trimmedTexts = { findings: texts.findings.trim(), diagnosis: texts.diagnosis.trim() };
      await saveImagingReport(order, trimmedTexts, report, config, controller.signal);
      if (!isCurrent(controller)) return;
      void refreshOrders(order.uuid);
      void close({ discardUnsavedChanges: true });
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('reportSaved', 'Report saved'),
        subtitle: getExamName(order),
        actionButtonLabel: t('print', 'Print'),
        onActionButtonClick: () => openImagingReport(order),
      });
    } catch (cause) {
      if (!isCurrent(controller)) return;
      setNotice(
        cause instanceof ExamConflictError
          ? t(
              'reportConflict',
              'Somebody else changed this exam or its report. Copy your text, close this form and open it again.',
            )
          : cause instanceof ReportCompletionError
            ? t(
                'reportNotCompleted',
                'The report was saved, but the exam is still in "To report". Save again to finish it.',
              )
            : t('reportNotSaved', 'The report could not be saved. Your text is still here: try again.'),
      );
    } finally {
      finish(controller);
    }
  };

  const renderField = (name: keyof ReportTexts, label: string, requiredText: string, rows: number) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, ...field }, fieldState }) => (
        <TextArea
          {...field}
          id={`imaging-report-${name}`}
          invalid={Boolean(fieldState.error)}
          invalidText={fieldState.error?.message}
          labelText={label}
          readOnly={isPending}
          ref={ref}
          rows={rows}
        />
      )}
      rules={{ validate: (value) => Boolean(value.trim()) || requiredText }}
    />
  );

  return (
    <Workspace2
      hasUnsavedChanges={isDirty}
      title={isCorrection ? t('correctReport', 'Correct report') : t('writeReport', 'Write report')}
    >
      <Form className={formStyles.form} noValidate onSubmit={handleSubmit(save)}>
        <div className={formStyles.container}>
          <DetailList
            items={[
              { label: t('patient', 'Patient'), value: getPatientName(order) },
              { label: t('exam', 'Exam'), value: order.concept.display },
              { label: t('presumptiveDiagnosis', 'Presumptive diagnosis'), value: order.orderReasonNonCoded },
              { label: t('instructions', 'Instructions'), value: splitOrderPriority(order.instructions).instructions },
              { label: t('requestingPhysician', 'Requested by'), value: getRequester(order) },
            ]}
          />
          {canOpenChart && (
            <Link
              href={`${window.getOpenmrsSpaBase()}patient/${order.patient.uuid}/chart/Imaging`}
              rel="noopener noreferrer"
              renderIcon={Launch}
              target="_blank"
            >
              {t('viewPatientImages', "View the patient's images")}
            </Link>
          )}
          {!isOnline && (
            <InlineNotification
              hideCloseButton
              kind="warning"
              lowContrast
              title={t('reportOffline', 'There is no connection. You can keep writing and save when it returns.')}
            />
          )}
          {isCorrection && (
            <p className={styles.help}>{t('reportCorrectionHelp', 'The system keeps the previous text.')}</p>
          )}
          <div className={formStyles.fields}>
            {renderField('findings', t('findings', 'Findings'), t('findingsRequired', 'Write the findings'), 10)}
            {renderField('diagnosis', t('diagnosis', 'Diagnosis'), t('diagnosisRequired', 'Write the diagnosis'), 4)}
          </div>
          {notice && <InlineNotification hideCloseButton kind="error" lowContrast role="alert" title={notice} />}
        </div>
        <ButtonSet className={formStyles.buttonSet}>
          <Button className={formStyles.button} kind="secondary" onClick={() => void close()}>
            {t('cancel', 'Cancel')}
          </Button>
          <Button className={formStyles.button} disabled={isPending || !canWrite} type="submit">
            {isPending ? <InlineLoading description={t('saving', 'Saving')} /> : t('saveReport', 'Save report')}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default ImagingReportWorkspace;
