/* eslint-disable @typescript-eslint/no-misused-promises, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/unbound-method */
import { ActionableNotification, Button, ButtonSet, InlineLoading, InlineNotification } from '@carbon/react';
import {
  ExtensionSlot,
  getUserFacingErrorMessage,
  logError,
  openmrsFetch,
  restBaseUrl,
  showModal,
  showSnackbar,
  useConfig,
  useSession,
  Workspace2,
} from '@openmrs/esm-framework';
import {
  type DefaultPatientWorkspaceProps,
  getPatientUuidFromStore,
  launchPatientWorkspace,
  type OrderBasketItem,
  type PatientWorkspace2DefinitionProps,
  postOrders,
  postOrdersOnNewEncounter,
  showOrderSuccessToast,
  useOrderBasket,
  useVisitOrOfflineVisit,
} from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMutatePatientOrders, useOrderEncounter } from '../api/api';
import { type ConfigObject } from '../config-schema';

import GeneralOrderType from './general-order-type/general-order-type.component';
import styles from './order-basket.scss';

const moduleName = '@sihsalus/esm-patient-orders-app';

interface OrderBasketWorkspaceProps {
  patientUuid?: string;
}

interface OrderBasketWindowProps {
  patientUuid?: string;
  drugOrderWorkspaceName?: string;
  labOrderWorkspaceName?: string;
  generalOrderWorkspaceName?: string;
}

type Workspace2OrderBasketProps = PatientWorkspace2DefinitionProps<OrderBasketWorkspaceProps, OrderBasketWindowProps>;
type OrderBasketProps = DefaultPatientWorkspaceProps | Workspace2OrderBasketProps;

function isWorkspace2Props(props: OrderBasketProps): props is Workspace2OrderBasketProps {
  return 'groupProps' in props && 'workspaceProps' in props;
}

