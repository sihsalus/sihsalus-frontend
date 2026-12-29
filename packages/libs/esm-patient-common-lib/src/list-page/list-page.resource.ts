import { useCallback, useState } from 'react';

export interface ListPagination {
  currentPage: number;
  goTo: (page: number) => void;
  pageSize: number;
  setPageSize: (pageSize: number) => void;
  totalItems: number;
}

export interface ListData<Row> {
  error?: unknown;
  /** While it is true, the rows are the ones of the previous page or search. */
  isLoading: boolean;
  onRefresh: () => void;
  pagination: ListPagination;
  /** Undefined until the first answer. */
  rows?: Array<Row>;
}

/** The page in sight. Another search or filter starts again at the first one. */
export function useListPagination(filterKey: string): Omit<ListPagination, 'totalItems'> {
  const [pageSize, setPageSize] = useState(10);
  const [chosen, setChosen] = useState({ filterKey, page: 1 });
  if (chosen.filterKey !== filterKey) {
    // The page is forgotten at once, or it would come back with the previous search.
    setChosen({ filterKey, page: 1 });
  }
  const goTo = useCallback((page: number) => setChosen({ filterKey, page }), [filterKey]);

  return { currentPage: chosen.filterKey === filterKey ? chosen.page : 1, goTo, pageSize, setPageSize };
}

/** The pages of a list that is already whole and filtered. */
export function useLocalPages<Row>(
  rows: Array<Row> | undefined,
  filterKey: string,
): Pick<ListData<Row>, 'pagination' | 'rows'> {
  const page = useListPagination(filterKey);
  const start = (page.currentPage - 1) * page.pageSize;

  return { pagination: { ...page, totalItems: rows?.length ?? 0 }, rows: rows?.slice(start, start + page.pageSize) };
}
