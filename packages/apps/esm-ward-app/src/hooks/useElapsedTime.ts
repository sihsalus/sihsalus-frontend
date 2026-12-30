import { parseDate } from '@openmrs/esm-framework';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const minuteInMs = 60_000;

/** How long ago something happened, in its largest whole unit and always up to date. */
export function useElapsedTime() {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), minuteInMs);
    return () => clearInterval(timer);
  }, []);

  return (since: string) => {
    const minutes = Math.floor((now - parseDate(since).getTime()) / minuteInMs);
    const hours = Math.floor(minutes / 60);

    if (minutes < 1) {
      return t('lessThanAMinute', 'less than a minute');
    }
    if (hours < 1) {
      return t('minutes', '{{count}} minute', { count: minutes });
    }
    // The first two days are told in hours: one day would say too little.
    return hours < 48
      ? t('hours', '{{count}} hour', { count: hours })
      : t('days', '{{count}} day', { count: Math.floor(hours / 24) });
  };
}
