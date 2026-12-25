import {
  type FetchResponse,
  getLocale,
  openmrsFetch,
  parseDate,
  restBaseUrl,
  useDebounce,
} from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { TASK_STOCKMANAGEMENT_STOCKOPERATIONS_MUTATE, today } from '../../constants';
import { ResourceRepresentation, toQueryParams } from '../../core/api/api';
import { type PageableResult } from '../../core/api/types/PageableResult';
import { type Party } from '../../core/api/types/Party';
import { type StockBatchDTO } from '../../core/api/types/stockItem/StockBatchDTO';
import { LocationStockItemBatchNo, type StockItemDTO } from '../../core/api/types/stockItem/StockItem';
import { type StockItemInventory } from '../../core/api/types/stockItem/StockItemInventory';
import { type StockItemPackagingUOMDTO } from '../../core/api/types/stockItem/StockItemPackagingUOM';
import { LocationTypeLocation } from '../../core/api/types/stockOperation/LocationType';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationItemDTO } from '../../core/api/types/stockOperation/StockOperationItemDTO';
import { type StockOperationType } from '../../core/api/types/stockOperation/StockOperationType';
import { type FieldOption } from '../../core/components/form-fields/form-fields.component';
import { otherPersonUuid, type PersonOption } from '../../core/components/user-picker/user-picker.component';
import { parseExpiration } from '../../core/utils/expiration';
import { parseDecimal } from '../../core/utils/parse-decimal';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { getItemName } from '../../stock-items/stock-item.utils';
import { fetchStockItems } from '../../stock-items/stock-items.resource';
import { useStockPrivileges } from '../../stock-lookups/stock-lookups.resource';
import { type OperationAction } from '../stock-operation.utils';
import {
  createStockOperation,
  deleteStockOperationItem,
  executeStockOperationAction,
  type StockOperationItemPayload,
  type StockOperationPayload,
  updateStockOperation,
} from '../stock-operations.resource';
import type useOperationTypePermisions from './hooks/useOperationTypePermisions';
import useParties from './hooks/useParties';

/** An item of the operation as it is typed: numbers are texts until they are saved. */
export interface OperationLine {
  batchNo: string;
  commonName: string;
  expiration: Date | null;
  hasExpiration: boolean;
  /** An adjustment says whether it adds or takes away, so nobody has to type a negative number. */
  movement: '' | 'decrease' | 'increase';
  name: string;
  packagingUnits: Array<StockItemPackagingUOMDTO>;
  purchasePrice: string;
  quantity: string;
  /** What the requisition asked for. */
  requested?: { quantity: number; unitName: string; unitUuid: string };
  /** The batch that the server has for this line, which may be expired or gone from the place by now. */
  savedBatch?: { batchNo: string; expiration: Date | null; uuid: string };
  stockBatchUuid: string;
  stockItemUuid: string;
  unitUuid: string;
  /** Only the lines that the server already has. */
  uuid?: string;
}

export interface OperationFormValues {
  destinationUuid: string;
  /** Whether the operation waits for an approval before it changes the stock. */
  finish: 'now' | 'review';
  lines: Array<OperationLine>;
  operationDate: Date | null;
  reasonUuid: string;
  remarks: string;
  responsiblePerson: PersonOption | null;
  responsiblePersonOther: string;
  sourceUuid: string;
}

export type OperationRules = ReturnType<typeof useOperationTypePermisions>;

const toText = (value: number | null | undefined) => (typeof value === 'number' ? String(value) : '');

/** The unit in which the item is usually moved. With several and no usual one, the person has to choose. */
const getUsualUnitUuid = (units: Array<StockItemPackagingUOMDTO>) =>
  (
    units.find(({ isDefaultStockOperationsUoM }) => isDefaultStockOperationsUoM) ??
    (units.length === 1 ? units[0] : null)
  )?.uuid ?? '';

