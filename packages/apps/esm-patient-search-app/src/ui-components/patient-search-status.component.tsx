import { useTranslation } from 'react-i18next';

import { getCompactSearchResultCount } from '../patient-search-result.utils';
import type { PatientSearchResponse } from '../types';

interface PatientSearchStatusProps {
  ready: boolean;
  failed: boolean;
  count: number;
}

export function PatientSearchStatus({ ready, failed, count }: PatientSearchStatusProps) {
  const { t } = useTranslation();
  let message = '';

  if (ready) {
    if (failed) {
      message = t('errorCopy', 'Sorry, there was an error. Please try again or contact the site administrator.');
    } else if (count === 0) {
      message = t('noPatientChartsFoundMessage', 'Sorry, no patient charts were found');
    } else {
      message = t('searchResultsCount', '{{count}} search result', { count });
    }
  }

  return (
    <span className="cds--visually-hidden" role="status" aria-atomic="true">
      {message}
    </span>
  );
}

export function CompactPatientSearchStatus({
  active,
  response,
}: {
  active: boolean;
  response: PatientSearchResponse;
}) {
  const { data, fetchError, hasMore, isLoading, isValidating, totalResults } = response;
  const count = getCompactSearchResultCount(data?.length ?? 0, totalResults, hasMore);
  const ready = count !== undefined && (count > 0 || !isValidating);
  const failed = Boolean(fetchError);
  return (
    <PatientSearchStatus
      ready={active && !isLoading && (failed || ready)}
      failed={failed}
      count={count ?? 0}
    />
  );
}
