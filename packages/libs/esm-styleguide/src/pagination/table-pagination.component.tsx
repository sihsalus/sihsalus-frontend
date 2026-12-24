/** @module @category UI */
import { Pagination as CarbonPagination } from '@carbon/react';
import { getCoreTranslation } from '@openmrs/esm-translations';
import React from 'react';

/**
 * Carbon's table pagination with its texts translated. Carbon only ships them in English,
 * so prefer this over importing `Pagination` from `@carbon/react`. Any prop can still be overridden.
 */
export const TablePagination: React.FC<React.ComponentProps<typeof CarbonPagination>> = (props) => (
  <CarbonPagination
    backwardText={getCoreTranslation('paginationPreviousPage')}
    forwardText={getCoreTranslation('paginationNextPage')}
    itemRangeText={(min, max, total) => getCoreTranslation('paginationItemRange', undefined, { min, max, total })}
    itemsPerPageText={getCoreTranslation('paginationItemsPerPage')}
    pageRangeText={(_current, total) =>
      total === 1
        ? getCoreTranslation('paginationOfOnePage')
        : getCoreTranslation('paginationOfPages', undefined, { count: total })
    }
    pageSelectLabelText={() => getCoreTranslation('paginationPage')}
    {...props}
  />
);
