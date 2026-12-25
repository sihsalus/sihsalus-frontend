import { Button, Search } from '@carbon/react';
import {
  ArrowLeftIcon,
  type DefaultWorkspaceProps,
  ResponsiveWrapper,
  useConfig,
  useDebounce,
  useLayoutType,
  Workspace2,
} from '@openmrs/esm-framework';
import {
  getPatientUuidFromStore,
  launchPatientWorkspace,
  type OrderBasketItem,
  type PatientWorkspace2DefinitionProps,
  type SearchEquivalence,
  useOrderBasket,
  useOrderType,
  useVisitDiagnoses,
  useVisitOrOfflineVisit,
} from '@openmrs/esm-patient-common-lib';
import React, { type ComponentProps, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type ConfigObject } from '../../../config-schema';
import { useOrderTypeLabel } from '../../../hooks/useOrderTypeLabel';
import { OrderForm } from '../general-order-form/general-order-form.component';
import { ordersEqual, prepOrderPostData, summarizeDiagnoses } from '../resources';

import styles from './orderable-concept-search.scss';
import OrderableConceptSearchResults from './search-results.component';

interface LegacyOrderableConceptSearchWorkspaceProps extends DefaultWorkspaceProps {
  order?: OrderBasketItem;
  orderTypeUuid: string;
  orderableConceptClasses?: Array<string>;
  orderableConceptSets?: Array<string>;
  orderBasketWorkspaceName?: string;
}

type Workspace2OrderableConceptSearchWorkspaceProps = PatientWorkspace2DefinitionProps<
  {
    order?: OrderBasketItem;
    orderTypeUuid: string;
    orderableConceptClasses?: Array<string>;
    orderableConceptSets?: Array<string>;
    orderBasketWorkspaceName?: string;
  },
  object
>;

type OrderableConceptSearchWorkspaceProps =
  | LegacyOrderableConceptSearchWorkspaceProps
  | Workspace2OrderableConceptSearchWorkspaceProps;

function isWorkspace2Props(
  props: OrderableConceptSearchWorkspaceProps,
): props is Workspace2OrderableConceptSearchWorkspaceProps {
  return 'groupProps' in props && 'workspaceProps' in props;
}

const OrderableConceptSearchWorkspace: React.FC<OrderableConceptSearchWorkspaceProps> = (props) => {
  const { t } = useTranslation();
  const {
    order: initialOrder,
    orderTypeUuid,
    orderableConceptSets: propOrderableConceptSets,
  } = isWorkspace2Props(props) ? props.workspaceProps : props;
  const orderBasketWorkspaceName = isWorkspace2Props(props)
    ? (props.workspaceProps.orderBasketWorkspaceName ?? 'order-basket')
    : (props.orderBasketWorkspaceName ?? 'order-basket');
  const isTablet = useLayoutType() === 'tablet';
  const { careSettingUuid, orderTypes } = useConfig<ConfigObject>();
  const prepareOrderPostData = useCallback(
    (order: OrderBasketItem, patientUuid: string, encounterUuid: string | null) =>
      prepOrderPostData(order, patientUuid, encounterUuid, careSettingUuid),
    [careSettingUuid],
  );
  const { orders } = useOrderBasket<OrderBasketItem>(orderTypeUuid, prepareOrderPostData);
  const [currentOrder, setCurrentOrder] = useState(initialOrder);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [workspaceTitle, setWorkspaceTitle] = useState(t('searchOrderables', 'Search orderables'));
  const { orderType } = useOrderType(orderTypeUuid);
  const getOrderTypeLabel = useOrderTypeLabel();
  const orderTypeLabel = getOrderTypeLabel(orderTypeUuid, orderType?.display);
  const orderTypeConfig = orderTypes.find((orderType) => orderType.orderTypeUuid === orderTypeUuid);
  const requireDiagnosis = Boolean(orderTypeConfig?.requireDiagnosis);
  const patientUuid = isWorkspace2Props(props)
    ? (props.groupProps?.patientUuid ?? getPatientUuidFromStore())
    : getPatientUuidFromStore();
  const { activeVisit } = useVisitOrOfflineVisit(patientUuid);
  const { diagnoses } = useVisitDiagnoses(requireDiagnosis ? activeVisit?.uuid : null);
  const visitDiagnosis = useMemo(() => summarizeDiagnoses(diagnoses), [diagnoses]);
  const handleSetTitle = useCallback(
    (value: string) => {
      if (isWorkspace2Props(props)) {
        setWorkspaceTitle(value);
      } else {
        props.setTitle(value);
      }
    },
    [props],
  );

  const returnToOrderBasket = useCallback(
    (discardUnsavedChanges = false) => {
      if (isWorkspace2Props(props)) {
        if (discardUnsavedChanges) {
          setHasUnsavedChanges(false);
        }
        void props.closeWorkspace({ discardUnsavedChanges });
        return;
      }

      props.closeWorkspace({
        ignoreChanges: discardUnsavedChanges,
        onWorkspaceClose: () => launchPatientWorkspace(orderBasketWorkspaceName),
        closeWorkspaceGroup: false,
      });
    },
    [orderBasketWorkspaceName, props],
  );

  const handlePromptBeforeClosing = useCallback(
    (callback: () => boolean) => {
      if (isWorkspace2Props(props)) {
        setHasUnsavedChanges(callback());
      } else {
        props.promptBeforeClosing(callback);
      }
    },
    [props],
  );

  useEffect(() => {
    if (orderTypeLabel) {
      handleSetTitle(
        t(`addOrderableForOrderType`, 'Add {{orderTypeDisplay}}', {
          orderTypeDisplay: orderTypeLabel.toLocaleLowerCase(),
        }),
      );
    }
  }, [handleSetTitle, orderTypeLabel, t]);

  const orderableConceptSets = useMemo(
    () => orderTypeConfig?.orderableConceptSets ?? propOrderableConceptSets ?? [],
    [orderTypeConfig, propOrderableConceptSets],
  );

  const openOrderForm = useCallback(
    (order: OrderBasketItem) => {
      const existingOrder = orders.find((prevOrder) => ordersEqual(prevOrder, order));
      if (existingOrder) {
        setCurrentOrder(existingOrder);
      } else {
        setCurrentOrder(order);
      }
    },
    [orders],
  );

  const content = (
    <div className={styles.workspaceWrapper}>
      {!isTablet && (
        <div className={styles.backButton}>
          <Button
            iconDescription="Return to order basket"
            kind="ghost"
            onClick={() => returnToOrderBasket()}
            renderIcon={(props: ComponentProps<typeof ArrowLeftIcon>) => <ArrowLeftIcon size={24} {...props} />}
            size="sm"
          >
            <span>{t('backToOrderBasket', 'Back to order basket')}</span>
          </Button>
        </div>
      )}
      {currentOrder ? (
        <OrderForm
          initialOrder={currentOrder}
          promptBeforeClosing={handlePromptBeforeClosing}
          orderTypeUuid={orderTypeUuid}
          returnToOrderBasket={returnToOrderBasket}
          requireDiagnosis={requireDiagnosis}
          visitDiagnosis={visitDiagnosis}
        />
      ) : (
        <ConceptSearch
          openOrderForm={openOrderForm}
          returnToOrderBasket={returnToOrderBasket}
          orderableConceptSets={orderableConceptSets}
          orderTypeUuid={orderTypeUuid}
          orderTypeLabel={orderTypeLabel}
          searchEquivalences={orderTypeConfig?.searchEquivalences}
          requireDiagnosis={requireDiagnosis}
          visitDiagnosis={visitDiagnosis}
        />
      )}
    </div>
  );

  if (isWorkspace2Props(props)) {
    return (
      <Workspace2 title={workspaceTitle} hasUnsavedChanges={hasUnsavedChanges}>
        {content}
      </Workspace2>
    );
  }

  return content;
};

