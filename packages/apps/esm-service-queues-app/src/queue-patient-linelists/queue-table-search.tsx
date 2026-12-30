import type { DataTableProps } from '@carbon/react';
import { ConfigurableLink } from '@openmrs/esm-framework';

export function patientNameCell(patientUuid: string, name: string) {
  return {
    content: <ConfigurableLink to={`${globalThis.spaBase}/patient/${patientUuid}/chart`}>{name}</ConfigurableLink>,
    filterableValue: name,
  };
}

type FilterRows = NonNullable<DataTableProps<unknown, unknown[]>['filterRows']>;

function isNameCell(value: unknown): value is ReturnType<typeof patientNameCell> {
  return typeof value === 'object' && value !== null && 'content' in value && 'filterableValue' in value;
}

function cellText(value: unknown): string {
  if (isNameCell(value)) return value.filterableValue ?? '';
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

export function queueCellContent(value: unknown) {
  return isNameCell(value) ? value.content : cellText(value);
}

// Optional fields such as phone numbers may be absent. Search the text shown
// in the name link without depending on its React element structure.
export const filterQueueRows: FilterRows = ({ rowIds, headers, cellsById, inputValue, getCellId }) => {
  const query = inputValue.toLowerCase();
  return rowIds.filter((id) =>
    headers.some(({ key }) => cellText(cellsById[getCellId(id, key)]?.value).toLowerCase().includes(query)),
  );
};