const OrderBasket: React.FC<OrderBasketProps> = (props) => {
  const patientUuid = isWorkspace2Props(props)
    ? (props.groupProps?.patientUuid ??
      props.windowProps?.patientUuid ??
      props.workspaceProps?.patientUuid ??
      getPatientUuidFromStore())
    : props.patientUuid;
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const session = useSession();
  const { activeVisit } = useVisitOrOfflineVisit(patientUuid);
  const hasActiveVisit = Boolean(activeVisit);
  const hasOrderingProvider = Boolean(session?.currentProvider?.uuid);
  const canCreateOrders = hasActiveVisit && hasOrderingProvider;
  const { orders, clearOrders } = useOrderBasket();
  const [ordersWithErrors, setOrdersWithErrors] = useState<OrderBasketItem[]>([]);
  const {
    isLoading: isLoadingEncounterUuid,
    encounterUuid,
    error: errorFetchingEncounterUuid,
    mutate: mutateEncounterUuid,
  } = useOrderEncounter(patientUuid, config.orderEncounterType);
  const [isSavingOrders, setIsSavingOrders] = useState(false);
  const [creatingEncounterError, setCreatingEncounterError] = useState('');
  const { mutate: mutateOrders } = useMutatePatientOrders(patientUuid);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const orderWorkspaceNames = {
    drug: isWorkspace2Props(props) ? (props.windowProps?.drugOrderWorkspaceName ?? 'add-drug-order') : 'add-drug-order',
    lab: isWorkspace2Props(props) ? (props.windowProps?.labOrderWorkspaceName ?? 'add-lab-order') : 'add-lab-order',
    general: isWorkspace2Props(props)
      ? (props.windowProps?.generalOrderWorkspaceName ?? 'orderable-concept-workspace')
      : 'orderable-concept-workspace',
  };

  const closeCurrentWorkspace = useCallback(
    async (
      options?: Parameters<DefaultPatientWorkspaceProps['closeWorkspace']>[0] & {
        discardUnsavedChanges?: boolean;
      },
    ) => {
      if (isWorkspace2Props(props)) {
        const didClose = await props.closeWorkspace({
          discardUnsavedChanges: options?.ignoreChanges || options?.discardUnsavedChanges,
        });
        if (didClose) {
          options?.onWorkspaceClose?.();
        }
        return didClose;
      }

      props.closeWorkspace(options);
      return true;
    },
    [props],
  );

  const closeWorkspaceWithSavedChanges = useCallback(async () => {
    if (isWorkspace2Props(props)) {
      return props.closeWorkspace({ discardUnsavedChanges: true });
    }

    props.closeWorkspaceWithSavedChanges();
    return true;
  }, [props]);

  const openStartVisitDialog = useCallback(() => {
    const dispose = showModal('start-visit-dialog', {
      patientUuid,
      closeModal: () => dispose(),
    });
  }, [patientUuid]);

  const handleMissingActiveVisit = useCallback(() => {
    if (!hasActiveVisit) {
      openStartVisitDialog();
    }
  }, [hasActiveVisit, openStartVisitDialog]);

  const showOrderWorkspaceUnavailable = useCallback(
    (error?: unknown) => {
      const fallbackMessage = t(
        'orderWorkspaceUnavailableMessage',
        'The order form could not be opened. Verify your permissions and try again.',
      );
      showSnackbar({
        isLowContrast: true,
        kind: 'error',
        title: t('orderWorkspaceUnavailableTitle', 'Order form unavailable'),
        subtitle: error
          ? getUserFacingErrorMessage(error, fallbackMessage, {
              logContext: 'Launch child order workspace',
            })
          : fallbackMessage,
      });
    },
    [t],
  );

  const openOrderWorkspace = useCallback(
    async (workspaceName: string, workspaceProps?: object) => {
      if (!hasActiveVisit) {
        openStartVisitDialog();
        return;
      }
      if (!hasOrderingProvider) {
        return;
      }

      if (isWorkspace2Props(props)) {
        try {
          const didLaunch = await props.launchChildWorkspace(workspaceName, workspaceProps);
          if (didLaunch === false) {
            showOrderWorkspaceUnavailable();
          }
        } catch (error) {
          showOrderWorkspaceUnavailable(error);
        }
        return;
      }

      props.closeWorkspace({
        ignoreChanges: true,
        onWorkspaceClose: () => launchPatientWorkspace(workspaceName, workspaceProps),
        closeWorkspaceGroup: false,
      });
    },
    [hasActiveVisit, hasOrderingProvider, openStartVisitDialog, props, showOrderWorkspaceUnavailable],
  );

  useEffect(() => {
    const basketHasChanges = !!orders.length;

    if (isWorkspace2Props(props)) {
      setHasUnsavedChanges(basketHasChanges);
    } else {
      props.promptBeforeClosing(() => basketHasChanges);
    }
  }, [orders.length, props]);

  const declinePreviousOrders = useCallback(async (basketItems: Array<OrderBasketItem>) => {
    const reviseOrders = basketItems.filter((item) => item.action === 'REVISE' && item.previousOrder);
    await Promise.all(
      reviseOrders.map((order) =>
        openmrsFetch(`${restBaseUrl}/order/${order.previousOrder}/fulfillerdetails/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fulfillerStatus: 'DECLINED',
            fulfillerComment: 'Modificado por el médico',
          }),
        }).catch((err) => {
          console.error(`Failed to decline previous order ${order.previousOrder}:`, err);
        }),
      ),
    );
  }, []);

  const handleSave = useCallback(async () => {
    if (!activeVisit) {
      setCreatingEncounterError(t('activeVisitRequired', 'An active visit is required to make orders'));
      openStartVisitDialog();
      return;
    }
    if (!hasOrderingProvider) {
      setCreatingEncounterError(
        t(
          'orderingProviderRequiredMessage',
          'This account is not linked to a clinical provider. Use a clinical account or request the association.',
        ),
      );
      return;
    }

    const locationUuid = activeVisit.location?.uuid;
    if (!locationUuid) {
      setCreatingEncounterError(
        t('activeVisitLocationRequired', 'The active visit must have an operational UPSS to make orders'),
      );
      return;
    }

    const abortController = new AbortController();
    setCreatingEncounterError('');
    const orderEncounterUuid = encounterUuid;
    setIsSavingOrders(true);
    // If there's no encounter present, create an encounter along with the orders.
    if (!orderEncounterUuid) {
      try {
        await postOrdersOnNewEncounter(
          patientUuid,
          config?.orderEncounterType,
          activeVisit,
          locationUuid,
          abortController,
        );
        await declinePreviousOrders(orders);
        mutateEncounterUuid();
        clearOrders();
        await mutateOrders();
        await closeWorkspaceWithSavedChanges();
        showOrderSuccessToast(moduleName, orders);
      } catch (e) {
        setCreatingEncounterError(
          getUserFacingErrorMessage(
            e,
            t('orderSubmissionFailedMessage', 'No se pudieron registrar las órdenes. Intente nuevamente.'),
            { logContext: 'Submit orders on new encounter' },
          ),
        );
      }
    } else {
      const erroredItems = await postOrders(orderEncounterUuid, abortController);
      const succeededItems = orders.filter((o) => !erroredItems.some((e) => e.display === o.display));
      await declinePreviousOrders(succeededItems);
      clearOrders({
        exceptThoseMatching: (item) => erroredItems.map((e) => e.display).includes(item.display),
      });
      await mutateOrders();
      if (erroredItems.length === 0) {
        await closeWorkspaceWithSavedChanges();
        showOrderSuccessToast(moduleName, orders);
      } else {
        erroredItems.forEach((item) => {
          logError(item.orderError, `Submit order item ${item.display}`);
        });
        setOrdersWithErrors(erroredItems);
      }
    }
    setIsSavingOrders(false);
    return () => abortController.abort();
  }, [
    activeVisit,
    clearOrders,
    closeWorkspaceWithSavedChanges,
    config,
    declinePreviousOrders,
    encounterUuid,
    mutateEncounterUuid,
    mutateOrders,
    openStartVisitDialog,
    orders,
    patientUuid,
    hasOrderingProvider,
    t,
  ]);

  const handleCancel = useCallback(() => {
    void closeCurrentWorkspace({ onWorkspaceClose: clearOrders });
  }, [clearOrders, closeCurrentWorkspace]);

  const content = (
    <>
      <div className={styles.container}>
        <div className={styles.orderBasketContainer}>
          {!canCreateOrders &&
            (hasActiveVisit ? (
              <InlineNotification
                kind="error"
                title={t('orderingProviderRequiredTitle', 'Clinical provider required')}
                subtitle={t(
                  'orderingProviderRequiredMessage',
                  'This account is not linked to a clinical provider. Use a clinical account or request the association.',
                )}
                lowContrast
                className={styles.actionNotification}
              />
            ) : (
              <ActionableNotification
                kind="error"
                actionButtonLabel={t('startVisit', 'Start visit')}
                onActionButtonClick={openStartVisitDialog}
                role="alert"
                title={t('startAVisitToRecordOrders', 'Start a visit to order')}
                subtitle={t('activeVisitRequired', 'An active visit is required to make orders')}
                lowContrast={true}
                inline
                className={styles.actionNotification}
              />
            ))}
          <ExtensionSlot
            className={styles.orderBasketSlot}
            name="order-basket-slot"
            state={{
              canCreateOrders,
              onMissingActiveVisit: handleMissingActiveVisit,
              launchAddDrugOrder: (order?: OrderBasketItem) =>
                openOrderWorkspace(orderWorkspaceNames.drug, order ? { order } : {}),
              launchDrugOrderForm: (order?: OrderBasketItem) =>
                openOrderWorkspace(orderWorkspaceNames.drug, order ? { order } : {}),
              launchAddLabOrder: (orderTypeUuid: string, order?: OrderBasketItem) =>
                openOrderWorkspace(orderWorkspaceNames.lab, {
                  orderTypeUuid,
                  ...(order ? { order } : {}),
                }),
            }}
          />
          {config?.orderTypes?.length > 0 &&
            config.orderTypes.map((orderType) => (
              <div className={styles.orderPanel} key={orderType.orderTypeUuid}>
                <GeneralOrderType
                  key={orderType.orderTypeUuid}
                  orderTypeUuid={orderType.orderTypeUuid}
                  label={orderType.label}
                  orderableConceptSets={orderType.orderableConceptSets}
                  canCreateOrders={canCreateOrders}
                  onMissingActiveVisit={handleMissingActiveVisit}
                  launchOrderableConceptWorkspace={(orderTypeUuid, order) =>
                    void openOrderWorkspace(
                      orderType.formWorkspaceName || orderWorkspaceNames.general,
                      orderType.formWorkspaceName
                        ? {
                            patientUuid,
                            orderTypeUuid,
                            submissionMode: 'order-basket',
                            ...(order ? { order } : {}),
                          }
                        : {
                            orderTypeUuid,
                            ...(order ? { order } : {}),
                          },
                    )
                  }
                />
              </div>
            ))}
        </div>

        <div>
          {(creatingEncounterError || errorFetchingEncounterUuid) && (
            <InlineNotification
              kind="error"
              title={t('tryReopeningTheWorkspaceAgain', 'Please try launching the workspace again')}
              subtitle={creatingEncounterError}
              lowContrast={true}
              className={styles.inlineNotification}
            />
          )}
          {ordersWithErrors.map((order) => (
            <InlineNotification
              key={order.uuid}
              lowContrast
              kind="error"
              title={t('saveDrugOrderFailed', 'Error ordering {{orderName}}', {
                orderName: order.display,
              })}
              subtitle={order.extractedOrderError?.fieldErrors?.join(', ')}
              className={styles.inlineNotification}
            />
          ))}
          <ButtonSet className={styles.buttonSet}>
            <Button className={styles.actionButton} kind="secondary" onClick={handleCancel}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button
              className={styles.actionButton}
              kind="primary"
              onClick={handleSave}
              disabled={
                isSavingOrders ||
                !orders?.length ||
                isLoadingEncounterUuid ||
                !canCreateOrders ||
                orders?.some(({ isOrderIncomplete }) => isOrderIncomplete)
              }
            >
              {isSavingOrders ? (
                <InlineLoading description={t('saving', 'Saving') + '...'} />
              ) : (
                <span>{t('signAndClose', 'Sign and close')}</span>
              )}
            </Button>
          </ButtonSet>
        </div>
      </div>
    </>
  );

  if (isWorkspace2Props(props)) {
    return (
      <Workspace2 title={t('orderBasketWorkspaceTitle', 'Order Basket')} hasUnsavedChanges={hasUnsavedChanges}>
        {content}
      </Workspace2>
    );
  }

  return content;
};

export default OrderBasket;