export const createLine = (item: StockItemDTO): OperationLine => ({
  batchNo: '',
  commonName: item.commonName ?? '',
  expiration: null,
  hasExpiration: Boolean(item.hasExpiration),
  movement: '',
  name: getItemName(item),
  packagingUnits: item.packagingUnits,
  purchasePrice: '',
  quantity: '',
  stockBatchUuid: '',
  stockItemUuid: item.uuid ?? '',
  unitUuid: getUsualUnitUuid(item.packagingUnits),
});

function toLine(item: StockOperationItemDTO): OperationLine {
  const batchNo = item.batchNo ?? '';
  const expiration = parseExpiration(item.expiration);
  const packagingUnits = item.packagingUnits ?? [];
  const quantity = item.quantity ?? null;

  return {
    batchNo,
    commonName: item.commonName ?? '',
    expiration,
    hasExpiration: Boolean(item.hasExpiration),
    movement: quantity === null ? '' : quantity < 0 ? 'decrease' : 'increase',
    name: item.stockItemName || item.commonName || '',
    packagingUnits,
    purchasePrice: toText(item.purchasePrice),
    quantity: quantity === null ? '' : String(Math.abs(quantity)),
    requested: item.quantityRequested
      ? {
          quantity: item.quantityRequested,
          unitName: item.quantityRequestedPackagingUOMName ?? '',
          unitUuid: item.quantityRequestedPackagingUOMUuid ?? '',
        }
      : undefined,
    savedBatch: item.stockBatchUuid ? { batchNo, expiration, uuid: item.stockBatchUuid } : undefined,
    stockBatchUuid: item.stockBatchUuid ?? '',
    stockItemUuid: item.stockItemUuid ?? '',
    unitUuid: item.stockItemPackagingUOMUuid || getUsualUnitUuid(packagingUnits),
    uuid: item.uuid ?? undefined,
  };
}

/** What a requisition asked for, to be issued: the batch is still to be chosen. */
const toIssuedLine = (item: StockOperationItemDTO): OperationLine => ({
  ...toLine(item),
  batchNo: '',
  expiration: null,
  requested: item.quantity
    ? {
        quantity: item.quantity,
        unitName: item.stockItemPackagingUOMName ?? '',
        unitUuid: item.stockItemPackagingUOMUuid ?? '',
      }
    : undefined,
  savedBatch: undefined,
  stockBatchUuid: '',
  uuid: undefined,
});

interface StartingPoint {
  /** The person who opens the form, when they answer for what they register. */
  me: PersonOption | null;
  operation?: StockOperationDTO;
  otherPersonName: string;
  places: OperationPlaces;
  requisition?: StockOperationDTO;
}

export function getInitialValues({
  me,
  operation,
  otherPersonName,
  places,
  requisition,
}: StartingPoint): OperationFormValues {
  const getResponsiblePerson = ({
    responsiblePersonFamilyName,
    responsiblePersonGivenName,
    responsiblePersonOther,
    responsiblePersonUuid,
  }: StockOperationDTO): PersonOption | null => {
    if (responsiblePersonOther) {
      return { name: otherPersonName, uuid: otherPersonUuid };
    }
    return responsiblePersonUuid
      ? {
          name: [responsiblePersonGivenName, responsiblePersonFamilyName].filter(Boolean).join(' '),
          uuid: responsiblePersonUuid,
        }
      : null;
  };

  // What was asked for goes from the place that attends the requisition to the place that made it.
  const { destinationUuid, sourceUuid } = operation ?? {
    destinationUuid: requisition?.sourceUuid,
    sourceUuid: requisition?.destinationUuid,
  };
  // Nobody has to choose a place when there is only one.
  const onlySource = places.sources.length === 1 ? places.sources[0].value : '';
  const onlyDestination = places.destinations.length === 1 ? places.destinations[0].value : '';

  return {
    destinationUuid: destinationUuid || (onlyDestination === (sourceUuid || onlySource) ? '' : onlyDestination),
    finish: operation?.approvalRequired === false ? 'now' : 'review',
    lines: operation
      ? (operation.stockOperationItems ?? []).map(toLine)
      : (requisition?.stockOperationItems ?? []).map(toIssuedLine),
    operationDate: operation ? parseDate(String(operation.operationDate)) : today(),
    reasonUuid: operation?.reasonUuid ?? '',
    remarks: operation?.remarks ?? '',
    responsiblePerson: operation ? getResponsiblePerson(operation) : me,
    responsiblePersonOther: operation?.responsiblePersonOther ?? '',
    sourceUuid: sourceUuid || onlySource,
  };
}

