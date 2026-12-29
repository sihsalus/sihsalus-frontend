import {
  ModalBody,
  ModalHeader,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { TablePagination, usePagination } from '@openmrs/esm-framework';
import React, { useState } from 'react';

const pageSizes = [10, 20, 50];

export interface StockListModalProps {
  closeModal: () => void;
  headers: Array<string>;
  rows: Array<{ id: string; cells: Array<React.ReactNode> }>;
  title: string;
}

/** The complete list behind one of the cards of the summary. */
const StockListModal: React.FC<StockListModalProps> = ({ closeModal, headers, rows, title }) => {
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const { currentPage, goTo, results } = usePagination(rows, pageSize);

  return (
    <>
      <ModalHeader closeModal={closeModal} title={title} />
      <ModalBody>
        <TableContainer>
          <Table aria-label={title} size="lg" useZebraStyles>
            <TableHead>
              <TableRow>
                {headers.map((header) => (
                  <TableHeader key={header}>{header}</TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {results.map(({ cells, id }) => (
                <TableRow key={id}>
                  {headers.map((header, index) => (
                    <TableCell key={header}>{cells[index]}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {rows.length > pageSizes[0] ? (
          <TablePagination
            onChange={({ page, pageSize: nextPageSize }) => {
              setPageSize(nextPageSize);
              goTo(page);
            }}
            page={currentPage}
            pageSize={pageSize}
            pageSizes={pageSizes}
            size="lg"
            totalItems={rows.length}
          />
        ) : null}
      </ModalBody>
    </>
  );
};

export default StockListModal;