interface ConceptSearchProps {
  returnToOrderBasket: (discardUnsavedChanges?: boolean) => void;
  openOrderForm: (search: OrderBasketItem) => void;
  orderTypeUuid: string;
  orderableConceptSets: Array<string>;
  orderTypeLabel: string;
  searchEquivalences?: Array<SearchEquivalence>;
  requireDiagnosis: boolean;
  visitDiagnosis: string;
}

function ConceptSearch({
  returnToOrderBasket,
  orderTypeUuid,
  openOrderForm,
  orderableConceptSets,
  orderTypeLabel,
  searchEquivalences,
  requireDiagnosis,
  visitDiagnosis,
}: ConceptSearchProps) {
  const { t } = useTranslation();
  const isTablet = useLayoutType() === 'tablet';
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const focusAndClearSearchInput = () => {
    setSearchTerm('');
    searchInputRef.current?.focus();
  };

  const handleSearchTermChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    setSearchTerm(event.target.value ?? '');

  return (
    <div className={styles.searchPopupContainer}>
      <ResponsiveWrapper>
        <Search
          autoFocus
          size="lg"
          placeholder={t('searchFieldOrder', 'Search {{orderType}}', {
            orderType: orderTypeLabel,
          })}
          labelText={t('searchFieldOrder', 'Search {{orderType}}', {
            orderType: orderTypeLabel,
          })}
          onChange={handleSearchTermChange}
          ref={searchInputRef}
          value={searchTerm}
        />
      </ResponsiveWrapper>
      <OrderableConceptSearchResults
        searchTerm={debouncedSearchTerm}
        openOrderForm={openOrderForm}
        focusAndClearSearchInput={focusAndClearSearchInput}
        returnToOrderBasket={returnToOrderBasket}
        orderTypeUuid={orderTypeUuid}
        orderableConceptSets={orderableConceptSets}
        searchEquivalences={searchEquivalences}
        requireDiagnosis={requireDiagnosis}
        visitDiagnosis={visitDiagnosis}
      />
      {isTablet && (
        <div className={styles.separatorContainer}>
          <p className={styles.separator}>{t('or', 'or')}</p>
          <Button iconDescription="Return to order basket" kind="ghost" onClick={() => returnToOrderBasket()}>
            {t('returnToOrderBasket', 'Return to order basket')}
          </Button>
        </div>
      )}
    </div>
  );
}

export default OrderableConceptSearchWorkspace;