/** Where the stock of a type of operation can come from and go to, for the person who registers it. */
export function useOperationPlaces(operationType: StockOperationType) {
  const { t } = useTranslation();
  const { destinationParties, error: partiesError, isLoading, sourceParties } = useParties(operationType);
  const { error: privilegesError, isLoading: isLoadingPrivileges, privileges } = useStockPrivileges();

  const places = useMemo(() => {
    const scopes = (privileges ?? []).filter(
      ({ operationTypeUuid, privilege }) =>
        operationTypeUuid === operationType.uuid && privilege === TASK_STOCKMANAGEMENT_STOCKOPERATIONS_MUTATE,
    );
    const isAllowed = ({ locationUuid, uuid }: Party) =>
      scopes.some((scope) => scope.partyUuid === uuid || (locationUuid && scope.locationUuid === locationUuid));
    const toOptions = (parties: Array<Party>): Array<FieldOption> =>
      parties
        .map(({ name, uuid }) => ({ label: translateStockLocation(t, name), value: uuid }))
        .sort((first, second) => first.label.localeCompare(second.label, getLocale()));
    // The server asks for permission in the place that the stock leaves, unless it comes from outside.
    const isForSource = operationType.hasSource && operationType.sourceType === LocationTypeLocation;

    return {
      destinations: toOptions(isForSource ? destinationParties : destinationParties.filter(isAllowed)),
      sources: toOptions(isForSource ? sourceParties.filter(isAllowed) : sourceParties),
    };
  }, [destinationParties, operationType, privileges, sourceParties, t]);

  return { ...places, error: partiesError ?? privilegesError, isLoading: isLoading || isLoadingPrivileges };
}

export type OperationPlaces = Pick<ReturnType<typeof useOperationPlaces>, 'destinations' | 'sources'>;

const itemsPerSearch = 10;

/** The items whose name has the typed text, with the units in which each one is moved. */
export function useItemSearch(text: string) {
  const search = useDebounce(text.trim());
  const { data, error, isLoading } = useSWR<FetchResponse<PageableResult<StockItemDTO>>, Error>(
    search
      ? `${restBaseUrl}/stockmanagement/stockitem${toQueryParams({
          v: ResourceRepresentation.Full,
          limit: itemsPerSearch,
          q: search,
          startIndex: 0,
          totalCount: true,
        })}`
      : null,
    fetchStockItems,
    { keepPreviousData: true },
  );
  const items = search ? (data?.data?.results ?? []) : [];

  return {
    hasFailed: Boolean(error),
    hasMore: items.length > 0 && Number(data?.data?.totalCount ?? 0) > items.length,
    isLoading,
    items,
    /** Whether the search has answered, even if it found nothing. */
    isReady: Boolean(search && data && !isLoading),
  };
}

export interface BatchInPlace {
  batchNo: string;
  expiration: Date | null;
  /** How many of the smallest unit of the item are in the unit of the quantity. */
  factor: number;
  quantity: number;
  unitName: string;
  uuid: string;
}

const byExpiration = (first: BatchInPlace, second: BatchInPlace) =>
  Number(first.expiration ?? Infinity) - Number(second.expiration ?? Infinity);

