import { Button, InlineNotification, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import {
  ArrowLeftIcon,
  getUserFacingErrorMessage,
  ListCheckedIcon,
  SearchIcon,
  showSnackbar,
  useConfig,
  useLayoutType,
  useSession,
  type Visit,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import {
  type DrugOrderBasketItem,
  getPatientUuidFromStore,
  type PostDataPrepFunction,
  postOrder,
  showOrderSuccessToast,
  useMutatePatientOrders,
  useOrderBasket,
} from '@openmrs/esm-patient-common-lib';
import { type ComponentProps, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { prepMedicationOrderPostData } from '../api/api';
import { useOrderConfig } from '../api/order-config';
import { type ConfigObject } from '../config-schema';
import styles from './add-drug-order.scss';
import { DrugOrderForm } from './drug-order-form.component';
import DrugBrowse from './drug-search/drug-browse.component';
import DrugSearch from './drug-search/drug-search.component';
import { useConceptSets } from './drug-search/drug-search.resource';
import { ordersEqual } from './drug-search/helpers';

export type AddDrugOrderWorkspaceAdditionalProps = {};

export interface AddDrugOrderProps {
  /**
   * The order basket item to edit. Note that this can either be an existing order that has
   * already been saved to the backend, or a new pending order in the frontend order basket.
   */
  initialOrder?: DrugOrderBasketItem;

  /**
   * This field should only be supplied for an existing order saved to the backend
   */
  orderToEditOrdererUuid?: string;

  patient: fhir4.Patient;
  patientUuid: string;
  visitContext: Visit;
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'];
  trackPatientChartContext?: boolean;
}

/**
 * This workspace displays the drug order form for adding or editing a drug order.
 * On form submission, it saves the drug order to the (frontend) order basket.
 * For a form that submits the drug order directly on submit,
 * see fill-prescription-form.workspace.tsx
 */
const AddDrugOrder: React.FC<AddDrugOrderProps> = ({
  initialOrder,
  orderToEditOrdererUuid,
  patient,
  patientUuid,
  visitContext,
  closeWorkspace,
  trackPatientChartContext = false,
}) => {
  const { t } = useTranslation();
  const isTablet = useLayoutType() === 'tablet';
  const { careSettingUuid, drugCategoryConceptSets, singleDoseFrequencyUuid } = useConfig<ConfigObject>();
  const { orderConfigObject, error: orderConfigError, isLoading: orderConfigLoading } = useOrderConfig();
  const singleDoseFrequencyAvailable =
    !orderConfigError &&
    !orderConfigLoading &&
    Boolean(orderConfigObject?.orderFrequencies?.some((frequency) => frequency.valueCoded === singleDoseFrequencyUuid));
  const session = useSession();
  const orderingProviderUuid = session?.currentProvider?.uuid;
  const prepareMedicationOrderPostData = useCallback(
    (order: DrugOrderBasketItem, patientUuid: string, encounterUuid: string | null) =>
      prepMedicationOrderPostData(
        order,
        patientUuid,
        encounterUuid,
        orderingProviderUuid,
        careSettingUuid,
        singleDoseFrequencyUuid,
        singleDoseFrequencyAvailable,
      ),
    [careSettingUuid, orderingProviderUuid, singleDoseFrequencyUuid, singleDoseFrequencyAvailable],
  );
  const { orders, setOrders } = useOrderBasket<DrugOrderBasketItem>(
    patient,
    'medications',
    prepareMedicationOrderPostData as PostDataPrepFunction,
  );
  const [currentOrder, setCurrentOrder] = useState(initialOrder);
  const [searchTerm, setSearchTerm] = useState('');
  const isEditingExistingOrder = currentOrder?.action === 'REVISE' || initialOrder != null;
  const { mutate: mutateOrders } = useMutatePatientOrders(patientUuid);
  const submissionContextKey = JSON.stringify([
    trackPatientChartContext,
    patientUuid,
    initialOrder?.previousOrder ?? initialOrder?.uuid ?? '',
    orderToEditOrdererUuid ?? '',
    visitContext?.uuid ?? '',
  ]);
  const backendSubmissionRef = useRef<{
    generation: number;
    promise: Promise<void>;
  } | null>(null);
  const backendSubmissionGenerationRef = useRef(0);
  const backendSubmissionContextKeyRef = useRef(submissionContextKey);
  const isMountedRef = useRef(false);

  useLayoutEffect(() => {
    isMountedRef.current = true;
    backendSubmissionContextKeyRef.current = submissionContextKey;
    backendSubmissionGenerationRef.current += 1;
    return () => {
      isMountedRef.current = false;
      backendSubmissionGenerationRef.current += 1;
    };
  }, [submissionContextKey]);

  const {
    conceptSets,
    isLoading: isLoadingConceptSets,
    error: conceptSetsError,
  } = useConceptSets(drugCategoryConceptSets);

  const openOrderForm = useCallback(
    (searchResult: DrugOrderBasketItem) => {
      const existingOrder = orders.find((order) => ordersEqual(order, searchResult));
      if (existingOrder) {
        setCurrentOrder(existingOrder);
      } else {
        setCurrentOrder(searchResult);
      }
    },
    [orders],
  );

  const saveDrugOrderToBasket = useCallback(
    async (finalizedOrder: DrugOrderBasketItem) => {
      if (!orderingProviderUuid) {
        showSnackbar({
          isLowContrast: false,
          kind: 'error',
          title: t('orderingProviderRequiredTitle', 'Clinical provider required'),
          subtitle: t(
            'orderingProviderRequiredMessage',
            'This account is not linked to a clinical provider. Use a clinical account or request the association.',
          ),
        });
        return;
      }
      finalizedOrder.action ??= 'NEW';
      finalizedOrder.orderer ??= orderingProviderUuid;
      const newOrders = [...orders];
      const existingOrder = orders.find((order) =>
        finalizedOrder.action === 'REVISE' && finalizedOrder.previousOrder
          ? order.action === 'REVISE' && order.previousOrder === finalizedOrder.previousOrder
          : ordersEqual(order, finalizedOrder),
      );
      if (existingOrder) {
        newOrders[orders.indexOf(existingOrder)] = {
          ...finalizedOrder,
          // Incomplete orders should be marked completed on saving the form
          isOrderIncomplete: false,
        };
      } else {
        newOrders.push(finalizedOrder);
      }
      setOrders(newOrders);
      closeWorkspace({ discardUnsavedChanges: true });
    },
    [orders, setOrders, closeWorkspace, orderingProviderUuid, t],
  );

  // Backend orders are identified by their original orderer. Draft REVISE orders do not have
  // that prop and remain local to the order basket until the basket itself is submitted.
  const submitDrugOrderToServer = useCallback(
    (finalizedOrder: DrugOrderBasketItem) => {
      if (!orderingProviderUuid) {
        showSnackbar({
          isLowContrast: false,
          kind: 'error',
          title: t('orderingProviderRequiredTitle', 'Clinical provider required'),
          subtitle: t(
            'orderingProviderRequiredMessage',
            'This account is not linked to a clinical provider. Use a clinical account or request the association.',
          ),
        });
        return Promise.resolve();
      }
      const submissionGeneration = backendSubmissionGenerationRef.current;
      const isCurrentSubmission = () =>
        isMountedRef.current &&
        backendSubmissionGenerationRef.current === submissionGeneration &&
        backendSubmissionContextKeyRef.current === submissionContextKey &&
        (!trackPatientChartContext || getPatientUuidFromStore() === patientUuid);
      if (!isCurrentSubmission()) {
        return Promise.resolve();
      }
      if (backendSubmissionRef.current?.generation === submissionGeneration) {
        return backendSubmissionRef.current.promise;
      }
      let submission: Promise<void>;
      submission = Promise.resolve()
        .then(async () => {
          // React Hook Form performs async validation before invoking onSave. Recheck the
          // workspace identity here so a patient/context switch in that gap cannot POST
          // an order using stale form data.
          if (!isCurrentSubmission()) {
            return;
          }

          try {
            await postOrder(
              prepMedicationOrderPostData(
                finalizedOrder,
                patientUuid,
                finalizedOrder?.encounterUuid,
                orderToEditOrdererUuid ?? orderingProviderUuid,
                careSettingUuid,
                singleDoseFrequencyUuid,
                singleDoseFrequencyAvailable,
              ),
            );
            mutateOrders();
            if (!isCurrentSubmission()) {
              return;
            }

            /* Translation keys used by showOrderSuccessToast:
             * t('ordersCompleted', 'Orders completed')
             * t('orderPlaced', 'Order placed')
             * t('ordersPlaced', 'Orders placed')
             * t('orderUpdated', 'Order updated')
             * t('ordersUpdated', 'Orders updated')
             * t('orderDiscontinued', 'Order discontinued')
             * t('ordersDiscontinued', 'Orders discontinued')
             * t('orderedFor', 'Placed order for')
             * t('updated', 'Updated')
             * t('discontinued', 'Discontinued')
             */
            showOrderSuccessToast('@sihsalus/esm-patient-medications-app', [finalizedOrder]);
            closeWorkspace({ discardUnsavedChanges: true });
          } catch (error) {
            if (!isCurrentSubmission()) {
              return;
            }
            showSnackbar({
              isLowContrast: false,
              kind: 'error',
              title: t('errorSavingDrugOrder', 'Error saving drug order'),
              subtitle: getUserFacingErrorMessage(
                error,
                t('errorSavingDrugOrderMessage', 'The medication order could not be saved. Please try again.'),
                { logContext: 'Save medication order' },
              ),
            });
          }
        })
        .finally(() => {
          if (backendSubmissionRef.current?.promise === submission) {
            backendSubmissionRef.current = null;
          }
        });

      backendSubmissionRef.current = {
        generation: submissionGeneration,
        promise: submission,
      };
      return submission;
    },
    [
      careSettingUuid,
      closeWorkspace,
      singleDoseFrequencyUuid,
      singleDoseFrequencyAvailable,
      mutateOrders,
      orderingProviderUuid,
      patientUuid,
      t,
      orderToEditOrdererUuid,
      submissionContextKey,
      trackPatientChartContext,
    ],
  );

  const workspaceTitle =
    initialOrder?.action === 'REVISE'
      ? t('editDrugOrderWorkspaceTitle', 'Edit drug order')
      : t('addDrugOrderWorkspaceTitle', 'Add drug order');

  if (!orderingProviderUuid) {
    return (
      <Workspace2 title={workspaceTitle}>
        <InlineNotification
          kind="error"
          title={t('orderingProviderRequiredTitle', 'Clinical provider required')}
          subtitle={t(
            'orderingProviderRequiredMessage',
            'This account is not linked to a clinical provider. Use a clinical account or request the association.',
          )}
          lowContrast
        />
      </Workspace2>
    );
  }

  if (!currentOrder) {
    return (
      <Workspace2 title={workspaceTitle}>
        {!isTablet && (
          <div className={styles.backButton}>
            <Button
              iconDescription="Return to order basket"
              kind="ghost"
              onClick={() => closeWorkspace()}
              renderIcon={(props: ComponentProps<typeof ArrowLeftIcon>) => <ArrowLeftIcon size={24} {...props} />}
              size="sm"
            >
              <span>{t('backToOrderBasket', 'Back to order basket')}</span>
            </Button>
          </div>
        )}
        {drugCategoryConceptSets?.length > 0 ? (
          <Tabs>
            <TabList contained fullWidth>
              <Tab renderIcon={SearchIcon}>{t('search', 'Search')}</Tab>
              <Tab renderIcon={ListCheckedIcon}>{t('browse', 'Browse')}</Tab>
            </TabList>
            <div className={styles.tabPanelsWrapper}>
              <TabPanels>
                <TabPanel>
                  <DrugSearch
                    patient={patient}
                    visit={visitContext}
                    closeWorkspace={closeWorkspace}
                    openOrderForm={openOrderForm}
                    searchTerm={searchTerm}
                    onSearchTermChange={setSearchTerm}
                  />
                </TabPanel>
                <TabPanel>
                  <DrugBrowse
                    conceptSets={conceptSets}
                    isLoadingConceptSets={isLoadingConceptSets}
                    conceptSetsError={conceptSetsError}
                    patient={patient}
                    visit={visitContext}
                    closeWorkspace={closeWorkspace}
                    openOrderForm={openOrderForm}
                  />
                </TabPanel>
              </TabPanels>
            </div>
          </Tabs>
        ) : (
          <div className={styles.tabPanelsWrapper}>
            <DrugSearch
              patient={patient}
              visit={visitContext}
              closeWorkspace={closeWorkspace}
              openOrderForm={openOrderForm}
              searchTerm={searchTerm}
              onSearchTermChange={setSearchTerm}
            />
          </div>
        )}
      </Workspace2>
    );
  } else {
    return (
      <DrugOrderForm
        initialOrderBasketItem={currentOrder}
        onSave={
          currentOrder?.action === 'REVISE' && Boolean(orderToEditOrdererUuid)
            ? submitDrugOrderToServer
            : saveDrugOrderToBasket
        }
        onCancel={isEditingExistingOrder ? closeWorkspace : () => setCurrentOrder(undefined)}
        patient={patient}
        visitContext={visitContext}
        saveButtonText={t('saveOrder', 'Save order')}
        workspaceTitle={workspaceTitle}
      />
    );
  }
};

export default AddDrugOrder;
