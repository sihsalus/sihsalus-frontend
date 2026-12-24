import React from 'react';
import { useTranslation } from 'react-i18next';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import { OperationType } from '../core/api/types/stockOperation/StockOperationType';
import { RowFact } from '../core/components/list-page/list-page.component';
import { translateStockOperationStatus, translateStockOperationType } from '../core/utils/translationUtils';
import styles from './stock-operation-details.scss';
import StockOperationNumber from './stock-operation-number.component';
import useStockOperationLinks from './stock-operations-forms/hooks/useStockOperationLinks';

const typesWithLinks: Array<string | null | undefined> = [
  OperationType.REQUISITION_OPERATION_TYPE,
  OperationType.STOCK_ISSUE_OPERATION_TYPE,
];

/** What was issued for a requisition, or the requisition that a stock issue answers. */
const StockOperationLinks: React.FC<{ stockOperation: StockOperationDTO }> = ({ stockOperation }) => {
  const { t } = useTranslation();
  const { operationLinks } = useStockOperationLinks(
    typesWithLinks.includes(stockOperation.operationType) ? stockOperation.uuid : null,
  );
  const related = operationLinks.map((link) =>
    link.parentUuid === stockOperation.uuid
      ? {
          isVoided: link.childVoided,
          number: link.childOperationNumber,
          status: link.childStatus,
          type: link.childOperationTypeName,
          uuid: link.childUuid,
        }
      : {
          isVoided: link.parentVoided,
          number: link.parentOperationNumber,
          status: link.parentStatus,
          type: link.parentOperationTypeName,
          uuid: link.parentUuid,
        },
  );

  return related.length ? (
    <RowFact name={t('relatedTransactions', 'Related transactions')}>
      {related.map(({ isVoided, number, status, type, uuid }) => (
        <span className={styles.link} key={uuid}>
          <span>{translateStockOperationType(t, type)}</span>
          <StockOperationNumber isReadOnly={isVoided} number={number} uuid={uuid} />
          <span>{translateStockOperationStatus(t, status)}</span>
        </span>
      ))}
    </RowFact>
  ) : null;
};

export default StockOperationLinks;
