import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWRImmutable from 'swr/immutable';
import { ResourceRepresentation, toQueryParams } from '../../core/api/api';
import { type PageableResult } from '../../core/api/types/PageableResult';
import { type StockItemDTO } from '../../core/api/types/stockItem/StockItem';
import { type StockItemPackagingUOMDTO } from '../../core/api/types/stockItem/StockItemPackagingUOM';
import { type StockItemReferenceDTO } from '../../core/api/types/stockItem/StockItemReference';
import { type StockRule } from '../../core/api/types/stockItem/StockRule';
import { type PickerOption } from '../../core/components/search-picker/search-picker.component';
import { parseDecimal } from '../../core/utils/parse-decimal';
import { getItemName } from '../stock-item.utils';

const stockUrl = `${restBaseUrl}/stockmanagement`;

/** The unit in which an item is counted and handed over. Every item has it, whatever packages it comes in. */
export const singleUnit = 'single';

export type ProductKind = 'drug' | 'other';

/** How a supplier calls the item. */
export interface CodeLine {
  code: string;
  sourceUuid: string;
  /** Only the lines that the server already has. */
  uuid?: string;
}

/** What there has to be in a place at least. */
export interface MinimumLine {
  placeUuid: string;
  quantity: string;
  unitKey: string;
  uuid?: string;
}

/** A package in which the item comes, and how many single units it holds. */
export interface PackageLine {
  /** What the other fields keep to say that they are about this package. */
  key: string;
  size: string;
  unitUuid: string;
  uuid?: string;
}

let newPackages = 0;

export const createPackage = (): PackageLine => ({ key: `new-${++newPackages}`, size: '', unitUuid: '' });

/** An item as it is typed: numbers are texts until they are saved. */
export interface ItemFormValues {
  acronym: string;
  categoryUuid: string;
  codes: Array<CodeLine>;
  commonName: string;
  dispensingUnitUuid: string;
  /** How many days before it expires there has to be a notice. */
  expiryNotice: string;
  hasExpiration: boolean;
  kind: ProductKind;
  minimums: Array<MinimumLine>;
  packages: Array<PackageLine>;
  price: string;
  priceUnitKey: string;
  product: PickerOption | null;
  reorderLevel: string;
  reorderLevelUnitKey: string;
  supplierUuid: string;
  usualUnitKey: string;
}

/** What the server has of an item. */
export interface SavedItem {
  codes: Array<StockItemReferenceDTO>;
  item: StockItemDTO;
  minimums: Array<StockRule>;
  units: Array<StockItemPackagingUOMDTO>;
}

async function fetchItem(stockItemUuid: string): Promise<SavedItem> {
  const filter = { stockItemUuid, v: ResourceRepresentation.Full };
  const [{ data: item }, { data: codes }, { data: minimums }] = await Promise.all([
    openmrsFetch<StockItemDTO>(`${stockUrl}/stockitem/${stockItemUuid}?v=${ResourceRepresentation.Full}`),
    openmrsFetch<PageableResult<StockItemReferenceDTO>>(`${stockUrl}/stockitemreference${toQueryParams(filter)}`),
    openmrsFetch<PageableResult<StockRule>>(`${stockUrl}/stockrule${toQueryParams(filter)}`),
  ]);

  return { codes: codes?.results ?? [], item, minimums: minimums?.results ?? [], units: item.packagingUnits ?? [] };
}

/** An item as the server has it when its form is opened, and not as it was the last time. */
export const useSavedItem = (stockItemUuid: string, opening?: number) =>
  useSWRImmutable<SavedItem, Error>(['stock-item-form', stockItemUuid, opening], () => fetchItem(stockItemUuid));

