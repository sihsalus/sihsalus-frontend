import esTranslations from '../../translations/es.json';
import { translateCredControlLabel } from './cred-label-translations';

const translations = esTranslations as Record<string, string>;

function t(key: string, fallback: string, options?: Record<string, unknown>) {
  const count = typeof options?.count === 'number' ? options.count : undefined;

  if (count !== undefined) {
    const pluralKey = count === 1 ? `${key}_one` : `${key}_other`;
    return (translations[pluralKey] ?? translations[key] ?? fallback).replace('{{count}}', count.toString());
  }

  return translations[key] ?? fallback;
}

describe('cred-label-translations', () => {
  it('translates generated CRED control labels to Spanish', () => {
    expect(translateCredControlLabel(t, 'RN - 7 a 14 días')).toBe('7 a 14 días');
    expect(translateCredControlLabel(t, '1 mes')).toBe('1 mes');
    expect(translateCredControlLabel(t, '5 años')).toBe('5 años');
  });

  it('keeps unknown labels unchanged', () => {
    expect(translateCredControlLabel(t, 'custom control')).toBe('custom control');
  });
});
