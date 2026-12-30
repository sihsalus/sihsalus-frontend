type Translate = (key: string, fallback: string, options?: Record<string, unknown>) => string;

const newbornControlLabelKeys: Record<string, [string, string]> = {
  'RN - antes de 7 días': ['credControlNewbornBefore7Days', 'Antes de 7 días'],
  'RN - 7 a 14 días': ['credControlNewborn7To14Days', '7 a 14 días'],
  'RN - 14 a 21 días': ['credControlNewborn14To21Days', '14 a 21 días'],
};

export function translateCredControlLabel(t: Translate, label: string): string {
  const newbornEntry = newbornControlLabelKeys[label];
  if (newbornEntry) {
    return t(newbornEntry[0], newbornEntry[1]);
  }

  const monthsMatch = /^(\d+) mes(?:es)?$/.exec(label);
  if (monthsMatch) {
    return t('ageMonths', '{{count}} meses', { count: Number(monthsMatch[1]) });
  }

  const yearsMatch = /^(\d+) años?$/.exec(label);
  if (yearsMatch) {
    return t('ageYears', '{{count}} años', { count: Number(yearsMatch[1]) });
  }

  return label;
}
