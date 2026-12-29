import { type TFunction } from 'i18next';

/** What can be asked of a report, with the name and the spelling of the server. */
export type ReportParameter =
  | 'ChildLocations'
  | 'Date'
  | 'EndDate'
  | 'Fullfillment'
  | 'InventoryGroupBy'
  | 'Limit'
  | 'Location'
  | 'MaxReorderLevelRatio'
  | 'MostLeastMoving'
  | 'Patient'
  | 'StartDate'
  | 'StockItem'
  | 'StockItemCategory'
  | 'StockSource'
  | 'StockSourceDestination';

export interface ReportType {
  /** In English. */
  name: string;
  parameters?: Array<ReportParameter>;
  systemName: string;
  uuid: string;
}

/** The name of a report and what it brings. The server only has its name in English. */
export function getReportTexts(t: TFunction, systemName?: string): { help: string; name: string } | undefined {
  const texts: Record<string, { help: string; name: string }> = {
    DISPENSING_LOGS: {
      help: t('dispensingReportHelp', 'Each delivery to a patient, with its item, its batch and who made it.'),
      name: t('dispensingReport', 'Dispensing'),
    },
    FULFILLMENT_PRESCRIPTIONS_REPORT: {
      help: t('fulfillmentReportHelp', 'The prescriptions delivered in full, in part or not at all.'),
      name: t('fulfillmentReport', 'Prescriptions by how much was delivered'),
    },
    MOST_LEAST_MOVING_ITEMS: {
      help: t('movingReportHelp', 'The items delivered to patients the most or the least.'),
      name: t('movingReport', 'Items delivered the most or the least'),
    },
    PRESCRIBED_DRUGS_REPORT: {
      help: t('prescribedReportHelp', 'Each prescribed drug, with its dose and what was delivered of it.'),
      name: t('prescribedReport', 'Prescribed drugs'),
    },
    STOCK_CONSUMPTION_REPORT: {
      help: t(
        'consumptionReportHelp',
        'What there was of each item at the start and at the end, and what came in and out.',
      ),
      name: t('consumptionReport', 'Consumption'),
    },
    STOCK_EXPIRY_FORECAST_REPORT: {
      help: t(
        'expiryForecastReportHelp',
        'What will expire without being used in the next months, if consumption goes on as in the months you choose.',
      ),
      name: t('expiryForecastReport', 'Forecast of losses by expiration'),
    },
    STOCK_EXPIRY_REPORT: {
      help: t('expiryReportHelp', 'The batches that expire between two days, with what is left of each one.'),
      name: t('expiryReport', 'Expirations'),
    },
    STOCK_FORECAST_REPORT: {
      help: t(
        'stockForecastReportHelp',
        'What will be left of each item in the next months, if consumption goes on as in the months you choose.',
      ),
      name: t('stockForecastReport', 'Forecast of the stock'),
    },
    STOCK_ISSUE_REPORT: {
      help: t(
        'issueReportHelp',
        'What left for another place of the establishment, with its requisition and its batch.',
      ),
      name: t('issueReport', 'Stock issues'),
    },
    STOCK_OUT_REPORT: {
      help: t('stockOutReportHelp', 'What had run out, or was about to, at the end of a day.'),
      name: t('stockOutReport', 'Out of stock'),
    },
    STOCK_RECEIPT_REPORT: {
      help: t('receiptReportHelp', 'What came from the sources, with its batch, its expiration and its price.'),
      name: t('receiptReport', 'Receipts'),
    },
    STOCK_STATUS_REPORT: {
      help: t('statusReportHelp', 'What there was of each item at the end of a day.'),
      name: t('statusReport', 'Stock on a date'),
    },
    STOCK_TRANSFER_IN_REPORT: {
      help: t('transferInReportHelp', 'What arrived from another place of the establishment, with its batch.'),
      name: t('transferInReport', 'Stock issues received'),
    },
    STOCK_TRANSFER_OUT_REPORT: {
      help: t('transferOutReportHelp', 'What left the establishment, with its destination and its batch.'),
      name: t('transferOutReport', 'External transfers'),
    },
  };

  return systemName ? texts[systemName] : undefined;
}

/** Which report was asked for, from the parameters that the server keeps. */
export const readReportSystemName = (parameters?: string | null) => /^param\.report=(\w+)/m.exec(parameters ?? '')?.[1];