interface BatchSearch {
  allowsExpired: boolean;
  /** A count or an adjustment may be about a batch that has nothing left in the place. */
  includesEmpty: boolean;
  placeUuid: string;
  /** Without an item nothing is asked. */
  stockItemUuid: string | null;
}

/** The batches of an item in a place, the one that expires first on top. */
export function useBatchesInPlace({ allowsExpired, includesEmpty, placeUuid, stockItemUuid }: BatchSearch) {
  const isAsked = Boolean(stockItemUuid && placeUuid);
  const inventory = useSWR<FetchResponse<PageableResult<StockItemInventory>>, Error>(
    isAsked
      ? `${restBaseUrl}/stockmanagement/stockiteminventory${toQueryParams({
          v: ResourceRepresentation.Default,
          stockItemUuid,
          partyUuid: placeUuid,
          groupBy: LocationStockItemBatchNo,
          // Unless it is told otherwise, the server leaves out what has expired.
          excludeExpired: !allowsExpired,
        })}`
      : null,
    openmrsFetch,
  );
  const everyBatch = useSWR<FetchResponse<PageableResult<StockBatchDTO>>, Error>(
    isAsked && includesEmpty
      ? `${restBaseUrl}/stockmanagement/stockbatch${toQueryParams({
          v: ResourceRepresentation.Default,
          stockItemUuid,
          excludeExpired: !allowsExpired,
          limit: 100,
        })}`
      : null,
    openmrsFetch,
  );

  const batches = useMemo(() => {
    const inPlace = (inventory.data?.data?.results ?? [])
      .filter(({ quantity }) => includesEmpty || quantity > 0)
      .map(
        ({ batchNumber, expiration, quantity, quantityFactor, quantityUoM, stockBatchUuid }): BatchInPlace => ({
          batchNo: batchNumber,
          expiration: parseExpiration(expiration),
          factor: Number(quantityFactor) || 1,
          quantity,
          unitName: quantityUoM,
          uuid: stockBatchUuid,
        }),
      );
    const found = new Set(inPlace.map(({ uuid }) => uuid));
    const elsewhere = (everyBatch.data?.data?.results ?? [])
      .filter(({ uuid }) => !found.has(uuid))
      .map(
        ({ batchNo, expiration, uuid }): BatchInPlace => ({
          batchNo,
          expiration: parseExpiration(expiration),
          factor: 1,
          quantity: 0,
          unitName: '',
          uuid,
        }),
      );
    return [...inPlace, ...elsewhere].sort(byExpiration);
  }, [everyBatch.data, includesEmpty, inventory.data]);

  return {
    batches,
    hasFailed: Boolean(inventory.error ?? everyBatch.error),
    isLoading: inventory.isLoading || everyBatch.isLoading,
  };
}

function toItemPayload(line: OperationLine, rules: OperationRules): StockOperationItemPayload {
  const quantity = parseDecimal(line.quantity);
  const { requested } = line;

  return {
    ...(rules.requiresActualBatchInfo
      ? {
          batchNo: line.batchNo.trim(),
          // The day alone: with an hour the server would not recognize the batch, and it might be another day.
          expiration: line.hasExpiration && line.expiration ? dayjs(line.expiration).format('YYYY-MM-DD') : undefined,
        }
      : {}),
    ...(rules.canCaptureQuantityPrice ? { purchasePrice: parseDecimal(line.purchasePrice) ?? undefined } : {}),
    ...(quantity === null
      ? {}
      : {
          quantity: rules.isNegativeQuantityAllowed && line.movement === 'decrease' ? -quantity : quantity,
          stockItemPackagingUOMUuid: line.unitUuid,
        }),
    // The server only takes what was asked for with a new line.
    ...(requested && !line.uuid
      ? { quantityRequested: requested.quantity, quantityRequestedPackagingUOMUuid: requested.unitUuid }
      : {}),
    stockBatchUuid: rules.requiresBatchUuid ? line.stockBatchUuid : undefined,
    stockItemUuid: line.stockItemUuid,
    uuid: line.uuid,
  };
}

