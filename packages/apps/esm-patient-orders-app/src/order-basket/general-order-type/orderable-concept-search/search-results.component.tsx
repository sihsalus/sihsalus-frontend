import { Button, ButtonSkeleton, SkeletonText, Tile } from '@carbon/react';
import { ShoppingCartArrowUp } from '@carbon/react/icons';
import {
  ArrowRightIcon,
  ShoppingCartArrowDownIcon,
  useConfig,
  useLayoutType,
  useSession,
} from '@openmrs/esm-framework';
import {
  type OrderBasketItem,
  type SearchableConcept,
  type SearchEquivalence,
  useOrderBasket,
} from '@openmrs/esm-patient-common-lib';
import classNames from 'classnames';
import React, { type ComponentProps, useCallback, useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { type ConfigObject } from '../../../config-schema';
import { getPriorityConfig } from '../../../utils';
import { createEmptyOrder, prepOrderPostData } from '../resources';

import styles from './search-results.scss';
import { useOrderableConcepts } from './useOrderableConcepts';

// The imaging catalog has about 700 examinations: a longer list is slower to draw and to read than one more word.
const maxVisibleResults = 50;

interface OrderableConceptSearchResultsProps {
  searchTerm: string;
  openOrderForm: (order: OrderBasketItem) => void;
  focusAndClearSearchInput: () => void;
  orderableConceptSets: Array<string>;
  orderTypeUuid: string;
  returnToOrderBasket: (discardUnsavedChanges?: boolean) => void;
  searchEquivalences?: Array<SearchEquivalence>;
  requireDiagnosis?: boolean;
  /** Diagnoses recorded in the current visit, to complete an order without opening its form. */
  visitDiagnosis?: string;
}

const OrderableConceptSearchResults: React.FC<OrderableConceptSearchResultsProps> = ({
  searchTerm,
  openOrderForm,
  focusAndClearSearchInput,
  orderableConceptSets,
  orderTypeUuid,
  returnToOrderBasket,
  searchEquivalences,
  requireDiagnosis,
  visitDiagnosis,
}) => {
  const { t } = useTranslation();
  const isTablet = useLayoutType() === 'tablet';
  const { results, isLoading, error } = useOrderableConcepts(searchTerm, orderableConceptSets, searchEquivalences);
  const hasMoreResults = results.length > maxVisibleResults;

  if (isLoading) {
    return <TestTypeSearchSkeleton />;
  }

  if (error) {
    return (
      <Tile className={styles.emptyState}>
        <div>
          <h4 className={styles.heading}>{t('catalogNotLoaded', 'The catalog could not be loaded')}</h4>
          <p className={styles.bodyShort01}>
            {t('catalogNotLoadedMessage', 'Check the connection. It will be tried again on its own.')}
          </p>
        </div>
      </Tile>
    );
  }

  if (!orderableConceptSets.length) {
    return (
      <Tile className={styles.emptyState}>
        <p className={styles.bodyShort01}>
          {t('noCatalogForOrderType', 'This order type does not have a catalog to choose from yet.')}
        </p>
      </Tile>
    );
  }

  if (!searchTerm.trim() && hasMoreResults) {
    return (
      <Tile className={styles.emptyState}>
        <p className={styles.bodyShort01}>
          {t('typeToSearchCatalog', 'Type the name or the code. The catalog has {{count}} options.', {
            count: results.length,
          })}
        </p>
      </Tile>
    );
  }

  if (results.length) {
    return (
      <div className={styles.container}>
        {searchTerm && (
          <div className={styles.orderBasketSearchResultsHeader}>
            <span className={styles.searchResultsCount}>
              {t('searchResultsMatchesForTerm', '{{count}} results for "{{searchTerm}}"', {
                count: results.length,
                searchTerm,
              })}
            </span>
            <Button kind="ghost" onClick={focusAndClearSearchInput} size={isTablet ? 'md' : 'sm'}>
              {t('clearSearchResults', 'Clear results')}
            </Button>
          </div>
        )}
        {hasMoreResults && (
          <p className={styles.resultsNote}>
            {t('showingFirstResults', 'These are the first {{shown}}. Add another word to narrow the search.', {
              shown: maxVisibleResults,
            })}
          </p>
        )}
        {results[0].approximateMatch && (
          <p className={styles.resultsNote}>
            {t('similarNames', 'No name matches exactly. These are similar: check the name before ordering.')}
          </p>
        )}
        <div className={styles.resultsContainer} role="list">
          {results.slice(0, maxVisibleResults).map((concept) => (
            <OrderableConceptResultItem
              key={concept.conceptUuid}
              openOrderForm={openOrderForm}
              concept={concept}
              orderTypeUuid={orderTypeUuid}
              returnToOrderBasket={returnToOrderBasket}
              requireDiagnosis={requireDiagnosis}
              visitDiagnosis={visitDiagnosis}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Tile className={styles.emptyState}>
      <div>
        <h4 className={styles.heading}>
          {t('noResultsForTestTypeSearch', 'No results to display for "{{searchTerm}}"', {
            searchTerm,
          })}
        </h4>
        <p className={styles.bodyShort01}>{t('tryAnotherWord', 'Try another word, a shorter one or the code.')}</p>
        <Button kind="ghost" onClick={focusAndClearSearchInput} size={isTablet ? 'md' : 'sm'}>
          {t('clearSearchResults', 'Clear results')}
        </Button>
      </div>
    </Tile>
  );
};

const TestTypeSearchSkeleton = () => {
  const isTablet = useLayoutType() === 'tablet';
  const tileClassName = classNames({
    [styles.tabletSearchResultTile]: isTablet,
    [styles.desktopSearchResultTile]: !isTablet,
    [styles.skeletonTile]: true,
  });
  const buttonSize = isTablet ? 'md' : 'sm';

  return (
    <div className={styles.searchResultSkeletonWrapper}>
      <div className={styles.orderBasketSearchResultsHeader}>
        <SkeletonText className={styles.searchResultCntSkeleton} />
        <ButtonSkeleton size={buttonSize} />
      </div>
      {[
        'search-result-skeleton-1',
        'search-result-skeleton-2',
        'search-result-skeleton-3',
        'search-result-skeleton-4',
      ].map((skeletonId) => (
        <Tile key={skeletonId} className={tileClassName}>
          <SkeletonText />
        </Tile>
      ))}
    </div>
  );
};

interface OrderableConceptResultItemProps {
  concept: SearchableConcept;
  openOrderForm: (searchResult: OrderBasketItem) => void;
  orderTypeUuid: string;
  returnToOrderBasket: (discardUnsavedChanges?: boolean) => void;
  requireDiagnosis?: boolean;
  visitDiagnosis?: string;
}

const OrderableConceptResultItem: React.FC<OrderableConceptResultItemProps> = ({
  concept,
  openOrderForm,
  orderTypeUuid,
  returnToOrderBasket,
  requireDiagnosis,
  visitDiagnosis,
}) => {
  const { t } = useTranslation();
  const nameId = useId();
  const isTablet = useLayoutType() === 'tablet';
  const session = useSession();
  const { careSettingUuid, priorityConfigs } = useConfig<ConfigObject>();
  const prepareOrderPostData = useCallback(
    (order: OrderBasketItem, patientUuid: string, encounterUuid: string | null) =>
      prepOrderPostData(order, patientUuid, encounterUuid, careSettingUuid),
    [careSettingUuid],
  );
  const { orders, setOrders } = useOrderBasket<OrderBasketItem>(orderTypeUuid, prepareOrderPostData);

  const orderAlreadyInBasket = useMemo(
    () => orders?.some((order) => order.concept.uuid === concept.conceptUuid),
    [orders, concept],
  );

  const createOrderBasketItem = useCallback(
    (): OrderBasketItem => ({
      ...createEmptyOrder(
        { uuid: concept.conceptUuid, display: concept.label },
        session?.currentProvider?.uuid,
        orderTypeUuid,
        getPriorityConfig(priorityConfigs, 'ROUTINE'),
      ),
      orderReasonNonCoded: requireDiagnosis ? visitDiagnosis : undefined,
    }),
    [concept, orderTypeUuid, priorityConfigs, requireDiagnosis, session?.currentProvider?.uuid, visitDiagnosis],
  );

  const addToBasket = useCallback(() => {
    const orderBasketItem = createOrderBasketItem();
    orderBasketItem.isOrderIncomplete =
      !orderBasketItem.urgency || (requireDiagnosis && !orderBasketItem.orderReasonNonCoded);
    setOrders([...orders, orderBasketItem]);
    returnToOrderBasket(true);
  }, [orders, setOrders, createOrderBasketItem, requireDiagnosis, returnToOrderBasket]);

  const removeFromBasket = useCallback(() => {
    setOrders(orders.filter((order) => order?.concept?.uuid !== concept.conceptUuid));
  }, [setOrders, orders, concept.conceptUuid]);

  return (
    <Tile
      className={classNames(styles.searchResultTile, { [styles.tabletSearchResultTile]: isTablet })}
      role="listitem"
    >
      <div className={classNames(styles.searchResultTileContent, styles.text02)}>
        <p id={nameId} className={styles.heading}>
          {concept.label}
        </p>
        {concept.matchedName && concept.matchedName !== concept.label && (
          <p className={styles.bodyShort01}>
            {t('alsoListedAs', 'Also listed as: {{name}}', { name: concept.matchedName })}
          </p>
        )}
      </div>
      <div className={styles.searchResultActions}>
        {orderAlreadyInBasket ? (
          <Button
            kind="danger--ghost"
            renderIcon={(props) => <ShoppingCartArrowUp size={16} {...props} />}
            onClick={removeFromBasket}
          >
            {t('removeFromBasket', 'Remove from basket')}
          </Button>
        ) : concept.approximateMatch ? null : (
          <Button
            aria-describedby={nameId}
            kind="ghost"
            renderIcon={(props: ComponentProps<typeof ShoppingCartArrowDownIcon>) => (
              <ShoppingCartArrowDownIcon size={16} {...props} />
            )}
            onClick={addToBasket}
          >
            {t('directlyAddToBasket', 'Add to basket')}
          </Button>
        )}
        <Button
          aria-describedby={nameId}
          kind="ghost"
          renderIcon={(props: ComponentProps<typeof ArrowRightIcon>) => <ArrowRightIcon size={16} {...props} />}
          onClick={() => openOrderForm(createOrderBasketItem())}
        >
          {t('goToDrugOrderForm', 'Order form')}
        </Button>
      </div>
    </Tile>
  );
};

export default OrderableConceptSearchResults;
