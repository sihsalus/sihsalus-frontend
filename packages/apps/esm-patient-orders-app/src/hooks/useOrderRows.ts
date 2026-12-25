import { restBaseUrl, useConfig } from '@openmrs/esm-framework';
import {
  fetchConfiguredLabsets,
  getOrderPriority,
  type LabsetMember,
  labGroupFilterUuids,
  type Order,
  type OrderPriority,
  splitOrderPriority,
} from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

import type { ConfigObject } from '../config-schema';
import { getOrderName, getPriorityConfig } from '../utils';
import { getOrderState, getReplacedOrderUuids, type OrderState } from '../utils/order-state';
import { useOrderTypeLabel } from './useOrderTypeLabel';

export interface Option<Value extends string = string> {
  label: string;
  value: Value;
}

/** An order with everything that the list shows, sorts and filters by. */
export interface OrderRow {
  order: Order;
  name: string;
  requester: string;
  type: Option;
  state: Option<OrderState>;
  priority: Option<OrderPriority>;
  labGroups: Array<Option>;
}

const labGroupUrls = labGroupFilterUuids.map(
  (uuid) =>
    `${restBaseUrl}/concept/${uuid}?v=custom:(uuid,display,setMembers:(uuid,display,setMembers:(uuid,display,setMembers:(uuid,display))))`,
);

const getMemberUuids = ({ setMembers = [] }: LabsetMember): Array<string> =>
  setMembers.flatMap((member) => [member.uuid, ...getMemberUuids(member)]);

export function useOrderRows(orders: Array<Order> = []): Array<OrderRow> {
  const { t } = useTranslation();
  const { priorityConfigs } = useConfig<ConfigObject>();
  const getOrderTypeLabel = useOrderTypeLabel();
  const { data: labGroups } = useSWR<Array<LabsetMember>, Error>(
    orders.some(({ type }) => type === 'testorder') ? labGroupUrls : null,
    fetchConfiguredLabsets,
  );

  return useMemo(() => {
    const typeLabels: Record<string, string> = {
      drugorder: t('medicationOrders', 'Medication orders'),
      testorder: t('laboratoryOrders', 'Laboratory orders'),
    };
    const stateLabels: Record<OrderState, string> = {
      pending: t('statePending', 'Pending'),
      received: t('stateReceived', 'Received'),
      inProgress: t('stateInProgress', 'In progress'),
      onHold: t('stateOnHold', 'On hold'),
      exception: t('stateException', 'With a remark'),
      completed: t('stateCompleted', 'Completed'),
      declined: t('stateDeclined', 'Cancelled'),
      replaced: t('stateReplaced', 'Replaced'),
      discontinued: t('stateDiscontinued', 'Discontinued'),
      expired: t('stateExpired', 'Expired'),
    };
    const membersByGroup = new Map(labGroups?.map((group) => [group.uuid, getMemberUuids(group)]));
    /** An exam belongs to the groups that contain it, and a group that was ordered whole, to those within it. */
    const isInLabGroup = (conceptUuid: string, groupUuid: string) =>
      conceptUuid === groupUuid ||
      membersByGroup.get(groupUuid)?.includes(conceptUuid) ||
      membersByGroup.get(conceptUuid)?.includes(groupUuid);
    const replacedOrderUuids = getReplacedOrderUuids(orders);

    return orders.map((order) => {
      const orderer = order.orderer?.display ?? '';
      const state = getOrderState(order, replacedOrderUuids);

      return {
        order,
        name: getOrderName(order),
        // The server writes the identifier of a professional before the name.
        requester: orderer.split(' - ').slice(1).join(' - ') || orderer,
        type: {
          label: getOrderTypeLabel(order.orderType.uuid, typeLabels[order.type] ?? order.orderType.display),
          value: order.orderType.uuid,
        },
        state: { label: stateLabels[state], value: state },
        priority: {
          label:
            getPriorityConfig(priorityConfigs, splitOrderPriority(order.instructions).priorityUuid ?? order.urgency)
              ?.label ?? order.urgency,
          value: getOrderPriority(order),
        },
        labGroups:
          order.type === 'testorder'
            ? (labGroups ?? [])
                .filter(({ uuid }) => isInLabGroup(order.concept.uuid, uuid))
                .map(({ display, uuid }) => ({ label: display, value: uuid }))
            : [],
      };
    });
  }, [getOrderTypeLabel, labGroups, orders, priorityConfigs, t]);
}