function toPayload(
  values: OperationFormValues,
  lines: Array<OperationLine>,
  { hasDestination, hasSource }: StockOperationType,
  rules: OperationRules,
  operation?: StockOperationDTO,
): StockOperationPayload {
  const { responsiblePerson } = values;
  const typedName =
    responsiblePerson?.uuid === otherPersonUuid
      ? values.responsiblePersonOther.trim()
      : // The server never forgets a name that was typed, and it can only be replaced by another name.
        operation?.responsiblePersonOther && responsiblePerson?.name;

  return {
    approvalRequired: values.finish === 'review',
    // The server refuses a place that the type of operation does not have, even when it is empty.
    destinationUuid: hasDestination ? values.destinationUuid : undefined,
    externalReference: operation?.externalReference ?? undefined,
    operationDate: values.operationDate,
    reasonUuid: rules.requiresStockAdjustmentReason ? values.reasonUuid : undefined,
    remarks: values.remarks.trim(),
    ...(typedName ? { responsiblePersonOther: typedName } : { responsiblePersonUuid: responsiblePerson?.uuid }),
    sourceUuid: hasSource ? values.sourceUuid : undefined,
    stockOperationItems: lines.map((line) => toItemPayload(line, rules)),
  };
}

interface OperationToSave {
  /** What to do with the operation once it is saved. A draft stays as it is. */
  action?: OperationAction;
  /** The operation as the server has it. A new one is still to be created. */
  operation?: StockOperationDTO;
  operationType: StockOperationType;
  requisitionUuid?: string;
  rules: OperationRules;
  values: OperationFormValues;
}

export type SaveResult =
  /** Everything was done. */
  | { number?: string | null; outcome: 'done' }
  /** What was typed is saved, but the operation could not go on. */
  | { outcome: 'saved'; refusal: unknown; uuid: string }
  /** What was typed is not saved. The operation may have lost the lines that were removed. */
  | { operation?: StockOperationDTO; outcome: 'refused'; refusal: unknown };

/** Leaves the operation in the server as it was typed and takes it to its next status. */
export async function saveOperation({
  action,
  operation,
  operationType,
  requisitionUuid,
  rules,
  values,
}: OperationToSave): Promise<SaveResult> {
  const savedItems = operation?.stockOperationItems ?? [];
  const removedItems = savedItems.filter(({ uuid }) => !values.lines.some((line) => line.uuid === uuid));
  // An operation cannot be left without lines: when every one of them is new, the old ones go after them.
  const removesFirst = removedItems.length < savedItems.length;
  let current = operation;
  let number = operation?.operationNumber;
  let uuid = operation?.uuid;

  const removeItems = async () => {
    for (const removed of removedItems) {
      await deleteStockOperationItem(removed.uuid);
      current = {
        ...current,
        stockOperationItems: current.stockOperationItems.filter((item) => item.uuid !== removed.uuid),
      };
    }
  };

  try {
    if (operation) {
      if (removesFirst) {
        await removeItems();
      }
      // The server wants to see every line that it has.
      const lines = removesFirst ? values.lines : [...removedItems.map(toLine), ...values.lines];
      await updateStockOperation(operation, toPayload(values, lines, operationType, rules, operation));
    } else {
      const { data } = await createStockOperation({
        ...toPayload(values, values.lines, operationType, rules),
        operationTypeUuid: operationType.uuid,
        requisitionStockOperationUuid: requisitionUuid,
      });
      number = data.operationNumber;
      uuid = data.uuid;
    }
  } catch (refusal) {
    return { operation: current, outcome: 'refused', refusal };
  }

  try {
    if (operation && !removesFirst) {
      await removeItems();
    }
    if (action) {
      await executeStockOperationAction({ name: action, uuid });
    }
  } catch (refusal) {
    return { outcome: 'saved', refusal, uuid };
  }

  return { number, outcome: 'done' };
}
