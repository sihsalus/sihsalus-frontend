import type { OverflowMenuItem } from '@carbon/react';
import { getUserFacingErrorMessage, showSnackbar, userHasAccess, useSession } from '@openmrs/esm-framework';
import {
  getDrugOrderByUuid,
  getPatientUuidFromStore,
  type Order,
  type OrderBasketItem,
  type TestOrderBasketItem,
  useLaunchWorkspaceRequiringVisit,
  useOrderBasket,
} from '@openmrs/esm-patient-common-lib';
import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { medicationEditPrivilege, orderBasketPrivileges } from '../order-basket-access';
import { buildGeneralOrder, buildLabOrder, buildMedicationOrder } from '../utils';

/** The medications module keeps its orders under this name in the basket. The others use their order type. */
const medicationsBasketGroup = 'medications';

/** What the signed-in professional can do with the orders of a patient. A change waits in the basket for its signature. */
export function useOrderActions(patientUuid: string) {
  const { t } = useTranslation();
  const session = useSession();
  const canOrder = userHasAccess(orderBasketPrivileges, session?.user);
  const canEditMedications = canOrder && userHasAccess(medicationEditPrivilege, session?.user);
  const launchOrderBasket = useLaunchWorkspaceRequiringVisit('order-basket');
  const launchCancellation = useLaunchWorkspaceRequiringVisit<{ order: Order }>('patient-orders-form-workspace');
  const { orders: ordersInBasket, setOrders } = useOrderBasket<OrderBasketItem & Partial<TestOrderBasketItem>>();

  // The medication being read. Another click, patient, session or access leaves it without effect.
  const requestedMedication = useRef<{ orderUuid: string } | null>(null);
  const context = [
    patientUuid,
    session?.sessionId,
    session?.user?.uuid,
    session?.currentProvider?.uuid,
    canEditMedications,
  ].join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: What was requested belongs to the context it was requested in.
  useLayoutEffect(
    () => () => {
      requestedMedication.current = null;
    },
    [context],
  );

  const addToBasket = (basketGroup: string, change: OrderBasketItem) => {
    setOrders(basketGroup, (orders) => [...orders, change]);
    launchOrderBasket();
  };

  /** The list has less data of a medication than the basket needs. */
  const changeMedication = async (order: Order, action: 'REVISE' | 'DISCONTINUE') => {
    if (requestedMedication.current?.orderUuid === order.uuid) return;
    const request = { orderUuid: order.uuid };
    requestedMedication.current = request;
    const isCurrent = () => requestedMedication.current === request && getPatientUuidFromStore() === patientUuid;

    try {
      const { data: medication } = await getDrugOrderByUuid(order.uuid);
      if (!isCurrent()) return;
      if (medication.uuid !== order.uuid || (medication.patient?.uuid && medication.patient.uuid !== patientUuid)) {
        throw new Error('The server returned another medication order.');
      }
      const encounter = {
        ...order.encounter,
        ...medication.encounter,
        visit: medication.encounter?.visit ?? order.encounter?.visit,
      };
      addToBasket(medicationsBasketGroup, buildMedicationOrder({ ...medication, encounter }, action));
    } catch (error) {
      if (!isCurrent()) return;
      showSnackbar({
        isLowContrast: true,
        kind: 'error',
        title: t('errorLoadingDrugOrder', 'Error loading medication order'),
        subtitle: getUserFacingErrorMessage(
          error,
          t('errorLoadingDrugOrderMessage', 'The medication order could not be loaded. Please try again.'),
          { logContext: 'Load medication order for modification' },
        ),
      });
    } finally {
      if (requestedMedication.current === request) requestedMedication.current = null;
    }
  };

  const modify = (order: Order) => {
    if (getPatientUuidFromStore() !== patientUuid) return;
    if (order.type === 'drugorder') {
      void changeMedication(order, 'REVISE');
    } else {
      const buildRevision = order.type === 'testorder' ? buildLabOrder : buildGeneralOrder;
      addToBasket(order.orderType.uuid, buildRevision(order, 'REVISE'));
    }
  };

  /** The menu of an order that nobody has attended yet. */
  const getMenuItems = (order: Order): Array<ComponentProps<typeof OverflowMenuItem>> => {
    const isMedication = order.type === 'drugorder';
    if (!(isMedication ? canEditMedications : canOrder)) return [];

    const isInBasket = ordersInBasket.some(({ previousOrder }) => previousOrder === order.uuid);
    // The same medication can be prescribed twice, for example with two doses. The same exam is asked for once.
    const isRequestedAgain =
      !isMedication &&
      ordersInBasket.some(({ concept, testType }) => (testType?.conceptUuid ?? concept?.uuid) === order.concept.uuid);

    return [
      {
        disabled: isInBasket || isRequestedAgain,
        itemText: t('modifyOrder', 'Modify order'),
        onClick: () => modify(order),
      },
      // A service learns that an exam is cancelled from the reason. A medication stays active until it is discontinued.
      isMedication
        ? {
            disabled: isInBasket,
            hasDivider: true,
            isDelete: true,
            itemText: t('discontinue', 'Discontinue'),
            onClick: () => void changeMedication(order, 'DISCONTINUE'),
          }
        : {
            hasDivider: true,
            isDelete: true,
            itemText: t('cancelOrder', 'Cancel order'),
            onClick: () => launchCancellation({ order }),
          },
    ];
  };

  return { canOrder, getMenuItems, openOrderBasket: () => launchOrderBasket() };
}