/** Whether a product already has its item. */
export async function isInInventory(kind: ProductKind, productUuid: string) {
  const { data } = await openmrsFetch<PageableResult<StockItemDTO>>(
    `${stockUrl}/stockitem${toQueryParams({
      v: ResourceRepresentation.REF,
      // An item of a drug also has the concept of the drug.
      isDrug: String(kind === 'drug'),
      [kind === 'drug' ? 'drugUuid' : 'conceptUuid']: productUuid,
      limit: 1,
    })}`,
  );
  return Boolean(data?.results?.length);
}

const isSingle = ({ factor, packagingUomUuid }: StockItemPackagingUOMDTO, conceptUuid?: string | null) =>
  Number(factor) === 1 && packagingUomUuid === conceptUuid;

const toText = (value?: number | null) => (typeof value === 'number' ? String(value) : '');

export function getInitialValues(saved?: SavedItem): ItemFormValues {
  const { codes = [], item, minimums = [], units = [] } = saved ?? {};
  const single = units.find((unit) => isSingle(unit, item?.dispensingUnitUuid));
  // Something may still be said in a unit that the item no longer has: then the unit has to be chosen again.
  const getUnitKey = (uuid?: string | null) => {
    const unit = units.find((candidate) => candidate.uuid === uuid);
    return unit && unit === single ? singleUnit : (unit?.uuid ?? '');
  };

  return {
    acronym: item?.acronym ?? '',
    categoryUuid: item?.categoryUuid ?? '',
    codes: codes.map(({ referenceCode, stockSourceUuid, uuid }) => ({
      code: referenceCode ?? '',
      sourceUuid: stockSourceUuid ?? '',
      uuid,
    })),
    commonName: item?.commonName ?? '',
    dispensingUnitUuid: item?.dispensingUnitUuid ?? '',
    expiryNotice: toText(item?.expiryNotice),
    hasExpiration: item?.hasExpiration ?? true,
    kind: item && !item.drugUuid ? 'other' : 'drug',
    minimums: minimums.map(({ locationUuid, quantity, stockItemPackagingUOMUuid, uuid }) => ({
      placeUuid: locationUuid,
      quantity: toText(quantity),
      unitKey: getUnitKey(stockItemPackagingUOMUuid),
      uuid,
    })),
    packages: units
      .filter((unit) => unit !== single)
      .map(({ factor, packagingUomUuid = '', uuid = '' }) => ({
        key: uuid,
        size: toText(factor),
        unitUuid: packagingUomUuid,
        uuid,
      })),
    price: toText(item?.purchasePrice),
    priceUnitKey: getUnitKey(item?.purchasePriceUoMUuid),
    product: item ? { name: getItemName(item), uuid: item.drugUuid || item.conceptUuid || '' } : null,
    reorderLevel: toText(item?.reorderLevel),
    reorderLevelUnitKey: getUnitKey(item?.reorderLevelUoMUuid),
    supplierUuid: item?.preferredVendorUuid ?? '',
    usualUnitKey: getUnitKey(item?.defaultStockOperationsUoMUuid),
  };
}

export interface SaveResult {
  /** Why it stopped, when it could not do everything. */
  refusal?: unknown;
  /** What the server has now. There is nothing when not even the item could be registered. */
  saved?: SavedItem;
  /** What was typed, where every line that was saved knows its uuid. */
  values: ItemFormValues;
}

type Draft = Required<Pick<SaveResult, 'saved' | 'values'>>;

