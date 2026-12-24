import { Button, ButtonSet, Form, InlineLoading, TextArea } from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { getUserFacingErrorMessage, showSnackbar, useLayoutType, Workspace2 } from '@openmrs/esm-framework';
import type { Order, PatientWorkspace2DefinitionProps } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { useMutatePatientOrders } from '../api/api';
import { getOrderName } from '../utils';
import { cancelOrder } from './cancel-order.resource';
import styles from './cancel-order-form.scss';

type OrderCancellationFormProps = PatientWorkspace2DefinitionProps<{ order: Order }, object>;

/** Tells the service that has to attend an order that it is not needed any more, and why. */
const OrderCancellationForm: React.FC<OrderCancellationFormProps> = ({
  closeWorkspace,
  groupProps: { patientUuid },
  workspaceProps: { order },
}) => {
  const { t } = useTranslation();
  const isTablet = useLayoutType() === 'tablet';
  const { mutate } = useMutatePatientOrders(patientUuid);

  const cancellationSchema = useMemo(
    () =>
      z.object({
        reason: z.string().trim().min(1, t('reasonForCancellationRequired', 'Reason for cancellation is required')),
      }),
    [t],
  );
  const {
    formState: { errors, isDirty, isSubmitting },
    handleSubmit,
    register,
    setValue,
  } = useForm<z.infer<typeof cancellationSchema>>({
    defaultValues: { reason: '' },
    resolver: zodResolver(cancellationSchema),
  });

  const commonReasons = [
    t('noEquipment', 'There is no equipment to perform the exam'),
    t('noReagent', 'There is no reagent'),
  ];

  const submit = async ({ reason }: z.infer<typeof cancellationSchema>) => {
    try {
      await cancelOrder(order, { fulfillerStatus: 'DECLINED', fulfillerComment: reason });
      void closeWorkspace({ discardUnsavedChanges: true });
      void mutate();
      showSnackbar({
        kind: 'success',
        title: t('orderCancelled', 'Order cancelled'),
        subtitle: t('successfullyCancelledOrder', 'Order {{orderNumber}} has been cancelled successfully', {
          orderNumber: order.orderNumber,
        }),
      });
    } catch (error) {
      showSnackbar({
        isLowContrast: true,
        kind: 'error',
        title: t('errorCancellingOrder', 'Error cancelling order'),
        subtitle: getUserFacingErrorMessage(
          error,
          t('errorCancellingOrderMessage', 'No se pudo cancelar la orden. Intente nuevamente.'),
          { logContext: 'Cancel clinical order' },
        ),
      });
    }
  };

  return (
    <Workspace2 title={t('orderCancellation', 'Order cancellation')} hasUnsavedChanges={isDirty}>
      <Form className={styles.form} onSubmit={handleSubmit(submit)}>
        <div className={styles.content}>
          <h4 className={styles.order}>{getOrderName(order)}</h4>
          <TextArea
            {...register('reason')}
            id="reasonForCancellation"
            invalid={Boolean(errors.reason)}
            invalidText={errors.reason?.message}
            labelText={t('reasonForCancellation', 'Reason for cancellation')}
            maxLength={1000}
          />
          <div className={styles.commonReasons}>
            {commonReasons.map((reason) => (
              <Button
                key={reason}
                kind="tertiary"
                onClick={() => setValue('reason', reason, { shouldDirty: true, shouldValidate: true })}
                size={isTablet ? 'lg' : 'sm'}
              >
                {reason}
              </Button>
            ))}
          </div>
        </div>
        <ButtonSet className={isTablet ? styles.tablet : styles.desktop}>
          <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace()}>
            {t('discard', 'Discard')}
          </Button>
          <Button className={styles.button} disabled={isSubmitting} kind="danger" type="submit">
            {isSubmitting ? (
              <InlineLoading description={t('saving', 'Saving') + '...'} />
            ) : (
              t('cancelOrder', 'Cancel order')
            )}
          </Button>
        </ButtonSet>
      </Form>
    </Workspace2>
  );
};

export default OrderCancellationForm;
