import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { isDesktop, useLayoutType, usePagination } from '@openmrs/esm-framework';
import { PatientChartPagination } from '@openmrs/esm-patient-common-lib';
import classNames from 'classnames';
import { Fragment, type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { imagingPageSize } from '../constants';
import { usePaginationBounds } from '../utils/use-pagination-bounds';
import styles from './imaging-table.scss';

export interface ImagingTableColumn<Item> {
  key: string;
  header: string;
  /** Without a value, the column shows a dash and the narrow layouts leave it out. */
  render: (item: Item) => ReactNode;
  /** Moves into the row details when the table is too narrow; only for tables with `renderDetails`. */
  collapsible?: boolean;
  /** Keeps a date or a code on one line. */
  noWrap?: boolean;
}

interface ImagingTableProps<Item> {
  label: string;
  items: Array<Item>;
  /** The first one names the row. */
  columns: Array<ImagingTableColumn<Item>>;
  getId: (item: Item) => string | number;
  /** Distinguishes each row for assistive technology. */
  getName: (item: Item) => string;
  renderActions: (item: Item) => ReactNode;
  renderDetails?: (item: Item) => ReactNode;
}

/** One look and one way to open a row for studies, series, images and requests. */
export function ImagingTable<Item>({
  label,
  items,
  columns,
  getId,
  getName,
  renderActions,
  renderDetails,
}: ImagingTableProps<Item>) {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const size = isDesktop(layout) ? 'sm' : 'lg';
  const baseId = useId();
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const { results, currentPage, totalPages, goTo } = usePagination(items, imagingPageSize);
  usePaginationBounds({ currentPage, totalPages, goTo });
  // On a phone the other columns do not fit: their values go below the name of the row. On a tablet
  // the row details can take some of them, unless the table has no details.
  const isStacked = layout === 'phone' || (layout === 'tablet' && !renderDetails);
  const visibleColumns = isStacked ? columns.slice(0, 1) : columns;
  const stackedColumns = isStacked ? columns.slice(1).filter(({ collapsible }) => !collapsible) : [];

  const toggleDetails = (id: string) =>
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className={styles.imagingTable}>
      <TableContainer>
        <Table aria-label={label} overflowMenuOnHover={false} size={size}>
          <TableHead>
            <TableRow>
              {renderDetails && (
                <TableExpandHeader id={`${baseId}-details`}>
                  <span className="cds--visually-hidden">{t('details', 'Details')}</span>
                </TableExpandHeader>
              )}
              {visibleColumns.map(({ key, header, collapsible }) => (
                <TableHeader key={key} className={classNames({ [styles.collapsible]: collapsible })}>
                  {header}
                </TableHeader>
              ))}
              <TableHeader className={styles.actionsHeader}>{t('action', 'Action')}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {results.map((item) => {
              const id = String(getId(item));
              const cells = (
                <>
                  {visibleColumns.map(({ key, render, collapsible, noWrap }, index) => (
                    <TableCell
                      key={key}
                      className={classNames(styles.cell, {
                        [styles.nameCell]: index === 0,
                        [styles.collapsible]: collapsible,
                        [styles.noWrap]: noWrap,
                      })}
                    >
                      {render(item) || '—'}
                      {stackedColumns.length > 0 && (
                        <div className={styles.stackedColumns}>
                          {stackedColumns.map((column) => (
                            <span key={column.key}>{column.render(item)}</span>
                          ))}
                        </div>
                      )}
                    </TableCell>
                  ))}
                  <TableCell className={classNames(styles.cell, styles.actionsCell)}>
                    <div className={styles.actions}>{renderActions(item)}</div>
                  </TableCell>
                </>
              );

              if (!renderDetails) {
                return <TableRow key={id}>{cells}</TableRow>;
              }

              const isExpanded = expandedIds.has(id);
              const detailsId = `${baseId}-${id}`;

              return (
                <Fragment key={id}>
                  <TableExpandRow
                    aria-controls={isExpanded ? detailsId : undefined}
                    aria-label={t('detailsOf', 'Details of {{name}}', {
                      name: getName(item),
                      interpolation: { escapeValue: false },
                    })}
                    expandHeader={`${baseId}-details`}
                    isExpanded={isExpanded}
                    onExpand={() => toggleDetails(id)}
                  >
                    {cells}
                  </TableExpandRow>
                  {isExpanded && (
                    <TableExpandedRow colSpan={visibleColumns.length + 2} id={detailsId}>
                      <div className={styles.details}>
                        <DetailList
                          className={styles.collapsedColumns}
                          items={columns
                            .filter(({ collapsible }) => collapsible)
                            .map(({ header, render }) => ({ label: header, value: render(item) }))}
                        />
                        {renderDetails(item)}
                      </div>
                    </TableExpandedRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {items.length > imagingPageSize && (
        <PatientChartPagination
          currentItems={results.length}
          onPageNumberChange={({ page }) => goTo(page)}
          pageNumber={currentPage}
          pageSize={imagingPageSize}
          totalItems={items.length}
        />
      )}
    </div>
  );
}

interface DetailListProps {
  className?: string;
  items: Array<{ label: string; value: ReactNode }>;
}

export function DetailList({ className, items }: DetailListProps) {
  const visibleItems = items.filter(({ value }) => value);
  if (!visibleItems.length) return null;

  return (
    <dl className={classNames(styles.detailList, className)}>
      {visibleItems.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
