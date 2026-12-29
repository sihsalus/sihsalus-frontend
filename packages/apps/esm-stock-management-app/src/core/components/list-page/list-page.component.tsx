import {
  Button,
  DataTableSkeleton,
  IconButton,
  Layer,
  Search,
  Table,
  TableBody,
  TableCell,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { ErrorState, isDesktop, TablePagination, useLayoutType } from '@openmrs/esm-framework';
import React, { Fragment, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ListData } from './list-page.resource';
import styles from './list-page.scss';

const pageSizes = [10, 20, 50];

export interface ListColumn<Row> {
  header: string;
  key: string;
  render: (row: Row) => React.ReactNode;
  /** A short text stays in one line, and a long one always has room for a few words in each. */
  text?: 'long' | 'short';
}

interface ListPageProps<Row> extends ListData<Row> {
  /** Buttons that create or load rows. */
  actions?: React.ReactNode;
  columns: Array<ListColumn<Row>>;
  description?: string;
  /** What a row shows when it is opened. */
  details?: { getName: (row: Row) => string; render: (row: Row) => React.ReactNode };
  emptyText: string;
  filters?: React.ReactNode;
  /** Whether the rows depend on a search or a filter. */
  isFiltered?: boolean;
  notice?: React.ReactNode;
  /** Empties the search and every filter. */
  onClear?: () => void;
  renderActions?: (row: Row) => React.ReactNode;
  search?: { label: string; onChange: (text: string) => void; value: string };
  title: string;
}

/** The name of a row, when it opens its form. */
export const RowButton: React.FC<{ children: React.ReactNode; onClick: () => void }> = ({ children, onClick }) => (
  <Button className={styles.rowButton} kind="ghost" onClick={onClick} size="sm">
    {children}
  </Button>
);

/** What helps to tell a row apart, under its name. */
export const RowNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className={styles.rowNote}>{children}</p>
);

/** What else is known about a row, side by side while it fits. */
export const RowFacts: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <dl className={styles.facts}>{children}</dl>
);