async function send<T>(resource: string, body: Record<string, unknown>, uuid?: string) {
  const { data } = await openmrsFetch<T>(`${stockUrl}/${resource}${uuid ? `/${uuid}` : ''}`, {
    body,
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  return data;
}

const erase = (resource: string, uuid = '') => openmrsFetch(`${stockUrl}/${resource}/${uuid}`, { method: 'DELETE' });

/** The uuid of the unit that a field has chosen, once it is saved. */
function getUnitUuid({ saved, values }: Draft, key: string) {
  const unit =
    key === singleUnit
      ? saved.units.find((candidate) => isSingle(candidate, values.dispensingUnitUuid))
      : values.packages.find((line) => line.key === key);
  return unit?.uuid ?? null;
}

/** What the server takes when an item is registered, and also when it is changed. */
const toItemPayload = (values: ItemFormValues) => ({
  acronym: values.acronym.trim() || null,
  categoryUuid: values.categoryUuid || null,
  commonName: values.commonName.trim() || null,
  dispensingUnitUuid: values.dispensingUnitUuid,
  expiryNotice: values.hasExpiration && values.expiryNotice.trim() ? Number(values.expiryNotice) : null,
  hasExpiration: values.hasExpiration,
  preferredVendorUuid: values.supplierUuid || null,
});

/**
 * The item is always counted in single units, and handed over in them. Without that unit the server would take for
 * boxes the tablets that the pharmacy hands over.
 */
async function saveUnits({ saved: { item, units }, values: { dispensingUnitUuid, packages } }: Draft) {
  if (!units.some((unit) => isSingle(unit, dispensingUnitUuid))) {
    const single = { factor: 1, packagingUomUuid: dispensingUnitUuid };
    const former = units.find((unit) => isSingle(unit, item.dispensingUnitUuid));
    if (former) {
      await send('stockitempackaginguom', single, former.uuid);
      former.packagingUomUuid = dispensingUnitUuid;
    } else {
      const { uuid } = await send<StockItemPackagingUOMDTO>('stockitempackaginguom', {
        ...single,
        stockItemUuid: item.uuid,
      });
      units.push({ ...single, uuid });
    }
  }

  // The size of a package that the server has never changes, because it would change every quantity counted with it.
  for (const line of packages) {
    if (!line.uuid) {
      const unit = { factor: parseDecimal(line.size), packagingUomUuid: line.unitUuid };
      const { uuid } = await send<StockItemPackagingUOMDTO>('stockitempackaginguom', {
        ...unit,
        stockItemUuid: item.uuid,
      });
      line.uuid = uuid;
      units.push({ ...unit, uuid });
    }
  }
}

/** The server clears whatever it does not receive, so everything goes every time. */
async function saveDetails(draft: Draft) {
  const { saved, values } = draft;
  const price = parseDecimal(values.price);
  const reorderLevel = parseDecimal(values.reorderLevel);

  saved.item = await send<StockItemDTO>(
    'stockitem',
    {
      ...toItemPayload(values),
      defaultStockOperationsUoMUuid: getUnitUuid(draft, values.usualUnitKey),
      dispensingUnitPackagingUoMUuid: getUnitUuid(draft, singleUnit),
      purchasePrice: price,
      purchasePriceUoMUuid: price === null ? null : getUnitUuid(draft, values.priceUnitKey),
      reorderLevel,
      reorderLevelUoMUuid: reorderLevel === null ? null : getUnitUuid(draft, values.reorderLevelUnitKey),
    },
    saved.item.uuid ?? undefined,
  );
}

async function saveCodes({ saved, values }: Draft) {
  for (const { uuid } of saved.codes.filter((code) => !values.codes.some((line) => line.uuid === code.uuid))) {
    await erase('stockitemreference', uuid);
    saved.codes = saved.codes.filter((code) => code.uuid !== uuid);
  }

  for (const line of values.codes) {
    const code = { referenceCode: line.code.trim(), stockSourceUuid: line.sourceUuid };
    const current = saved.codes.find(({ uuid }) => line.uuid && uuid === line.uuid);
    if (!current) {
      const { uuid } = await send<StockItemReferenceDTO>('stockitemreference', {
        ...code,
        stockItemUuid: saved.item.uuid,
      });
      line.uuid = uuid;
      saved.codes.push({ ...code, uuid });
    } else if (current.referenceCode !== code.referenceCode || current.stockSourceUuid !== code.stockSourceUuid) {
      await send('stockitemreference', { ...code, stockItemUuid: saved.item.uuid }, current.uuid);
      Object.assign(current, code);
    }
  }
}

const minutesPerDay = 24 * 60;

async function saveMinimums(draft: Draft, getMinimumName: (placeUuid: string) => string) {
  const { saved, values } = draft;
  for (const { uuid } of saved.minimums.filter(
    (minimum) => !values.minimums.some((line) => line.uuid === minimum.uuid),
  )) {
    await erase('stockrule', uuid);
    saved.minimums = saved.minimums.filter((minimum) => minimum.uuid !== uuid);
  }

  for (const line of values.minimums) {
    const unitUuid = getUnitUuid(draft, line.unitKey);
    // Only the minimum of a place that the person cannot change may be left without its unit.
    if (!unitUuid) {
      continue;
    }
    const minimum = { quantity: parseDecimal(line.quantity), stockItemPackagingUOMUuid: unitUuid };
    const current = saved.minimums.find(({ uuid }) => line.uuid && uuid === line.uuid);
    if (!current) {
      const created = await send<StockRule>('stockrule', {
        ...minimum,
        actionFrequency: 7 * minutesPerDay,
        enableDescendants: false,
        enabled: true,
        evaluationFrequency: minutesPerDay,
        locationUuid: line.placeUuid,
        name: getMinimumName(line.placeUuid).slice(0, 255),
        stockItemUuid: saved.item.uuid,
      });
      line.uuid = created.uuid;
      saved.minimums.push({ ...created, ...minimum });
    } else if (
      current.quantity !== minimum.quantity ||
      current.stockItemPackagingUOMUuid !== minimum.stockItemPackagingUOMUuid
    ) {
      const { actionFrequency, alertRole, description, enableDescendants, evaluationFrequency, mailRole, name } =
        current;
      await send(
        'stockrule',
        {
          ...minimum,
          actionFrequency,
          alertRole,
          description,
          enableDescendants,
          enabled: true,
          evaluationFrequency,
          mailRole,
          name,
        },
        current.uuid,
      );
      Object.assign(current, minimum);
    }
  }
}

/** A unit goes away at the end, when nothing of the item is said in it. What was counted with it stays the same. */
async function removeUnits(draft: Draft) {
  const { saved, values } = draft;
  const kept = [getUnitUuid(draft, singleUnit), ...values.packages.map(({ uuid }) => uuid)];
  for (const { uuid } of saved.units.filter((unit) => !kept.includes(unit.uuid))) {
    await erase('stockitempackaginguom', uuid);
    saved.units = saved.units.filter((unit) => unit.uuid !== uuid);
  }
}

const copyLines = <T extends object>(lines: Array<T>) => lines.map((line) => ({ ...line }));

/**
 * Leaves the item in the server as it was typed. It takes several requests: the units need the item, and the price,
 * the reorder level and the minimums need the units. The result has what could be done, so that trying again goes on
 * from there.
 */
export async function saveItem(
  values: ItemFormValues,
  getMinimumName: (placeUuid: string) => string,
  saved?: SavedItem,
): Promise<SaveResult> {
  const result: SaveResult = {
    saved: saved && {
      codes: copyLines(saved.codes),
      item: saved.item,
      minimums: copyLines(saved.minimums),
      units: copyLines(saved.units),
    },
    values: {
      ...values,
      codes: copyLines(values.codes),
      minimums: copyLines(values.minimums),
      packages: copyLines(values.packages),
    },
  };

  try {
    if (!result.saved) {
      const item = await send<StockItemDTO>('stockitem', {
        ...toItemPayload(values),
        [values.kind === 'drug' ? 'drugUuid' : 'conceptUuid']: values.product?.uuid,
      });
      result.saved = { codes: [], item, minimums: [], units: [] };
    }
    const draft = { saved: result.saved, values: result.values };
    await saveUnits(draft);
    await saveDetails(draft);
    await saveCodes(draft);
    await saveMinimums(draft, getMinimumName);
    await removeUnits(draft);
  } catch (refusal) {
    result.refusal = refusal;
  }
  return result;
}
