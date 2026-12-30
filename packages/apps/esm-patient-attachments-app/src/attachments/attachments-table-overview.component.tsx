import {
  Button,
  DataTable,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { getCoreTranslation, TrashCanIcon, useLayoutType } from '@openmrs/esm-framework';
import { compare } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import { type AttachmentTableData } from '../utils';
import styles from './attachments-table-overview.scss';

interface AttachmentsTableOverviewProps {
  attachments: Array<AttachmentTableData>;
  /** Left out for people who can only read attachments. */
  onDeleteAttachment?: (attachment: AttachmentTableData) => void;
  onOpenAttachment: (attachment: AttachmentTableData) => void;
}

const AttachmentsTableOverview: React.FC<AttachmentsTableOverviewProps> = ({
  attachments,
  onDeleteAttachment,
  onOpenAttachment,
}) => {
  const { t } = useTranslation(moduleName);
  const layout = useLayoutType();
  const isDesktop = layout === 'small-desktop' || layout === 'large-desktop';
  const responsiveSize = layout === 'tablet' ? 'lg' : 'md';

  const rows = useMemo(() => {
    const typeNames: Record<string, string> = { IMAGE: t('image', 'Image'), PDF: 'PDF' };

    return attachments.map((attachment) => ({
      id: attachment.id,
      fileName: (
        <Button className={styles.link} kind="ghost" onClick={() => onOpenAttachment(attachment)} size={responsiveSize}>
          {attachment.filename}
        </Button>
      ),
      type: typeNames[attachment.bytesContentFamily] ?? t('file', 'File'),
      dateUploaded: {
        content: attachment.dateTime,
        sortKey: new Date(attachment.dateTimeValue).getTime(),
      },
      actions: onDeleteAttachment ? (
        <IconButton
          align="top-end"
          kind="ghost"
          label={`${getCoreTranslation('delete')}: ${attachment.filename}`}
          onClick={() => onDeleteAttachment(attachment)}
          size={responsiveSize}
        >
          <TrashCanIcon size={16} />
        </IconButton>
      ) : null,
    }));
  }, [attachments, onDeleteAttachment, onOpenAttachment, responsiveSize, t]);

  const headers = useMemo(
    () => [
      { key: 'fileName', header: t('fileName', 'File name') },
      { key: 'type', header: t('type', 'Type') },
      { key: 'dateUploaded', header: t('dateUploaded', 'Date uploaded') },
      ...(onDeleteAttachment ? [{ key: 'actions', header: t('actions', 'Actions') }] : []),
    ],
    [onDeleteAttachment, t],
  );

  const sortRow = (
    cellA: { sortKey?: number },
    cellB: { sortKey?: number },
    { sortDirection, sortStates }: { sortDirection: string; sortStates: { DESC: string } },
  ) =>
    sortDirection === sortStates.DESC
      ? compare(cellB?.sortKey, cellA?.sortKey)
      : compare(cellA?.sortKey, cellB?.sortKey);

  return (
    <DataTable rows={rows} headers={headers} overflowMenuOnHover={isDesktop} size={responsiveSize} sortRow={sortRow}>
      {({ rows, headers, getHeaderProps, getRowProps, getTableProps }) => (
        <TableContainer>
          <Table {...getTableProps()} aria-label={t('attachmentsInProperFormat', 'Attachments')} useZebraStyles>
            <TableHead>
              <TableRow>
                {headers.map((header) => (
                  <TableHeader
                    key={header.key}
                    {...getHeaderProps({ header, isSortable: header.key === 'dateUploaded' })}
                  >
                    {header.header}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} {...getRowProps({ row })}>
                  {row.cells.map((cell) => (
                    <TableCell key={cell.id}>{cell.value?.content ?? cell.value}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </DataTable>
  );
};

export default AttachmentsTableOverview;