export const RowFact: React.FC<{ children: React.ReactNode; name: string }> = ({ children, name }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

/** A page of the module that is a list: its search, filters and actions stay in place while the rows change. */
export function ListPage<Row extends { uuid?: string }>({
  actions,
  columns,
  description,
  details,
  emptyText,
  error,
  filters,
  isFiltered,
  isLoading,
  notice,
  onClear,
  onRefresh,
  pagination,
  renderActions,
  rows,
  search,
  title,
}: ListPageProps<Row>) {
  const { t } = useTranslation();
  const baseId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const searchRef = useRef<HTMLInputElement>(null);
  const [clearedTimes, setClearedTimes] = useState(0);
  const [openUuids, setOpenUuids] = useState<ReadonlySet<string>>(new Set());
  const { currentPage, goTo, pageSize, setPageSize, totalItems } = pagination;
  const isEmpty = !rows?.length;

  // The rows of the last page may be gone since the list was opened.
  const isPastTheEnd = isEmpty && !isLoading && !error && currentPage > 1;
  useEffect(() => {
    if (isPastTheEnd) {
      goTo(1);
    }
  }, [goTo, isPastTheEnd]);

  const toggleDetails = (uuid: string) =>
    setOpenUuids((current) => {
      const next = new Set(current);
      if (!next.delete(uuid)) {
        next.add(uuid);
      }
      return next;
    });

  const clear = () => {
    onClear?.();
    setClearedTimes((times) => times + 1);
    searchRef.current?.focus();
  };

  const renderCells = (row: Row) => (
    <>
      {columns.map(({ key, render, text }) => (
        <TableCell className={text ? styles[text] : undefined} key={key}>
          {render(row)}
        </TableCell>
      ))}
      {renderActions ? <TableCell className={styles.rowActions}>{renderActions(row)}</TableCell> : null}
    </>
  );

  const renderRow = (row: Row) => {
    const { uuid = '' } = row;
    const isOpen = openUuids.has(uuid);

    return details ? (
      <Fragment key={uuid}>
        <TableExpandRow
          aria-controls={isOpen ? `${baseId}-${uuid}` : undefined}
          aria-label={t('detailsOf', 'Details of {{name}}', {
            name: details.getName(row),
            interpolation: { escapeValue: false },
          })}
          expandHeader={`${baseId}-details`}
          isExpanded={isOpen}
          onExpand={() => toggleDetails(uuid)}
        >
          {renderCells(row)}
        </TableExpandRow>
        {isOpen ? (
          <TableExpandedRow
            colSpan={columns.length + (renderActions ? 2 : 1)}
            className={styles.details}
            id={`${baseId}-${uuid}`}
          >
            {details.render(row)}
          </TableExpandedRow>
        ) : null}
      </Fragment>
    ) : (
      <TableRow key={uuid}>{renderCells(row)}</TableRow>
    );
  };

  let list: React.ReactNode;
  if (error) {
    list = <ErrorState error={error} headerTitle={title} />;
  } else if (!rows || (isEmpty && isLoading)) {
    list = (
      <div className={styles.loading}>
        <DataTableSkeleton
          aria-label={t('loading', 'Loading')}
          columnCount={columns.length}
          role="progressbar"
          rowCount={5}
          showHeader={false}
          showToolbar={false}
        />
      </div>
    );
  } else if (isEmpty) {
    list = (
      <div className={styles.empty}>
        <p>{isFiltered ? t('nothingMatches', 'Nothing matches the search or the filters.') : emptyText}</p>
        {isFiltered && onClear ? (
          <Button kind="ghost" onClick={clear} size={size}>
            {t('clearFilters', 'Clear filters')}
          </Button>
        ) : null}
      </div>
    );
  } else {
    list = (
      <>
        <div aria-busy={isLoading} className={styles.rows}>
          <Table aria-label={title} className={styles.table} size="lg" useZebraStyles={!details}>
            <TableHead>
              <TableRow>
                {details ? (
                  <TableExpandHeader id={`${baseId}-details`}>
                    <span className="cds--visually-hidden">{t('details', 'Details')}</span>
                  </TableExpandHeader>
                ) : null}
                {columns.map(({ header, key }) => (
                  <TableHeader key={key}>{header}</TableHeader>
                ))}
                {renderActions ? (
                  <TableHeader>
                    <span className="cds--visually-hidden">{t('actions', 'Actions')}</span>
                  </TableHeader>
                ) : null}
              </TableRow>
            </TableHead>
            <TableBody>{rows.map(renderRow)}</TableBody>
          </Table>
        </div>
        {totalItems > pageSizes[0] ? (
          <TablePagination
            onChange={({ page, pageSize: nextPageSize }) => {
              setPageSize(nextPageSize);
              goTo(page);
            }}
            page={currentPage}
            pageSize={pageSize}
            pageSizes={pageSizes}
            size={size}
            totalItems={totalItems}
          />
        ) : null}
      </>
    );
  }

  return (
    <section aria-labelledby={`${baseId}-title`} className={styles.page}>
      <Layer>
        {notice}
        <div className={styles.header}>
          <div className={styles.heading}>
            <h2 id={`${baseId}-title`}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <IconButton kind="ghost" label={t('refresh', 'Refresh')} onClick={onRefresh} size={size}>
            <Renew />
          </IconButton>
          <div className={styles.actions}>{actions}</div>
        </div>
        {search || filters ? (
          <div className={styles.toolbar}>
            {search ? (
              <Search
                className={styles.search}
                closeButtonLabelText={t('clearSearch', 'Clear search input')}
                labelText={search.label}
                onChange={(event) => search.onChange(event.target.value)}
                placeholder={search.label}
                ref={searchRef}
                size={size}
                value={search.value}
              />
            ) : null}
            {/* Fields that keep what was typed or chosen in them start again when they are cleared. */}
            <Fragment key={clearedTimes}>{filters}</Fragment>
          </div>
        ) : null}
        {list}
      </Layer>
    </section>
  );
}
